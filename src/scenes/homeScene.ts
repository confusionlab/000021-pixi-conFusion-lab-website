import { mountPixiRive } from '../main';

declare global {
	interface Window {
		pixiRiveScene?: {
			initPixiRiveScenes: () => void;
		};
	}
}

declare const __DEV__: boolean;

// Scene-specific configuration for homeScene
export interface HomeSceneConfig {
	// Rive and overlay URLs
	riveFileUrl: string;
	overlayImageUrl: string;
	
	// Rendering scales for different passes
	scaleRiveMain: number;
	scaleRiveShading: number;
	scaleRiveBlurMap: number;
	scaleBlob: number;
	scaleBlurred: number;
	scaleBlurMapPixi: number;
	
	// Layer control flags
	useRive: boolean;
	usePixi: boolean;
	riveOnTop: boolean;
	
	// PIXI Application settings
	backgroundColor: number;
	powerPreference: 'high-performance' | 'low-power' | 'default';

	// Blob pass params
	blobBlurRadius: number;
	blobBlurQuality: number;
	blobMatteThreshold: number;
	blobMatteFeather: number;

	// Wobble pass params
	wobbleStrengthPx: number;
	wobbleScale: number;
	wobbleSpeed: number;

	// Blurred pass params
	blurredStrength: number;
	blurredQuality: number;
	blurredNoiseGrain: number;

	// Composite pass params
	compositeTileSizePx: number;
	compositeOverlayStrength: number; // 0..1
	compositeBaseMidLift: number;     // 0..1
	compositeBackgroundColor: number;
	compositeDebugOverlayOnly: boolean;
	compositeFps: number;

	// Shading post params
	shadingBlurStrength: number;
	shadingBackgroundColor: number;
	shadingBlurQuality: number;

	// BlurMap generator params
	blurMapBlurRadius: number;
	blurMapBlurQuality: number;
	blurMapCircleRadius: number;
	blurMapOrbitRadius: number;
	blurMapRotationSpeed: number;
}

// Default configuration for homeScene
const HOME_SCENE_CONFIG: HomeSceneConfig = {
	// Rive and overlay URLs
	riveFileUrl: 'https://confusion-lab-graphics.vercel.app/rive/confusion_lab_landing_page.riv',
	overlayImageUrl: 'https://confusion-lab-graphics.vercel.app/Seamless_01_CompBW.webp',
	
	// Rendering scales for different passes
	scaleRiveMain: 0.5,      // default keep
	scaleRiveShading: 0.25,  // default keep
	scaleRiveBlurMap: 0.25,  // default keep
	scaleBlob: 0.5,          // default from rtBlob
	scaleBlurred: 0.4,       // tuned for performance from rtBlurred
	scaleBlurMapPixi: 1,     // default from blurMap container adapter usage
	
	// Layer control flags
	useRive: true,           // Flag to enable/disable Rive
	usePixi: true,           // Flag to enable/disable Pixi main container
	riveOnTop: true,         // Flag to control which is on top (true = Rive on top, false = Pixi on top)
	
	// PIXI Application settings
	backgroundColor: 0x00ff44,
	powerPreference: 'high-performance',

	// Blob pass params (mirror rtBlob defaults)
	blobBlurRadius: 50,
	blobBlurQuality: 12,
	blobMatteThreshold: 0.5,
	blobMatteFeather: 0.03,

	// Wobble pass params (mirror rtWobble defaults)
	wobbleStrengthPx: 3,
	wobbleScale: 0.035,
	wobbleSpeed: 1.2,

	// Blurred pass params (mirror rtBlurred defaults)
	blurredStrength: 70.0,
	blurredQuality: 12.0,
	blurredNoiseGrain: 0.4,

	// Composite pass params (mirror rtComposite defaults)
	compositeTileSizePx: 320.0,
	compositeOverlayStrength: 1.0,
	compositeBaseMidLift: 0.35,
	compositeBackgroundColor: 0xffffff,
	compositeDebugOverlayOnly: false,
	compositeFps: 120.0,

	// Shading post params (mirror rtShading defaults)
	shadingBlurStrength: 50,
	shadingBackgroundColor: 0xBBC7CF,
	shadingBlurQuality: 8,

	// BlurMap generator params (mirror blurMapContainer defaults)
	blurMapBlurRadius: 0,
	blurMapBlurQuality: 2,
	blurMapCircleRadius: 60,
	blurMapOrbitRadius: 100,
	blurMapRotationSpeed: 0.02,
};

export function initPixiRiveScenes(): void {
	const nodes = document.querySelectorAll('[data-pixi-rive]');
	nodes.forEach((node) => {
		if (!(node instanceof HTMLElement)) return;
		mountPixiRive(node, undefined, HOME_SCENE_CONFIG);
	});
}

// Expose a tiny global for the embed to call
if (typeof window !== 'undefined') {
	window.pixiRiveScene = {
		initPixiRiveScenes,
	};
}

// In dev, auto-initialize for convenience on the demo index.html
if (typeof __DEV__ !== 'undefined' && __DEV__) {
	window.addEventListener('load', () => initPixiRiveScenes());
}


