import { mountPixiRive } from '../pipeline/engine';
import type { SceneConfig } from '../pipeline/sceneConfig';
import { createTaggedGraphics, createTaggedContainer } from '../rt/rtPixiGraphic';
import type { InputManagerContext } from '../pipeline/inputManager';
import { cssToRenderer } from '../pipeline/inputManager';
import { getAssetUrl } from '../pipeline/assetUrl';
import * as PIXI from 'pixi.js';
import { initSliderControls } from '../dev/sliderControls';

declare global {
	interface Window {
		pixiRiveScene?: {
			initPixiRiveScenes: () => void;
			setAnimationStage: (stage: number) => void;
			getAnimationStage: () => number;
		};
	}
}

declare const __DEV__: boolean;

function createSimpleTaggedScene(app: PIXI.Application, inputManager: InputManagerContext): PIXI.Container {
    console.log('🎬 Creating simple tagged scene with renderer size:', app.renderer.width, 'x', app.renderer.height);
    const container = createTaggedContainer('scene');
    const centerX = app.renderer.width / 2;
    const centerY = app.renderer.height / 2;

    // Black circle for main
    const mainCircle = createTaggedGraphics('main');
    mainCircle.beginFill(0x000000);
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
    (container as any).updateBlurMapPosition = updateBlurMapPosition;
    
    // Animation stage handler - responds to animationStage changes
    (container as any).updateAnimationStage = (stage: number) => {
        console.log('🎬 Animation stage changed to:', stage);
        
        // Example: Change circle colors based on animation stage
        switch (stage) {
            case 0:
                mainCircle.tint = 0x000000;    // Black
                shadingCircle.tint = 0x212722; // Dark green
                blurMapCircle.tint = 0xffffff; // White
                break;
            case 1:
                mainCircle.tint = 0xff0000;    // Red
                shadingCircle.tint = 0x00ff00; // Green
                blurMapCircle.tint = 0x0000ff; // Blue
                break;
            case 2:
                mainCircle.tint = 0xffff00;    // Yellow
                shadingCircle.tint = 0xff00ff; // Magenta
                blurMapCircle.tint = 0x00ffff; // Cyan
                break;
            default:
                // Reset to default
                mainCircle.tint = 0x000000;
                shadingCircle.tint = 0x212722;
                blurMapCircle.tint = 0xffffff;
        }
    };
    
    // Set up initial position
    updateBlurMapPosition();

    console.log('🎬 Scene container created with', container.children.length, 'children');
    return container;
}

// Default configuration for homeScene
const HOME_SCENE_CONFIG: SceneConfig = {
	// Rive and overlay URLs
	riveFileUrl: getAssetUrl('rive/confusion_lab_landing_page.riv'),
	overlayImageUrl: getAssetUrl('Seamless_01_CompBW.jpeg'),
	
	// Rendering scales for different passes
	scaleRiveMain: 0.5,      // default keep
	scaleRiveShading: 0.25,  // default keep
	scaleRiveBlurMap: 0.25,  // default keep
	scaleBlob: 1,          // default from rtBlob
	scaleBlurred: 1,       // tuned for performance from rtBlurred
	scaleBlurMapPixi: 0.25,     // default from blurMap container adapter usage
	
	// Layer control flags
	useRive: true,           // Flag to enable/disable Rive
	usePixi: true,           // Flag to enable/disable Pixi main container
	riveOnTop: false,         // Flag to control which is on top (true = Rive on top, false = Pixi on top)
	
	// Animation stage control (affects both Rive and Pixi)
	animationStage: 0,        // Initial animation stage
	
	// PIXI Application settings
	backgroundColor: 0x00ff44,
	powerPreference: 'high-performance',

	// Blob pass params (mirror rtBlob defaults)
	blobBlurRadius: 20,
	blobBlurQuality: 12,
	blobMatteThreshold: 0.25,
	blobMatteFeather: 0.01,

	// Wobble pass params (mirror rtWobble defaults)
	wobbleStrengthPx: 2.5,
	wobbleScale: .03,
	wobbleFPS: 3,

	// Antialiasing pass params
	antialiasingStrength: 0,
	antialiasingQuality: 0,
	antialiasingSharpenStrength: 0,

	// Blurred pass params (mirror rtBlurred defaults)
	blurredStrength: 45.0,
	blurredQuality: 1,  // 1.0 = normal quality, 0.1 = low quality, 2.0+ = high quality
	blurredNoiseGrain: 0.4,
	blurredGrainSize: 1,  // 0.1 = very fine grain, 1.0 = fine grain, 4.0 = medium grain, 16.0+ = coarse grain
	blurredGrainFPS: 3,  // 0 = no animation, 6 = 6 FPS grain animation

	// Composite pass params (mirror rtComposite defaults)
	compositeTileSizePx:  320.0,
	compositeOverlayStrength: 1,
	compositeBaseMidLift: 0.35,
	compositeBackgroundColor: 0xffffff,
	compositeDebugOverlayOnly: false,
	compositeFps: 3.0,  // 6 FPS for tile animation (changes every 0.1 seconds)

	// Shading post params (mirror rtShading defaults)
	shadingBlurStrength: 60,
	shadingBackgroundColor: 0xBBC2C5,
	shadingBlurQuality: 8,

	// BlurMap post processing params
	blurMapBlurRadius: 90,
	blurMapBlurQuality: 8,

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
		mountPixiRive(node, undefined, HOME_SCENE_CONFIG);
	});
}

// Expose a tiny global for the embed to call
if (typeof window !== 'undefined') {
	window.pixiRiveScene = {
		initPixiRiveScenes,
		// Helper function to control animation stage from console
		setAnimationStage: (stage: number) => {
			if ((window as any).pixiRiveEngine) {
				(window as any).pixiRiveEngine.setAnimationStage(stage);
				console.log('🎬 Animation stage set to:', stage);
			} else {
				console.warn('🎬 Engine not available yet');
			}
		},
		getAnimationStage: () => {
			if ((window as any).pixiRiveEngine) {
				const stage = (window as any).pixiRiveEngine.getAnimationStage();
				console.log('🎬 Current animation stage:', stage);
				return stage;
			} else {
				console.warn('🎬 Engine not available yet');
				return -1;
			}
		}
	};
}

// In dev, auto-initialize for convenience on the demo index.html
if (typeof __DEV__ !== 'undefined' && __DEV__) {
	window.addEventListener('load', () => {
		initPixiRiveScenes();
		initSliderControls();
	});
}



