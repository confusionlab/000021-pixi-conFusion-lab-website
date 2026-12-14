import { mountPixiRive } from '../pipeline/engine';
import type { Engine } from '../pipeline/engine';
import type { SceneConfig } from '../pipeline/sceneConfig';
import { DEFAULT_SCENE_CONFIG } from '../pipeline/sceneConfig';
import { createTaggedGraphics, createTaggedContainer, type SceneContainer } from '../rt/rtPixiGraphic';
import type { InputManagerContext } from '../pipeline/inputManager';
import { cssToRenderer } from '../pipeline/inputManager';
import { getAssetUrl } from '../pipeline/assetUrl';
import * as PIXI from 'pixi.js';
import { RtVideo } from '../rt/rtVideo';
import { initSliderControls } from '../dev/sliderControls';

declare const __DEV__: boolean;

/**
 * Video + Pixi Scene
 * 
 * This scene demonstrates how to combine video content with Pixi graphics,
 * similar to how Rive animations are combined with Pixi.
 * 
 * The scene includes:
 * - A video texture rendered as the base layer
 * - Interactive Pixi graphics overlaid on top
 * - Mouse-following elements
 */

// Store video instance at module level so it persists
let videoMain: RtVideo | null = null;

function createScene(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    console.log('🎬 Creating video + Pixi scene with renderer size:', app.renderer.width, 'x', app.renderer.height);
    const container = createTaggedContainer('video-pixi-scene');
    
    // Get renderer center for positioning
    const centerX = app.renderer.width / 2;
    const centerY = app.renderer.height / 2;
    
    // ===== CREATE VIDEO LAYER =====
    console.log('🎥 Creating video texture...');
    const videoSrc = getAssetUrl('video/animation01compressed.mp4');
    videoMain = new RtVideo(app, videoSrc, true, true);
    
    // Create a sprite to display the video
    const videoSprite = new PIXI.Sprite(videoMain.getTexture());
    videoSprite.width = app.renderer.width;
    videoSprite.height = app.renderer.height;
    videoSprite.x = 0;
    videoSprite.y = 0;

    // Add video sprite to a 'main' tagged container so it goes into rtMainPixi
    const videoContainer = createTaggedContainer('main');
    videoContainer.addChild(videoSprite);
    container.addChild(videoContainer);
    
    // ===== CREATE PIXI GRAPHICS OVERLAY =====
    
    // Create a white circle that follows the mouse
    const cursorCircle = createTaggedGraphics('main');
    cursorCircle.beginFill(0xffffff, 0.8); // White with 80% opacity
    cursorCircle.drawCircle(0, 0, 30);
    cursorCircle.endFill();
    cursorCircle.x = centerX;
    cursorCircle.y = centerY;
    container.addChild(cursorCircle);
    
    // Create a darker circle for shading layer
    const shadingCircle = createTaggedGraphics('shading');
    shadingCircle.beginFill(0x14171c); // Dark color
    shadingCircle.drawCircle(0, 0, 60);
    shadingCircle.endFill();
    shadingCircle.x = centerX;
    shadingCircle.y = centerY;
    container.addChild(shadingCircle);
    
    // Create a blur map circle
    const blurMapCircle = createTaggedGraphics('blurMap');
    blurMapCircle.beginFill(0xffffff, 0);
    blurMapCircle.drawCircle(0, 0, 150);
    blurMapCircle.endFill();
    blurMapCircle.x = centerX;
    blurMapCircle.y = centerY;
    container.addChild(blurMapCircle);
    
    // ===== UPDATE LOOP =====
    let updateCallCount = 0;
    const updateFrame = () => {
        if (updateCallCount < 3) {
            console.log('🎬 videoPixiScene updateFrame called, frame:', updateCallCount);
            updateCallCount++;
        }
        
        // Update video texture
        if (videoMain) {
            videoMain.updateTexture();
        }
        
        // Update cursor-following graphics
        const mousePos = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
        if (mousePos.x !== undefined && mousePos.y !== undefined) {
            cursorCircle.x = mousePos.x;
            cursorCircle.y = mousePos.y;
            
            shadingCircle.x = mousePos.x;
            shadingCircle.y = mousePos.y;
            
            blurMapCircle.x = mousePos.x;
            blurMapCircle.y = mousePos.y;
        }
    };
    
    // Store update function on container
    container.updateBlurMapPosition = updateFrame;
    
    // Animation stage handler
    container.updateAnimationStage = (stage: number) => {
        console.log('🎬 Video scene animation stage changed to:', stage);
        // Add custom animation stage logic here if needed
    };
    
    // Set up initial position
    updateFrame();
    
    console.log('🎬 Video + Pixi scene container created with', container.children.length, 'children');
    
    return container;
}

// Default video scene configuration
const VIDEO_SCENE_CONFIG: SceneConfig = {
    // Rive and overlay URLs (not used, but required by interface)
    riveFileUrl: '', // Not used
    overlayImageUrl: getAssetUrl('Seamless_01_CompBW.jpeg'),
    
    // Rendering scales for different passes
    scaleRiveMain: DEFAULT_SCENE_CONFIG.scaleRiveMain,
    scaleRiveShading: DEFAULT_SCENE_CONFIG.scaleRiveShading,
    scaleRiveBlurMap: DEFAULT_SCENE_CONFIG.scaleRiveBlurMap,
    scaleRiveOverlay: DEFAULT_SCENE_CONFIG.scaleRiveOverlay,
    scaleBlob: DEFAULT_SCENE_CONFIG.scaleBlob,
    scaleBlurred: DEFAULT_SCENE_CONFIG.scaleBlurred,
    scaleBlurMapPixi: DEFAULT_SCENE_CONFIG.scaleBlurMapPixi,
    
    // Layer control flags - disable Rive since we're using video
    enableRive: false,
    useRive: false,
    usePixi: true,
    riveOnTop: false,
    
    // Animation stage control
    animationStage: DEFAULT_SCENE_CONFIG.animationStage,
    
    // PIXI Application settings
    backgroundColor: 0x000000, // Black background
    powerPreference: DEFAULT_SCENE_CONFIG.powerPreference,
    
    // Blob Pass Configuration
    blobBlurRadius: 20,
    blobBlurQuality: 12,
    blobMatteThreshold: 0.25,
    blobMatteFeather: 0.01,
    blobDownscale: DEFAULT_SCENE_CONFIG.blobDownscale,
    
    // Wobble Pass Configuration
    wobbleStrengthPx: 0,
    wobbleScale: 0.01,
    wobbleFPS: 0,
    
    // Antialiasing pass params
    antialiasingStrength: DEFAULT_SCENE_CONFIG.antialiasingStrength,
    antialiasingQuality: DEFAULT_SCENE_CONFIG.antialiasingQuality,
    antialiasingSharpenStrength: DEFAULT_SCENE_CONFIG.antialiasingSharpenStrength,
    
    // Blurred pass params
    blurredStrength: DEFAULT_SCENE_CONFIG.blurredStrength,
    blurredQuality: DEFAULT_SCENE_CONFIG.blurredQuality,
    blurredNoiseGrain: DEFAULT_SCENE_CONFIG.blurredNoiseGrain,
    blurredGrainSize: DEFAULT_SCENE_CONFIG.blurredGrainSize,
    blurredGrainFPS: DEFAULT_SCENE_CONFIG.blurredGrainFPS,
    blurredDownscale: DEFAULT_SCENE_CONFIG.blurredDownscale,
    
    // Composite pass params
    compositeTileSizePx: DEFAULT_SCENE_CONFIG.compositeTileSizePx,
    compositeOverlayStrength: DEFAULT_SCENE_CONFIG.compositeOverlayStrength,
    compositeBaseMidLift: DEFAULT_SCENE_CONFIG.compositeBaseMidLift,
    compositeBackgroundColor: DEFAULT_SCENE_CONFIG.compositeBackgroundColor,
    compositeDebugOverlayOnly: DEFAULT_SCENE_CONFIG.compositeDebugOverlayOnly,
    compositeFps: DEFAULT_SCENE_CONFIG.compositeFps,
    
    // Shading post params
    shadingBlurRadius: DEFAULT_SCENE_CONFIG.shadingBlurRadius,
    shadingBackgroundColor: DEFAULT_SCENE_CONFIG.shadingBackgroundColor,
    shadingBlurQuality: DEFAULT_SCENE_CONFIG.shadingBlurQuality,
    shadingDisplacementScale: DEFAULT_SCENE_CONFIG.shadingDisplacementScale,
    shadingDisplacementRadius: DEFAULT_SCENE_CONFIG.shadingDisplacementRadius,
    shadingDisplacementFbmOctaves: DEFAULT_SCENE_CONFIG.shadingDisplacementFbmOctaves,
    shadingBlurBeforeWarp: DEFAULT_SCENE_CONFIG.shadingBlurBeforeWarp,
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
export function initPixiRiveScenes(): void {
    console.log('🎬 initPixiRiveScenes (video scene) called');
    const nodes = document.querySelectorAll('[data-pixi-rive]');
    console.log(`🎬 Found ${nodes.length} nodes with data-pixi-rive`);
    nodes.forEach((node) => {
        if (!(node instanceof HTMLElement)) return;
        console.log('🎬 Mounting video + Pixi scene to node:', node);
        mountPixiRive(node, undefined, VIDEO_SCENE_CONFIG);
    });
}

// ===== DEV AUTO-INITIALIZATION =====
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

