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

declare const __DEV__: boolean;

function createSimpleTaggedScene(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    console.log('🎬 Creating simple tagged scene with renderer size:', app.renderer.width, 'x', app.renderer.height);
    const container = createTaggedContainer('scene');
    const centerX = app.renderer.width / 2;
    const centerY = app.renderer.height / 2;

    // Enable interactive mode to receive pointer events
    container.interactive = true;

    // Add click event listener to advance animation stage
    container.on('pointerdown', (event: PIXI.FederatedPointerEvent) => {
        console.log('🎬 Container clicked - advancing animation stage');
        engine.setAnimationStage(engine.getAnimationStage() + 1);
    });

    // White circle for main
    const mainCircle = createTaggedGraphics('main');
    mainCircle.beginFill(0xffffff);
    mainCircle.drawCircle(0, 0, 20);
    mainCircle.endFill();
    mainCircle.x = centerX - 200;
    mainCircle.y = centerY;
    container.addChild(mainCircle);
    console.log('🎬 Added main circle at', mainCircle.x, mainCircle.y);

    // Red circle for shading
    const shadingCircle = createTaggedGraphics('shading');
    shadingCircle.beginFill(0x212722);
    shadingCircle.drawCircle(0, 0, 50);
    shadingCircle.endFill();
    shadingCircle.x = centerX;
    shadingCircle.y = centerY;
    container.addChild(shadingCircle);
    console.log('🎬 Added shading circle at', shadingCircle.x, shadingCircle.y);

    // Blue circle for blurMap - will follow cursor
    const blurMapCircle = createTaggedGraphics('blurMap');
    // blurMapCircle.beginFill(0xffffff);
    blurMapCircle.drawCircle(0, 0, 120);
    // blurMapCircle.endFill();
    blurMapCircle.x = centerX + 200;
    blurMapCircle.y = centerY;
    container.addChild(blurMapCircle);
    console.log('🎬 Added blurMap circle at', blurMapCircle.x, blurMapCircle.y);

    // Set up mouse tracking for blurMapCircle
    const updateBlurMapPosition = () => {
        const mousePos = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
        blurMapCircle.x = mousePos.x;
        blurMapCircle.y = mousePos.y;
		mainCircle.x = mousePos.x;
		mainCircle.y = mousePos.y;
		shadingCircle.x = mousePos.x;
		shadingCircle.y = mousePos.y;
    };

    // Store the update function on the container for external access
    container.updateBlurMapPosition = updateBlurMapPosition;
    
    // Animation stage handler - responds to animationStage changes
    container.updateAnimationStage = (stage: number) => {
        console.log('🎬 Animation stage changed to:', stage);
        // Add your custom animation stage logic here
    };
    
    // Set up initial position
    updateBlurMapPosition();

    console.log('🎬 Scene container created with', container.children.length, 'children');
    return container;
}

// Default configuration for oldLandingPageScene
const OLD_LANDING_PAGE_SCENE_CONFIG: SceneConfig = {
	// Rive and overlay URLs
	riveFileUrl: getAssetUrl('rive/confusion_lab_landing_page.riv'),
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
	enableRive: DEFAULT_SCENE_CONFIG.enableRive, // Set to false to disable Rive entirely (no mounting, no combining - Pixi only)
	useRive: DEFAULT_SCENE_CONFIG.useRive,
	usePixi: DEFAULT_SCENE_CONFIG.usePixi,
	riveOnTop: DEFAULT_SCENE_CONFIG.riveOnTop,
	
	// Animation stage control (affects both Rive and Pixi)
	animationStage: DEFAULT_SCENE_CONFIG.animationStage,
	
	// PIXI Application settings
	backgroundColor: DEFAULT_SCENE_CONFIG.backgroundColor,
	powerPreference: DEFAULT_SCENE_CONFIG.powerPreference,

	// Blob pass params (mirror rtBlob defaults)
	blobBlurRadius: DEFAULT_SCENE_CONFIG.blobBlurRadius,
	blobBlurQuality: DEFAULT_SCENE_CONFIG.blobBlurQuality,
	blobMatteThreshold: DEFAULT_SCENE_CONFIG.blobMatteThreshold,
	blobMatteFeather: DEFAULT_SCENE_CONFIG.blobMatteFeather,
	blobDownscale: DEFAULT_SCENE_CONFIG.blobDownscale,

	// Wobble pass params (mirror rtWobble defaults)
	wobbleStrengthPx: DEFAULT_SCENE_CONFIG.wobbleStrengthPx,
	wobbleScale: DEFAULT_SCENE_CONFIG.wobbleScale,
	wobbleFPS: DEFAULT_SCENE_CONFIG.wobbleFPS,

	// Antialiasing pass params
	antialiasingStrength: DEFAULT_SCENE_CONFIG.antialiasingStrength,
	antialiasingQuality: DEFAULT_SCENE_CONFIG.antialiasingQuality,
	antialiasingSharpenStrength: DEFAULT_SCENE_CONFIG.antialiasingSharpenStrength,

	// Blurred pass params (mirror rtBlurred defaults)
	blurredStrength: DEFAULT_SCENE_CONFIG.blurredStrength,
	blurredQuality: DEFAULT_SCENE_CONFIG.blurredQuality,  // 1.0 = normal quality, 0.1 = low quality, 2.0+ = high quality
	blurredNoiseGrain: DEFAULT_SCENE_CONFIG.blurredNoiseGrain,
	blurredGrainSize: DEFAULT_SCENE_CONFIG.blurredGrainSize,  // 0.1 = very fine grain, 1.0 = fine grain, 4.0 = medium grain, 16.0+ = coarse grain
	blurredGrainFPS: DEFAULT_SCENE_CONFIG.blurredGrainFPS,  // 0 = no animation, 6 = 6 FPS grain animation
	blurredDownscale: DEFAULT_SCENE_CONFIG.blurredDownscale,

	// Composite pass params (mirror rtComposite defaults)
	compositeTileSizePx: DEFAULT_SCENE_CONFIG.compositeTileSizePx,
	compositeOverlayStrength: DEFAULT_SCENE_CONFIG.compositeOverlayStrength,
	compositeBaseMidLift: DEFAULT_SCENE_CONFIG.compositeBaseMidLift,
	compositeBackgroundColor: DEFAULT_SCENE_CONFIG.compositeBackgroundColor,
	compositeDebugOverlayOnly: DEFAULT_SCENE_CONFIG.compositeDebugOverlayOnly,
	compositeFps: DEFAULT_SCENE_CONFIG.compositeFps,  // 6 FPS for tile animation (changes every 0.1 seconds)

	// Shading post params (mirror rtShading defaults)
	shadingBlurRadius: DEFAULT_SCENE_CONFIG.shadingBlurRadius,
	shadingBackgroundColor: DEFAULT_SCENE_CONFIG.shadingBackgroundColor,
	shadingBlurQuality: DEFAULT_SCENE_CONFIG.shadingBlurQuality,
	// Ink-bleed parameters
	shadingDisplacementScale: DEFAULT_SCENE_CONFIG.shadingDisplacementScale,
	shadingDisplacementRadius: DEFAULT_SCENE_CONFIG.shadingDisplacementRadius,
	shadingDisplacementFbmOctaves: DEFAULT_SCENE_CONFIG.shadingDisplacementFbmOctaves,
	shadingBlurBeforeWarp: DEFAULT_SCENE_CONFIG.shadingBlurBeforeWarp,
	// Cloud gradient background parameters
	shadingUseCloudBackground: false,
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

	// Provide scene-level Pixi content
	createScenePixiContainer: createSimpleTaggedScene,
};

export function initPixiRiveScenes(): void {
	console.log('🎬 initPixiRiveScenes called');
	const nodes = document.querySelectorAll('[data-pixi-rive]');
	console.log(`🎬 Found ${nodes.length} nodes with data-pixi-rive`);
	nodes.forEach((node) => {
		if (!(node instanceof HTMLElement)) return;
		console.log('🎬 Mounting PixiRive to node:', node);
		mountPixiRive(node, undefined, OLD_LANDING_PAGE_SCENE_CONFIG);
	});
}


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



