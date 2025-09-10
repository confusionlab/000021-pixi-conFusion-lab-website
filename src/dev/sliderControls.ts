// Slider controls for real-time parameter adjustment in development mode
// This module provides UI controls for adjusting render pipeline parameters

declare global {
	interface Window {
		pixiRiveEngine?: any;
	}
}

declare const __DEV__: boolean;

// Global reference to the engine for slider controls
let globalEngine: any = null;

/**
 * Initialize slider controls for development mode only
 */
export function initSliderControls(): void {
	if (typeof __DEV__ === 'undefined' || !__DEV__) {
		console.log('Slider controls disabled in production mode');
		return;
	}

	console.log('🎛️ Initializing slider controls for development mode');
	setupBlurControlPanel();
}

/**
 * Setup blur control panel functionality
 */
function setupBlurControlPanel(): void {
	const panel = document.getElementById('blur-control-panel');
	const toggleButton = document.getElementById('panel-toggle');
	
	if (!panel || !toggleButton) {
		console.warn('❌ Blur control panel elements not found');
		return;
	}
	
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
	setTimeout(() => {
		// Try to get engine from window object
		if ((window as any).pixiRiveEngine) {
			globalEngine = (window as any).pixiRiveEngine;
			setupSliderControls();
		} else {
			console.warn('❌ Engine not available for slider controls');
		}
	}, 1000);
}

/**
 * Setup individual slider controls
 */
function setupSliderControls(): void {
	if (!globalEngine) {
		console.warn('Engine not available for slider controls');
		return;
	}
	
	console.log('🎛️ Setting up slider controls with engine:', globalEngine);
	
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
		blobBlurRadius.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('blob-blur-radius', value);
			globalEngine.updateBlobParams({ blurRadius: value });
		});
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
			globalEngine.updateWobbleParams({ strengthPx: 20, scale: 0.1, fps: 15 });
			globalEngine.updateBlurredParams({ blurStrength: 150, blurQuality: 2.0, noiseGrain: 0.8, grainSize: 2.0, grainFPS: 30 });
		});
	}
	
	console.log('✅ All slider controls initialized successfully');
}
