import { mountPixiRive } from '../pipeline/engine';
import type { SceneConfig } from '../pipeline/sceneConfig';
import { createTaggedGraphics, createTaggedContainer } from '../rt/rtPixiGraphic';
import type { InputManagerContext } from '../pipeline/inputManager';
import { cssToRenderer } from '../pipeline/inputManager';
import { getAssetUrl } from '../pipeline/assetUrl';
import * as PIXI from 'pixi.js';

declare global {
	interface Window {
		pixiRiveScene?: {
			initPixiRiveScenes: () => void;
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
	};
}

// In dev, auto-initialize for convenience on the demo index.html
if (typeof __DEV__ !== 'undefined' && __DEV__) {
	window.addEventListener('load', () => {
		initPixiRiveScenes();
		setupBlurControlPanel();
	});
}

// Global reference to the engine for slider controls
let globalEngine: any = null;

// Setup blur control panel functionality
function setupBlurControlPanel(): void {
	const panel = document.getElementById('blur-control-panel');
	const toggleButton = document.getElementById('panel-toggle');
	
	if (!panel || !toggleButton) return;
	
	let isVisible = false;
	
	// Toggle panel visibility
	function togglePanel() {
		isVisible = !isVisible;
		if (panel) panel.classList.toggle('visible', isVisible);
		if (toggleButton) toggleButton.textContent = isVisible ? '✕' : '⚙️';
	}
	
	// Button click toggle
	toggleButton.addEventListener('click', togglePanel);
	
	// Keyboard toggle (C key)
	document.addEventListener('keydown', (e) => {
		if (e.key === 'c' || e.key === 'C') {
			e.preventDefault();
			togglePanel();
		}
	});
	
	// Get engine reference from the global window object
	// We'll need to modify the engine to expose itself globally
	setTimeout(() => {
		// Try to get engine from window object
		if ((window as any).pixiRiveEngine) {
			globalEngine = (window as any).pixiRiveEngine;
			setupSliderControls();
		}
	}, 1000);
}

// Setup slider controls
function setupSliderControls(): void {
	if (!globalEngine) {
		console.warn('Engine not available for slider controls');
		return;
	}
	
	// Blob Pass Controls
	const blobBlurRadius = document.getElementById('blob-blur-radius') as HTMLInputElement;
	const blobBlurQuality = document.getElementById('blob-blur-quality') as HTMLInputElement;
	const blobMatteThreshold = document.getElementById('blob-matte-threshold') as HTMLInputElement;
	const blobMatteFeather = document.getElementById('blob-matte-feather') as HTMLInputElement;
	
	// Shading Pass Controls
	const shadingBlurStrength = document.getElementById('shading-blur-strength') as HTMLInputElement;
	const shadingBlurQuality = document.getElementById('shading-blur-quality') as HTMLInputElement;
	const shadingBackgroundColor = document.getElementById('shading-background-color') as HTMLInputElement;
	
	// BlurMap Pass Controls
	const blurmapBlurRadius = document.getElementById('blurmap-blur-radius') as HTMLInputElement;
	const blurmapBlurQuality = document.getElementById('blurmap-blur-quality') as HTMLInputElement;

	// Wobble Pass Controls
	const wobbleStrength = document.getElementById('wobble-strength') as HTMLInputElement;
	const wobbleScale = document.getElementById('wobble-scale') as HTMLInputElement;
	const wobbleFPS = document.getElementById('wobble-fps') as HTMLInputElement;

	// Blurred Pass Controls
	const blurredStrength = document.getElementById('blurred-strength') as HTMLInputElement;
	const blurredQuality = document.getElementById('blurred-quality') as HTMLInputElement;
	const blurredNoise = document.getElementById('blurred-noise') as HTMLInputElement;
	const blurredGrainSize = document.getElementById('blurred-grain-size') as HTMLInputElement;
	const blurredGrainFPS = document.getElementById('blurred-grain-fps') as HTMLInputElement;
	
	// Helper function to update value display
	function updateValueDisplay(elementId: string, value: string | number) {
		const valueElement = document.getElementById(elementId + '-value');
		if (valueElement) {
			valueElement.textContent = value.toString();
		}
	}
	
	// Helper function to convert hex to decimal
	function hexToDecimal(hex: string): number {
		return parseInt(hex.replace('#', ''), 16);
	}
	
	// Helper function to convert decimal to hex
	function decimalToHex(decimal: number): string {
		return '#' + decimal.toString(16).padStart(6, '0').toUpperCase();
	}
	
	// Blob Pass Event Listeners
	if (blobBlurRadius) {
		console.log('✅ Setting up blob blur radius slider');
		blobBlurRadius.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			console.log('🎛️ Blob blur radius changed to:', value);
			updateValueDisplay('blob-blur-radius', value);
			globalEngine.updateBlobParams({ blurRadius: value });
		});
	} else {
		console.warn('❌ Blob blur radius slider not found');
	}
	
	if (blobBlurQuality) {
		blobBlurQuality.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			updateValueDisplay('blob-blur-quality', value);
			globalEngine.updateBlobParams({ blurQuality: value });
		});
	}
	
	if (blobMatteThreshold) {
		blobMatteThreshold.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('blob-matte-threshold', value.toFixed(2));
			globalEngine.updateBlobParams({ matteThreshold: value });
		});
	}
	
	if (blobMatteFeather) {
		blobMatteFeather.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('blob-matte-feather', value.toFixed(3));
			globalEngine.updateBlobParams({ matteFeather: value });
		});
	}
	
	// Shading Pass Event Listeners
	if (shadingBlurStrength) {
		shadingBlurStrength.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-blur-strength', value);
			globalEngine.updateShadingParams({ blurStrength: value });
		});
	}
	
	if (shadingBlurQuality) {
		shadingBlurQuality.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-blur-quality', value);
			globalEngine.updateShadingParams({ blurQuality: value });
		});
	}
	
	if (shadingBackgroundColor) {
		shadingBackgroundColor.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			const hexValue = decimalToHex(value);
			updateValueDisplay('shading-background-color', hexValue);
			globalEngine.updateShadingParams({ backgroundColor: value });
		});
	}
	
	// BlurMap Pass Event Listeners
	if (blurmapBlurRadius) {
		blurmapBlurRadius.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			updateValueDisplay('blurmap-blur-radius', value);
			globalEngine.updateBlurMapParams({ blurRadius: value });
		});
	}
	
	if (blurmapBlurQuality) {
		blurmapBlurQuality.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			updateValueDisplay('blurmap-blur-quality', value);
			globalEngine.updateBlurMapParams({ blurQuality: value });
		});
	}

	// Wobble Pass Event Listeners
	if (wobbleStrength) {
		wobbleStrength.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('wobble-strength', value.toFixed(1));
			globalEngine.updateWobbleParams({ strengthPx: value });
		});
	}
	if (wobbleScale) {
		wobbleScale.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('wobble-scale', value.toFixed(2));
			globalEngine.updateWobbleParams({ scale: value });
		});
	}
	if (wobbleFPS) {
		wobbleFPS.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			updateValueDisplay('wobble-fps', value);
			globalEngine.updateWobbleParams({ fps: value });
		});
	}

	// Blurred Pass Event Listeners
	if (blurredStrength) {
		blurredStrength.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			updateValueDisplay('blurred-strength', value);
			globalEngine.updateBlurredParams({ blurStrength: value });
		});
	}
	if (blurredQuality) {
		blurredQuality.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('blurred-quality', value.toFixed(1));
			globalEngine.updateBlurredParams({ blurQuality: value });
		});
	}
	if (blurredNoise) {
		blurredNoise.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('blurred-noise', value.toFixed(2));
			globalEngine.updateBlurredParams({ noiseGrain: value });
		});
	}
	if (blurredGrainSize) {
		blurredGrainSize.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('blurred-grain-size', value.toFixed(1));
			globalEngine.updateBlurredParams({ grainSize: value });
		});
	}
	if (blurredGrainFPS) {
		blurredGrainFPS.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			updateValueDisplay('blurred-grain-fps', value);
			globalEngine.updateBlurredParams({ grainFPS: value });
		});
	}
	
	// Add test button functionality
	const testButton = document.getElementById('test-button');
	if (testButton) {
		testButton.addEventListener('click', () => {
			globalEngine.updateBlobParams({ blurRadius: 100, blurQuality: 15 });
			globalEngine.updateShadingParams({ blurStrength: 200, blurQuality: 12 });
			globalEngine.updateBlurMapParams({ blurRadius: 150, blurQuality: 10 });
		});
	}
}


