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
import { createDynamicBlurMap, type DynamicBlurMapInstance } from '../pixiGraphicComponents/dynamicBlurMap';
import { LinkCircle, updateLinks, lineLinkCircles } from '../pixiGraphicComponents/linkCircle';
import { gsap } from 'gsap';

declare const __DEV__: boolean;

function createScene(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    console.log('🎬 Creating fluid scene with renderer size:', app.renderer.width, 'x', app.renderer.height);
    const container = createTaggedContainer('fluid-scene');
    
    // Enable interactive mode to receive pointer events
    container.interactive = true;

    // Add click event listener to advance animation stage
    container.on('pointerdown', (event: PIXI.FederatedPointerEvent) => {
        console.log('🎬 Fluid scene clicked - advancing animation stage');
        engine.setAnimationStage(engine.getAnimationStage() + 1);
    });
    
    // Get renderer center for positioning
    const centerX = app.renderer.width / 2;
    const centerY = app.renderer.height / 2;
    
    // ===== SCENE PARAMETERS =====
    // Customize these values to create your fluid scene
    
    // LinkCircle demo parameters (from linkCircleDemoScene)
    const decayRadius = 120; // radius for circle A
    const decayStartPoint = { x: centerX, y: centerY };
    const radiusB = 25; // smaller circle for waist shift
    const decayEndPoint = { x: centerX + 500, y: centerY }; // ensure touching
    const width = 8; // waist width
    const unlinkThreshold = 300;
    
    // ===== CREATE DYNAMIC BLUR MAP =====
    const dynamicBlurMap: DynamicBlurMapInstance = createDynamicBlurMap({
        blurCircleCount: 12,
        blurCircleSpeed: 1.0,
        focusCircleSize: 100,
        blurCircleSize: 120,
        blurCircleWiggleRange: 60,
        blurCircleDistributionMarginFromScreen: 85,
        blurAnimationRange: 800,
        blurAnimationEase: "sine.inOut",
        rendererWidth: app.renderer.width,
        rendererHeight: app.renderer.height
    });
    
    // Add the dynamic blur map container to the scene
    container.addChild(dynamicBlurMap.container);
    
    // ===== CREATE LINK CIRCLES =====
    // Create two LinkCircles (from linkCircleDemoScene)
    const circleA = new LinkCircle(decayStartPoint.x, decayStartPoint.y, decayRadius, 0xffffff, unlinkThreshold, 'A');
    const circleB = new LinkCircle(decayEndPoint.x, decayEndPoint.y, radiusB, 0xffffff, unlinkThreshold, 'B');
    container.addChild(circleB);
    container.addChild(circleA);
    
    // ===== CREATE GRAPHICS =====
    // Add your fluid graphics here
    
    // ===== LOAD IBM FONT =====
    console.log('🔤 Loading IBM font...');
    
    // Load both the font XML and texture PNG
    Promise.all([
        PIXI.Assets.load('fonts/ibm/IBMPlexMono-Regular-Subset.xml'),
        PIXI.Assets.load('fonts/ibm/IBMPlexMono-Regular-Subset.png')
    ]).then(([fontData, texture]) => {
        console.log('🔤 IBM font data loaded:', fontData);
        console.log('🔤 IBM font texture loaded:', texture);
        
        try {
            // Create BitmapFont from the loaded data
            const bitmapFont = PIXI.BitmapFont.from('IBMPlexMono-Regular-Subset', fontData);
            
            console.log('🔤 Font registered successfully:', bitmapFont);
            console.log('🔤 Available fonts after registration:', Object.keys(PIXI.BitmapFont.available));
            
            // ===== CREATE TEXT WITH IBM FONT =====
            const text = new PIXI.BitmapText('ConFusion Lab', {
                fontName: 'IBMPlexMono-Regular-Subset',
                fontSize: 64,
                tint: 0xffffff, // White text
            });
            
            // Position text at the top center of the screen
            text.x = centerX - text.width / 2;
            text.y = 100;
            
            // Add text to the scene
            container.addChild(text);
            console.log('🔤 IBM font text created and added to scene at position:', text.x, text.y);
            console.log('🔤 Text dimensions:', text.width, 'x', text.height);
            
        } catch (fontError) {
            console.error('🔤 Failed to create BitmapFont:', fontError);
            
            // Fallback: try alternative approach
            try {
                console.log('🔤 Trying alternative font registration...');
                const altFont = new PIXI.BitmapFont(fontData, [texture]);
                
                const text = new PIXI.BitmapText('ConFusion Lab', {
                    fontName: 'IBMPlexMono-Regular-Subset',
                    fontSize: 64,
                    tint: 0xffffff,
                });
                
                text.x = centerX - text.width / 2;
                text.y = 100;
                container.addChild(text);
                console.log('🔤 IBM font text created with alternative method');
                
            } catch (altError) {
                console.error('🔤 Alternative font registration also failed:', altError);
                
                // Last resort: try with default PIXI font
                console.log('🔤 Using default PIXI font as fallback...');
                const fallbackText = new PIXI.Text('ConFusion Lab', {
                    fontFamily: 'Arial, sans-serif',
                    fontSize: 64,
                    fill: 0xffffff,
                });
                
                fallbackText.x = centerX - fallbackText.width / 2;
                fallbackText.y = 100;
                container.addChild(fallbackText);
                console.log('🔤 Fallback text created with default font');
            }
        }
        
    }).catch((error) => {
        console.error('🔤 Failed to load IBM font assets:', error);
    });
    
    // ===== CREATE OVERLAY TEST =====
    // Test the new overlay functionality with a circle
    console.log('🎨 Creating overlay test with center:', centerX, centerY);
    const overlayContainer = createTaggedContainer('overlay');
    
    // Create a test overlay circle with no fill and black outline
    const overlayCircle = createTaggedGraphics('overlay');
    overlayCircle.lineStyle(2, 0x000000, 1.0); // 5px BLACK outline, fully opaque
    overlayCircle.drawCircle(0, 0, 200); // Circle at origin, radius 200 (will be positioned by container)
    overlayCircle.endFill(); // No fill
    
    // Add the overlay circle to the overlay container
    overlayContainer.addChild(overlayCircle);
    
    // ===== CREATE OVERLAY TEXT =====
    // Create "confusion lab" text for the overlay
    const overlayText = new PIXI.Text('confusion lab', {
        fontFamily: 'Arial, sans-serif',
        fontSize: 48,
        fill: 0x000000, // Black text
        stroke: 0xffffff, // White stroke for contrast
        strokeThickness: 2,
        fontWeight: 'bold',
    });
    
    // Position text in the middle of the screen
    overlayText.x = centerX - overlayText.width / 2;
    overlayText.y = centerY - overlayText.height / 2;
    overlayText.anchor.set(0.5, 0.5);
    
    // Add the overlay text to the overlay container
    overlayContainer.addChild(overlayText);
    
    // Add the overlay container to the main scene
    container.addChild(overlayContainer);
    
    console.log('🎨 Overlay container created with', overlayContainer.children.length, 'children');
    console.log('🎨 Overlay text positioned at:', overlayText.x, overlayText.y);
    console.log('🎨 Main container now has', container.children.length, 'children');
    
    // ===== ANIMATION AND INTERACTION =====
    
    // Example update function
    const updateFrame = () => {
        const mouse = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
        
        // Update dynamic blur map with mouse position
        dynamicBlurMap.updateDynamicBlurMap(mouse.x, mouse.y);
        
        // Make circleB follow mouse cursor (from linkCircleDemoScene)
        if (mouse.x !== undefined && mouse.y !== undefined) {
            circleB.x = mouse.x;
            circleB.y = mouse.y;
        }
        
        // Make overlay circle and text follow mouse cursor
        if (mouse.x !== undefined && mouse.y !== undefined) {
            overlayContainer.x = mouse.x;
            overlayContainer.y = mouse.y;
        }
        
        // Update link circles
        lineLinkCircles(container, {
            waistWidth: width,
            fillColor: 0xffffff,
        });
        
        // Add your fluid update logic here
    };
    
    // Store update functions on container for external access
    container.updateBlurMapPosition = updateFrame;
    
    // Animation stage handler - responds to animationStage changes
    container.updateAnimationStage = (stage: number) => {
        console.log('🎬 Fluid animation stage changed to:', stage);
        
        // When animation stage reaches 2, animate both circles to scale 0 and trigger Webflow interaction
        if (stage === 2) {
            console.log('🎬 Animating circles to scale 0 with GSAP');
            
            // Animate both circles to scale 0 using GSAP
            gsap.to(circleA.scale, {
                x: 0,
                y: 0,
                duration: 1.0,
                ease: "power2.inOut"
            });
            
            gsap.to(circleB.scale, {
                x: 0,
                y: 0,
                duration: 1.0,
                ease: "power2.inOut"
            });
            
            // Trigger Webflow interaction
            const wfIx = (window as any).Webflow?.require("ix3");
            if (wfIx) {
                console.log('🎬 Triggering Webflow interaction: show-landing-text');
                wfIx.emit("show-landing-text");
            } else {
                console.warn('🎬 Webflow ix3 not available');
            }
        }
    };
    
    // ===== INITIALIZATION =====
    
    // Set up initial position
    updateFrame();
    
    // Optional: Add any custom initialization logic here
    
    console.log('🎬 Fluid scene container created with', container.children.length, 'children');
    return container;
}

// ===== SCENE CONFIGURATION =====
// Customize this configuration for your fluid scene's needs
const SCENE_CONFIG: SceneConfig = {
    // Rive and overlay URLs
    riveFileUrl: getAssetUrl('rive/new_landing.riv'),
    overlayImageUrl: getAssetUrl('Seamless_01_CompBW.jpeg'),
    
    // Rendering scales for different passes
    scaleRiveMain: DEFAULT_SCENE_CONFIG.scaleRiveMain,
    scaleRiveShading: DEFAULT_SCENE_CONFIG.scaleRiveShading,
    scaleRiveBlurMap: DEFAULT_SCENE_CONFIG.scaleRiveBlurMap,
    scaleRiveOverlay: 1,
    scaleBlob: DEFAULT_SCENE_CONFIG.scaleBlob,
    scaleBlurred: DEFAULT_SCENE_CONFIG.scaleBlurred,
    scaleBlurMapPixi: DEFAULT_SCENE_CONFIG.scaleBlurMapPixi,
    
    // Layer control flags
    useRive: true,            // Enable Rive for fluid animations
    usePixi: true,            // Keep Pixi enabled for custom graphics
    riveOnTop: false,
    
    // Animation stage control
    animationStage: DEFAULT_SCENE_CONFIG.animationStage,
    
    // PIXI Application settings
    backgroundColor: DEFAULT_SCENE_CONFIG.backgroundColor,
    powerPreference: DEFAULT_SCENE_CONFIG.powerPreference,
    
    // Blob Pass Configuration
    blobBlurRadius: 0,
    blobBlurQuality: 1,
    blobMatteThreshold: 0.25,
    blobMatteFeather: 0,
    blobDownscale: DEFAULT_SCENE_CONFIG.blobDownscale,
    
   // Wobble Pass Configuration
   wobbleStrengthPx: 0,
   wobbleScale: 0.01,
   wobbleFPS: 0,
    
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
        console.log('🎬 Mounting fluid scene to node:', node);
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
