/**
 * Morph Shape Scene
 * 
 * Morphs between multiple SVG shapes using the Polymorph library.
 * The shape follows your cursor and morphs through different forms.
 * 
 * Usage:
 * 1. Replace the SVG_SHAPES array with your own SVG path data
 * 2. Load the scene: http://localhost:9000/?scene=morphShapeScene
 * 3. Move your mouse to see the shape follow
 * 4. Click to advance to the next shape
 * 5. Or wait for auto-advance (every 2 seconds)
 * 6. Use animation stages (slider controls) to jump to specific shapes
 * 
 * Features:
 * - Shape follows cursor in real-time
 * - Smooth morphing between arbitrary SVG shapes
 * - Supports any number of shapes (currently 6)
 * - Auto-advance or manual click to progress
 * - Ease-in-out animation for smooth transitions
 * - Works with blob blur and composite effects
 */

import { mountPixiRive } from '../pipeline/engine';
import type { Engine } from '../pipeline/engine';
import type { SceneConfig } from '../pipeline/sceneConfig';
import { DEFAULT_SCENE_CONFIG } from '../pipeline/sceneConfig';
import { createTaggedGraphics, createTaggedContainer, type SceneContainer } from '../rt/rtPixiGraphic';
import type { InputManagerContext } from '../pipeline/inputManager';
import { cssToRenderer } from '../pipeline/inputManager';
import { getAssetUrl } from '../pipeline/assetUrl';
import * as PIXI from 'pixi.js';
import { initSliderControls } from '../dev/sliderControls';
import { interpolate } from 'polymorph-js';
import { parseSVG, makeAbsolute } from 'svg-path-parser';

declare const __DEV__: boolean;

// ===== DROP YOUR SVG PATHS HERE =====
// Replace these with your actual SVG path data
// Note: Use absolute coordinates (uppercase commands) for best compatibility
const SVG_SHAPES = [
    // Circle (approximated with cubic beziers)
    'M 350,150 C 350,205.228 305.228,250 250,250 C 194.772,250 150,205.228 150,150 C 150,94.772 194.772,50 250,50 C 305.228,50 350,94.772 350,150 Z',
    // Square
    'M 150,50 L 350,50 L 350,250 L 150,250 Z',
    // Triangle
    'M 250,50 L 400,250 L 100,250 Z',
    // Star
    'M 250,50 L 280,160 L 400,160 L 300,230 L 340,340 L 250,270 L 160,340 L 200,230 L 100,160 L 220,160 Z',
    // Pentagon
    'M 250,50 L 400,150 L 350,280 L 150,280 L 100,150 Z',
    // Hexagon
    'M 250,50 L 380,125 L 380,225 L 250,300 L 120,225 L 120,125 Z'
];

function drawSVGPath(graphics: PIXI.Graphics, pathData: string, color: number = 0x000000) {
    try {
        const commands = makeAbsolute(parseSVG(pathData));
        graphics.clear();
        graphics.beginFill(color);
        
        let lastX = 0;
        let lastY = 0;
        
        for (let i = 0; i < commands.length; i++) {
            const cmd = commands[i] as any;
            
            switch (cmd.code) {
                case 'M': // MoveTo
                    graphics.moveTo(cmd.x, cmd.y);
                    lastX = cmd.x;
                    lastY = cmd.y;
                    break;
                case 'L': // LineTo
                    graphics.lineTo(cmd.x, cmd.y);
                    lastX = cmd.x;
                    lastY = cmd.y;
                    break;
                case 'H': // Horizontal line
                    graphics.lineTo(cmd.x, lastY);
                    lastX = cmd.x;
                    break;
                case 'V': // Vertical line
                    graphics.lineTo(lastX, cmd.y);
                    lastY = cmd.y;
                    break;
                case 'C': // Cubic bezier
                    graphics.bezierCurveTo(cmd.x1, cmd.y1, cmd.x2, cmd.y2, cmd.x, cmd.y);
                    lastX = cmd.x;
                    lastY = cmd.y;
                    break;
                case 'Q': // Quadratic bezier
                    graphics.quadraticCurveTo(cmd.x1, cmd.y1, cmd.x, cmd.y);
                    lastX = cmd.x;
                    lastY = cmd.y;
                    break;
                case 'A': // Arc - approximate with line for now
                    graphics.lineTo(cmd.x, cmd.y);
                    lastX = cmd.x;
                    lastY = cmd.y;
                    break;
                case 'Z': // Close path
                case 'z':
                    graphics.closePath();
                    break;
                default:
                    console.warn('Unknown SVG command:', cmd.code);
            }
        }
        
        graphics.endFill();
    } catch (error) {
        console.error('Error parsing SVG path:', pathData.substring(0, 50) + '...', error);
        // Draw a fallback circle so we can see something
        graphics.clear();
        graphics.beginFill(color);
        graphics.drawCircle(0, 0, 100);
        graphics.endFill();
    }
}

function createScene(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    console.log('🎬 Creating morphing scene with', SVG_SHAPES.length, 'shapes');
    const container = createTaggedContainer('scene');
    
    // Get renderer center for positioning
    const centerX = app.renderer.width / 2;
    const centerY = app.renderer.height / 2;
    
    // ===== SCENE PARAMETERS =====
    const MORPH_DURATION = 0.8; // seconds
    const AUTO_ADVANCE_DELAY = 2.0; // seconds to wait before auto-advancing
    const SHAPE_COLOR = 0xffffff; // white
    
    // ===== CREATE GRAPHICS =====
    const shapeGraphics = createTaggedGraphics('main');
    container.addChild(shapeGraphics);
    
    // Scale to fit nicely
    const scale = Math.min(app.renderer.width, app.renderer.height) / 600;
    shapeGraphics.scale.set(scale);
    
    // Offset to center the default shapes (which are designed around 250,150 center)
    shapeGraphics.pivot.set(250, 150);
    
    // ===== MORPHING STATE =====
    let currentShapePath = SVG_SHAPES[0];
    let currentShapeIndex = 0;
    let targetShapeIndex = 0;
    let currentInterpolator: ((t: number) => string) | null = null;
    let morphProgress = 1; // 1 = complete, 0 = just started
    let timeSinceLastMorph = 0;
    let autoAdvance = true;
    
    // ===== MORPHING LOGIC =====
    function startMorphTo(targetIndex: number) {
        if (targetIndex < 0 || targetIndex >= SVG_SHAPES.length) {
            console.warn('Invalid shape index:', targetIndex);
            return;
        }
        
        if (targetIndex === currentShapeIndex) {
            console.log('🎬 Already at shape', targetIndex);
            return;
        }
        
        console.log('🎬 Morphing from shape', currentShapeIndex, 'to shape', targetIndex);
        targetShapeIndex = targetIndex;
        
        try {
            currentInterpolator = interpolate(
                [currentShapePath, SVG_SHAPES[targetIndex]],
                { addPoints: 0, origin: { x: 0, y: 0 }, optimize: 'fill', precision: 2 }
            );
            morphProgress = 0;
            timeSinceLastMorph = 0;
            console.log('✅ Interpolator created successfully');
        } catch (error) {
            console.error('❌ Error creating interpolator:', error);
            console.log('Current path:', currentShapePath);
            console.log('Target path:', SVG_SHAPES[targetIndex]);
        }
    }
    
    // ===== ANIMATION AND INTERACTION =====
    let lastTime = performance.now();
    
    const updateFrame = () => {
        const currentTime = performance.now();
        const deltaTime = (currentTime - lastTime) / 1000; // in seconds
        lastTime = currentTime;
        
        // Update shape position to follow cursor
        const mouse = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
        shapeGraphics.position.set(mouse.x, mouse.y);
        
        // Update morph animation
        if (morphProgress < 1 && currentInterpolator) {
            morphProgress = Math.min(morphProgress + (deltaTime / MORPH_DURATION), 1);
            
            // Easing function (ease-in-out)
            const eased = morphProgress < 0.5
                ? 2 * morphProgress * morphProgress
                : 1 - Math.pow(-2 * morphProgress + 2, 2) / 2;
            
            try {
                const morphedPath = currentInterpolator(eased);
                if (morphedPath) {
                    // Debug: log first morphed path to see format
                    if (morphProgress < 0.05) {
                        console.log('Morphed path sample:', morphedPath.substring(0, 100));
                    }
                    currentShapePath = morphedPath;
                    drawSVGPath(shapeGraphics, currentShapePath, SHAPE_COLOR);
                }
            } catch (error) {
                console.error('Error during morph:', error);
            }
            
            if (morphProgress >= 1) {
                currentShapePath = SVG_SHAPES[targetShapeIndex];
                currentShapeIndex = targetShapeIndex;
                drawSVGPath(shapeGraphics, currentShapePath, SHAPE_COLOR);
            }
        }
        
        // Auto-advance to next shape
        if (autoAdvance && morphProgress >= 1) {
            timeSinceLastMorph += deltaTime;
            if (timeSinceLastMorph >= AUTO_ADVANCE_DELAY) {
                const nextIndex = (currentShapeIndex + 1) % SVG_SHAPES.length;
                startMorphTo(nextIndex);
            }
        }
    };
    
    // ===== MOUSE INTERACTION =====
    // Click to advance to next shape
    const handleClick = () => {
        autoAdvance = false; // disable auto-advance on manual interaction
        const nextIndex = (currentShapeIndex + 1) % SVG_SHAPES.length;
        startMorphTo(nextIndex);
    };
    
    shapeGraphics.eventMode = 'static';
    shapeGraphics.cursor = 'pointer';
    shapeGraphics.on('pointerdown', handleClick);
    
    // Store update functions on container for external access
    // The engine will call this every frame
    container.updateBlurMapPosition = updateFrame;
    
    // Animation stage handler - can be used to jump to specific shapes
    container.updateAnimationStage = (stage: number) => {
        console.log('🎬 Animation stage changed to:', stage);
        const targetIndex = Math.max(0, Math.min(stage - 1, SVG_SHAPES.length - 1));
        autoAdvance = false;
        startMorphTo(targetIndex);
    };
    
    // ===== INITIALIZATION =====
    drawSVGPath(shapeGraphics, currentShapePath, SHAPE_COLOR);
    
    // Initial call to set position
    updateFrame();
    
    console.log('🎬 Morph scene created with', SVG_SHAPES.length, 'shapes');
    console.log('🖱️  Shape follows your cursor');
    console.log('💡 Click to advance, or it will auto-advance every', AUTO_ADVANCE_DELAY, 'seconds');
    
    return container;
}

// ===== SCENE CONFIGURATION =====
// Customize this configuration for your scene's needs
const SCENE_CONFIG: SceneConfig = {
    // Rive and overlay URLs
    riveFileUrl: getAssetUrl('rive/blank.riv'),
    overlayImageUrl: getAssetUrl('Seamless_01_CompBW.jpeg'),
    
    // Rendering scales for different passes
    scaleRiveMain: DEFAULT_SCENE_CONFIG.scaleRiveMain,
    scaleRiveShading: DEFAULT_SCENE_CONFIG.scaleRiveShading,
    scaleRiveBlurMap: DEFAULT_SCENE_CONFIG.scaleRiveBlurMap,
    scaleRiveOverlay: DEFAULT_SCENE_CONFIG.scaleRiveOverlay,
    scaleBlob: DEFAULT_SCENE_CONFIG.scaleBlob,
    scaleBlurred: DEFAULT_SCENE_CONFIG.scaleBlurred,
    scaleBlurMapPixi: DEFAULT_SCENE_CONFIG.scaleBlurMapPixi,
    
    // Layer control flags
    enableRive: false,        // Rive not needed for this scene
    useRive: false,           // Set to true if you want Rive animations
    usePixi: true,            // Keep Pixi enabled for custom graphics
    riveOnTop: false,
    
    // Animation stage control
    animationStage: DEFAULT_SCENE_CONFIG.animationStage,
    
    // PIXI Application settings
    backgroundColor: DEFAULT_SCENE_CONFIG.backgroundColor,
    powerPreference: DEFAULT_SCENE_CONFIG.powerPreference,
    
    // Blob pass params (affects blur effect)
    blobBlurRadius: 65,
    blobMatteThreshold: DEFAULT_SCENE_CONFIG.blobMatteThreshold,
    blobBlurQuality: 14,
    blobMatteFeather: DEFAULT_SCENE_CONFIG.blobMatteFeather,
    blobDownscale: DEFAULT_SCENE_CONFIG.blobDownscale,
    
    // Wobble pass params (adds subtle movement)
    wobbleStrengthPx: DEFAULT_SCENE_CONFIG.wobbleStrengthPx,
    wobbleScale: DEFAULT_SCENE_CONFIG.wobbleScale,
    wobbleFPS: DEFAULT_SCENE_CONFIG.wobbleFPS,
    
    // Antialiasing pass params
    antialiasingStrength: DEFAULT_SCENE_CONFIG.antialiasingStrength,
    antialiasingQuality: DEFAULT_SCENE_CONFIG.antialiasingQuality,
    antialiasingSharpenStrength: DEFAULT_SCENE_CONFIG.antialiasingSharpenStrength,
    
    // Blurred pass params (adds film grain and blur)
    blurredStrength: DEFAULT_SCENE_CONFIG.blurredStrength,
    blurredQuality: DEFAULT_SCENE_CONFIG.blurredQuality,
    blurredNoiseGrain: DEFAULT_SCENE_CONFIG.blurredNoiseGrain,
    blurredGrainSize: DEFAULT_SCENE_CONFIG.blurredGrainSize,
    blurredGrainFPS: DEFAULT_SCENE_CONFIG.blurredGrainFPS,
    blurredDownscale: DEFAULT_SCENE_CONFIG.blurredDownscale,
    
    // Composite pass params (final composition)
    compositeTileSizePx: DEFAULT_SCENE_CONFIG.compositeTileSizePx,
    compositeOverlayStrength: DEFAULT_SCENE_CONFIG.compositeOverlayStrength,
    compositeBaseMidLift: DEFAULT_SCENE_CONFIG.compositeBaseMidLift,
    compositeBackgroundColor: DEFAULT_SCENE_CONFIG.compositeBackgroundColor,
    compositeDebugOverlayOnly: DEFAULT_SCENE_CONFIG.compositeDebugOverlayOnly,
    compositeFps: DEFAULT_SCENE_CONFIG.compositeFps,
    
    // Shading post params (ink-bleed effect)
    shadingBlurRadius: DEFAULT_SCENE_CONFIG.shadingBlurRadius,
    shadingBackgroundColor: DEFAULT_SCENE_CONFIG.shadingBackgroundColor,
    shadingBlurQuality: DEFAULT_SCENE_CONFIG.shadingBlurQuality,
    // Ink-bleed parameters
    shadingDisplacementScale: DEFAULT_SCENE_CONFIG.shadingDisplacementScale,
    shadingDisplacementRadius: DEFAULT_SCENE_CONFIG.shadingDisplacementRadius,
    shadingDisplacementFbmOctaves: DEFAULT_SCENE_CONFIG.shadingDisplacementFbmOctaves,
    shadingBlurBeforeWarp: DEFAULT_SCENE_CONFIG.shadingBlurBeforeWarp,
    // Cloud gradient background parameters
    shadingUseCloudBackground: DEFAULT_SCENE_CONFIG.shadingUseCloudBackground,
    shadingCloudColors: DEFAULT_SCENE_CONFIG.shadingCloudColors,
    shadingCloudScale: DEFAULT_SCENE_CONFIG.shadingCloudScale,
    shadingCloudContrast: DEFAULT_SCENE_CONFIG.shadingCloudContrast,
    shadingCloudWarpStrength: DEFAULT_SCENE_CONFIG.shadingCloudWarpStrength,
    shadingCloudOctaves: DEFAULT_SCENE_CONFIG.shadingCloudOctaves,
    shadingCloudSpeed: DEFAULT_SCENE_CONFIG.shadingCloudSpeed,
    shadingCloudOffsetX: DEFAULT_SCENE_CONFIG.shadingCloudOffsetX,
    shadingCloudOffsetY: DEFAULT_SCENE_CONFIG.shadingCloudOffsetY,
    // BlurMap post processing params
    blurMapBlurRadius: DEFAULT_SCENE_CONFIG.blurMapBlurRadius,
    blurMapBlurQuality: DEFAULT_SCENE_CONFIG.blurMapBlurQuality,
    
    // Provide scene-level Pixi container factory
    createScenePixiContainer: createScene,
};

// ===== EXPORT FUNCTION =====
// This function is generic and works for any scene
export function initPixiRiveScenes(): void {
    console.log('🎬 initPixiRiveScenes called');
    const nodes = document.querySelectorAll('[data-pixi-rive]');
    console.log(`🎬 Found ${nodes.length} nodes with data-pixi-rive`);
    nodes.forEach((node) => {
        if (!(node instanceof HTMLElement)) return;
        console.log('🎬 Mounting scene to node:', node);
        mountPixiRive(node, undefined, SCENE_CONFIG);
    });
}

// ===== DEV AUTO-INITIALIZATION =====
// In dev, auto-initialize for convenience on the demo index.html (guarded)
if (typeof __DEV__ !== 'undefined' && __DEV__) {
    let __sceneInitialized = false;
    const bootstrap = () => {
        if (__sceneInitialized) return;
        __sceneInitialized = true;
        initPixiRiveScenes();
        initSliderControls();
    };
    if (document.readyState === 'complete') {
        bootstrap();
    } else {
        window.addEventListener('load', bootstrap, { once: true });
    }
}

