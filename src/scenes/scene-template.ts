import { mountPixiRive } from '../main';

declare global {
	interface Window {
		pixiRiveScene?: {
			initPixiRiveScenes: () => void;
		};
	}
}

declare const __DEV__: boolean;

/**
 * Scene-specific configuration
 * Modify these values to customize the scene behavior
 */
const SCENE_CONFIG = {
	// Rive file URL - can be different for each scene
	riveFileUrl: 'https://confusion-lab-graphics.vercel.app/rive/confusion_lab_landing_page.riv',
	
	// Overlay image URL - can be different for each scene
	overlayImageUrl: 'https://confusion-lab-graphics.vercel.app/Seamless_01_CompBW.webp',
	
	// Maximum render dimension - can be customized per scene
	maxRenderDimension: undefined, // Uses default from resolution.ts
	
	// Scene-specific initialization logic can be added here
	onInit: () => {
		console.log('Scene initialized');
		// Add any scene-specific setup here
	},
	
	// Scene-specific cleanup logic can be added here
	onDestroy: () => {
		console.log('Scene destroyed');
		// Add any scene-specific cleanup here
	}
};

export function initPixiRiveScenes(): void {
	const nodes = document.querySelectorAll('[data-pixi-rive]');
	nodes.forEach((node) => {
		if (!(node instanceof HTMLElement)) return;
		
		// Mount the Pixi.js scene with scene-specific configuration
		const game = mountPixiRive(
			node, 
			SCENE_CONFIG.maxRenderDimension,
			SCENE_CONFIG.riveFileUrl,
			SCENE_CONFIG.overlayImageUrl
		);
		
		// Call scene-specific initialization
		SCENE_CONFIG.onInit();
		
		// Store reference for cleanup if needed
		(node as any).__pixiGame = game;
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

