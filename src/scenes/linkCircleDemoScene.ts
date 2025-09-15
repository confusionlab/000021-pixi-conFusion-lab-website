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
import { LinkCircle, updateLinks, lineLinkCircles } from '../pixiGraphicComponents/linkCircle';
import { getGlobalDecayPoints, createDecayPolygon } from '../pixiGraphicComponents/decayCircle';

declare const __DEV__: boolean;

function createLinkCircleDemoScene(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    console.log('🎬 Creating linkCircleDemo scene with renderer size:', app.renderer.width, 'x', app.renderer.height);
    const container = createTaggedContainer('scene');
    
    // Get renderer center for positioning
    const centerX = app.renderer.width / 2;
    const centerY = app.renderer.height / 2;
    
    // ===== SCENE PARAMETERS =====
    
    // Decay polygon parameters
    const decayRadius = 200;
    const decaySegments = 7;
    const decayStartPoint = { x: centerX, y: centerY };
    const decayEndPoint = { x: centerX + 500, y: centerY };
    const width = 20;

    // ===== ANIMATION AND INTERACTION =====
    
    // Update function for cursor circle and link updates
    const updateFrame = () => {
        const mouse = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
    };
    
    // Store update functions on container for external access
    container.updateBlurMapPosition = updateFrame;
    
    // Animation stage handler - responds to animationStage changes
    container.updateAnimationStage = (stage: number) => {
        console.log('🎬 Animation stage changed to:', stage);
        // Add your custom animation stage logic here
        // You can access stage values: 1, 2, 3, etc.
    };
    
    // ===== INITIALIZATION =====
    
    // Create decay polygon
    const decayPoints = getGlobalDecayPoints(
        decayStartPoint,
        decayEndPoint,
        decayRadius,
        decaySegments,
        width * 2  // width is full vertical width, so multiply by 2
    );
    
    const decayPolygon = createDecayPolygon(
        decayPoints,
        0xff6b6b,  // Red fill color
        0.7,       // Fill alpha
        0x2c3e50,  // Dark blue stroke color
        3,         // Stroke width
        1          // Stroke alpha
    );
    
    // Name the polygon as "main"
    (decayPolygon as any).name = 'main';
    
    // Create circle based on decay radius and start point
    const decayCircle = new PIXI.Graphics();
    decayCircle.beginFill(0x4ecdc4); // Teal color with transparency
    decayCircle.lineStyle(2, 0x2c3e50); // Dark blue stroke
    decayCircle.drawCircle(0, 0, decayRadius);
    decayCircle.endFill();
    decayCircle.x = decayStartPoint.x;
    decayCircle.y = decayStartPoint.y;
    (decayCircle as any).name = 'main';
    
    // Add decay polygon and circle to container
    container.addChild(decayPolygon);
    container.addChild(decayCircle);
    
    // Set up initial position
    updateFrame();
    
    // Optional: Add any custom initialization logic here
    
    console.log('🎬 LinkCircleDemo scene container created with', container.children.length, 'children');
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
    useRive: false,           // Set to true if you want Rive animations
    usePixi: true,           // Keep Pixi enabled for custom graphics
    riveOnTop: false,
    
    // Animation stage control
    animationStage: DEFAULT_SCENE_CONFIG.animationStage,
    
    // PIXI Application settings
    backgroundColor: DEFAULT_SCENE_CONFIG.backgroundColor,
    powerPreference: DEFAULT_SCENE_CONFIG.powerPreference,
    
    // Blob pass params (affects blur effect)
    blobBlurRadius: DEFAULT_SCENE_CONFIG.blobBlurRadius,
    blobBlurQuality: DEFAULT_SCENE_CONFIG.blobBlurQuality,
    blobMatteThreshold: DEFAULT_SCENE_CONFIG.blobMatteThreshold,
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
    createScenePixiContainer: createLinkCircleDemoScene,
};

// ===== EXPORT FUNCTION =====
// This function is generic and works for any scene
export function initPixiRiveScenes(): void {
    console.log('🎬 initPixiRiveScenes called');
    const nodes = document.querySelectorAll('[data-pixi-rive]');
    console.log(`🎬 Found ${nodes.length} nodes with data-pixi-rive`);
    nodes.forEach((node) => {
        if (!(node instanceof HTMLElement)) return;
        console.log('🎬 Mounting linkCircleDemo scene to node:', node);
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
