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
import { createDynamicBlurMap, type DynamicBlurMapInstance } from '../pixiGraphicComponents/dynamicBlurMap';
import { LinkCircle } from '../pixiGraphicComponents/linkCircle';
import { createLinedLabel } from '../pixiGraphicComponents/linedLabel';
import { createText } from '../pixiGraphicComponents/textUtility';
import { gsap } from 'gsap';

declare const __DEV__: boolean;

/**
 * Video Fluid Scene - Advanced Integration
 * 
 * This scene demonstrates a complete integration of video with the rendering pipeline,
 * combining video content with Pixi graphics in a way similar to Rive integration.
 */

// Store video instance at module level so it persists
let videoMain: RtVideo | null = null;

function createScene(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    console.log('🎬 Creating video fluid scene with renderer size:', app.renderer.width, 'x', app.renderer.height);
    const container = createTaggedContainer('video-fluid-scene');
    
    const centerX = app.renderer.width / 2;
    const centerY = app.renderer.height / 2;
    
    // ===== CREATE VIDEO LAYER =====
    console.log('🎥 Creating video texture...');
    const videoSrc = getAssetUrl('video/animation01compressed.mp4');
    videoMain = new RtVideo(app, videoSrc, true, true);
    
    const videoSprite = new PIXI.Sprite(videoMain.getTexture());
    videoSprite.width = app.renderer.width;
    videoSprite.height = app.renderer.height;
    const videoContainer = createTaggedContainer('main');
    videoContainer.addChild(videoSprite);
    container.addChild(videoContainer);
    
    // ===== SCENE PARAMETERS =====
    const circleARadius = 120;
    const circleAPosition = { x: centerX, y: centerY };
    const circleBRadius = 25;
    const unlinkThreshold = 200;
    let circleAActivated = false;
    const circleABeginCursorAwayThreshold = 150;
    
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
    
    container.addChild(dynamicBlurMap.container);
    
    // ===== CREATE LINK CIRCLES =====
    const circleA = new LinkCircle(circleAPosition.x, circleAPosition.y, 0, 0xffffff, unlinkThreshold, 'A');
    const circleB = new LinkCircle(centerX + 500, centerY, circleBRadius, 0xffffff, unlinkThreshold, 'B');
    
    circleA.enableInteractive();
    circleA.on('pointerdown', (event: PIXI.FederatedPointerEvent) => {
        console.log('🎬 Circle A clicked - advancing animation stage');
        engine.setAnimationStage(engine.getAnimationStage() + 1);
        event.stopPropagation();
    });
    
    container.addChild(circleB);
    
    // ===== CREATE LINED LABEL =====
    const linedLabel = createLinedLabel({
        x: 0,
        y: 0,
        text: 'video + pixi',
        directionX: 'left',
        directionY: 'up',
        autoDirection: true,
        rendererWidth: app.renderer.width,
        rendererHeight: app.renderer.height,
        lineColor: 0xffffff,
        lineWidth: 1,
        lineAlpha: 1.0,
        textConfig: {
            fontSize: 12,
            fontFamily: 'IBMPlexMono-Regular-smallsubset, monospace',
            fill: 0xffffff
        }
    });
    
    container.addChild(linedLabel.container);
    
    let isLabelVisible = true;
    let prevAnimationStage = engine.getAnimationStage();
    
    if (prevAnimationStage !== 1) {
        linedLabel.toggleVisibility(false);
        isLabelVisible = false;
    }
    
    // ===== MAIN UPDATE LOOP =====
    const updateFrame = () => {
        // Update video texture
        if (videoMain) {
            videoMain.updateTexture();
        }
        
        const currentAnimationStage = engine.getAnimationStage();
        const animationStageChanged = currentAnimationStage !== prevAnimationStage;
        
        if (animationStageChanged && currentAnimationStage !== 1) {
            if (isLabelVisible) {
                linedLabel.toggleVisibility(false);
                isLabelVisible = false;
            }
        }
        
        prevAnimationStage = currentAnimationStage;
        const mouse = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
        
        // STAGE 0: CircleA Activation
        if (!circleAActivated && mouse.x !== undefined && mouse.y !== undefined) {
            const dxFromCenter = mouse.x - circleAPosition.x;
            const dyFromCenter = mouse.y - circleAPosition.y;
            const distanceFromCenter = Math.sqrt(dxFromCenter * dxFromCenter + dyFromCenter * dyFromCenter);
            
            if (distanceFromCenter > circleABeginCursorAwayThreshold) {
                circleAActivated = true;
                
                const radiusState = { value: 0 };
                gsap.to(radiusState, {
                    value: circleARadius,
                    duration: 1.5,
                    delay: 1.7,
                    ease: "power2.out",
                    onStart: () => {
                        container.addChild(circleA);
                    },
                    onUpdate: () => {
                        circleA.setRadius(radiusState.value);
                    }
                });
            }
        }
        
        // Update dynamic blur map
        dynamicBlurMap.updateDynamicBlurMap(mouse.x, mouse.y);
        
        // Make circleB follow mouse cursor
        if (mouse.x !== undefined && mouse.y !== undefined) {
            circleB.x = mouse.x;
            circleB.y = mouse.y;
        }
        
        // Update label position
        linedLabel.updatePosition(circleB.x + circleB.body.x, circleB.y + circleB.body.y);
    };
    
    container.updateBlurMapPosition = updateFrame;
    
    container.updateAnimationStage = (stage: number) => {
        console.log('🎬 Video fluid animation stage changed to:', stage);
        
        if (stage === 2) {
            console.log('🎬 Transitioning to Stage 2');
            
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
        }
    };
    
    updateFrame();
    
    console.log('🎬 Video fluid scene container created with', container.children.length, 'children');
    
    return container;
}

// ===== SCENE CONFIGURATION =====
const VIDEO_FLUID_SCENE_CONFIG: SceneConfig = {
    riveFileUrl: '', // Not used
    overlayImageUrl: getAssetUrl('Seamless_01_CompBW.jpeg'),
    
    scaleRiveMain: DEFAULT_SCENE_CONFIG.scaleRiveMain,
    scaleRiveShading: DEFAULT_SCENE_CONFIG.scaleRiveShading,
    scaleRiveBlurMap: DEFAULT_SCENE_CONFIG.scaleRiveBlurMap,
    scaleRiveOverlay: DEFAULT_SCENE_CONFIG.scaleRiveOverlay,
    scaleBlob: DEFAULT_SCENE_CONFIG.scaleBlob,
    scaleBlurred: DEFAULT_SCENE_CONFIG.scaleBlurred,
    scaleBlurMapPixi: DEFAULT_SCENE_CONFIG.scaleBlurMapPixi,
    
    enableRive: false,
    useRive: false,
    usePixi: true,
    riveOnTop: false,
    
    animationStage: DEFAULT_SCENE_CONFIG.animationStage,
    
    backgroundColor: 0x000000,
    powerPreference: DEFAULT_SCENE_CONFIG.powerPreference,
    
    blobBlurRadius: 20,
    blobBlurQuality: 12,
    blobMatteThreshold: 0.25,
    blobMatteFeather: 0.01,
    blobDownscale: DEFAULT_SCENE_CONFIG.blobDownscale,
    
    wobbleStrengthPx: 0,
    wobbleScale: 0.01,
    wobbleFPS: 0,
    
    antialiasingStrength: DEFAULT_SCENE_CONFIG.antialiasingStrength,
    antialiasingQuality: DEFAULT_SCENE_CONFIG.antialiasingQuality,
    antialiasingSharpenStrength: DEFAULT_SCENE_CONFIG.antialiasingSharpenStrength,
    
    blurredStrength: DEFAULT_SCENE_CONFIG.blurredStrength,
    blurredQuality: DEFAULT_SCENE_CONFIG.blurredQuality,
    blurredNoiseGrain: DEFAULT_SCENE_CONFIG.blurredNoiseGrain,
    blurredGrainSize: DEFAULT_SCENE_CONFIG.blurredGrainSize,
    blurredGrainFPS: DEFAULT_SCENE_CONFIG.blurredGrainFPS,
    blurredDownscale: DEFAULT_SCENE_CONFIG.blurredDownscale,
    
    compositeTileSizePx: DEFAULT_SCENE_CONFIG.compositeTileSizePx,
    compositeOverlayStrength: DEFAULT_SCENE_CONFIG.compositeOverlayStrength,
    compositeBaseMidLift: DEFAULT_SCENE_CONFIG.compositeBaseMidLift,
    compositeBackgroundColor: DEFAULT_SCENE_CONFIG.compositeBackgroundColor,
    compositeDebugOverlayOnly: DEFAULT_SCENE_CONFIG.compositeDebugOverlayOnly,
    compositeFps: DEFAULT_SCENE_CONFIG.compositeFps,
    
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
    
    blurMapBlurRadius: DEFAULT_SCENE_CONFIG.blurMapBlurRadius,
    blurMapBlurQuality: DEFAULT_SCENE_CONFIG.blurMapBlurQuality,
    
    createScenePixiContainer: createScene,
};

// ===== EXPORT FUNCTION =====
export function initPixiRiveScenes(): void {
    console.log('🎬 initPixiRiveScenes (video fluid scene) called');
    const nodes = document.querySelectorAll('[data-pixi-rive]');
    console.log(`🎬 Found ${nodes.length} nodes with data-pixi-rive`);
    nodes.forEach((node) => {
        if (!(node instanceof HTMLElement)) return;
        console.log('🎬 Mounting video fluid scene to node:', node);
        mountPixiRive(node, undefined, VIDEO_FLUID_SCENE_CONFIG);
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
