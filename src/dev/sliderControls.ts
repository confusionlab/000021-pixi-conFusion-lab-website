// Slider controls for real-time parameter adjustment in development mode
// This module provides UI controls for adjusting render pipeline parameters

import { DEFAULT_SCENE_CONFIG } from '../pipeline/sceneConfig';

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
	
	// Initialize slider values immediately, even before engine is available
	initializeSliderValues();
}

/**
 * Setup control panel functionality
 */
function setupBlurControlPanel(): void {
	const panel = document.getElementById('control-panel');
	const toggleButton = document.getElementById('panel-toggle');
	
	if (!panel || !toggleButton) {
		console.warn('❌ Control panel elements not found');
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
			// Re-initialize slider values with current scene config after engine is available
			initializeSliderValues();
		} else {
			console.warn('❌ Engine not available for slider controls');
		}
	}, 1000);
}

/**
 * Initialize slider values from current scene config
 */
function initializeSliderValues(): void {
	console.log('🎛️ Initializing slider values from current scene config');
	
	// Get current scene config
	const sceneConfig = getCurrentSceneConfig();
	
	// Helper function to convert decimal to hex
	function decimalToHex(decimal: number): string {
		return '#' + decimal.toString(16).padStart(6, '0').toUpperCase();
	}
	
	// Helper function to update slider and display
	function updateSliderValue(elementId: string, value: number | string) {
		const slider = document.getElementById(elementId) as HTMLInputElement;
		const valueDisplay = document.getElementById(elementId + '-value');
		
		if (slider) {
			slider.value = value.toString();
		}
		if (valueDisplay) {
			valueDisplay.textContent = value.toString();
		}
	}
	
	// Initialize all sliders with current scene config values
	updateSliderValue('blob-blur-radius', sceneConfig.blobBlurRadius);
	updateSliderValue('blob-blur-quality', sceneConfig.blobBlurQuality);
	updateSliderValue('blob-matte-threshold', sceneConfig.blobMatteThreshold);
	updateSliderValue('blob-matte-feather', sceneConfig.blobMatteFeather);
	
	updateSliderValue('shading-blur-strength', sceneConfig.shadingBlurStrength);
	updateSliderValue('shading-blur-quality', sceneConfig.shadingBlurQuality);
	updateSliderValue('shading-background-color', sceneConfig.shadingBackgroundColor);
	updateSliderValue('shading-background-color-value', decimalToHex(sceneConfig.shadingBackgroundColor));
	
	// Ink-bleed parameters (with defaults if not in config)
	updateSliderValue('shading-color-bleed', (sceneConfig as any).shadingColorBleed ?? 1.0);
	updateSliderValue('shading-alpha-bleed', (sceneConfig as any).shadingAlphaBleed ?? 1.0);
	updateSliderValue('shading-soak', (sceneConfig as any).shadingSoak ?? 1.0);
	updateSliderValue('shading-fiber-amount', (sceneConfig as any).shadingFiberAmount ?? 0.6);
	updateSliderValue('shading-fiber-scale', (sceneConfig as any).shadingFiberScale ?? 6.0);
	updateSliderValue('shading-displace-radius', (sceneConfig as any).shadingDisplaceRadius ?? sceneConfig.shadingBlurStrength ?? 60);
	
	// Handle ink-bleed checkbox
	const preserveAlphaCheckbox = document.getElementById('shading-preserve-alpha') as HTMLInputElement;
	if (preserveAlphaCheckbox) {
		preserveAlphaCheckbox.checked = (sceneConfig as any).shadingPreserveAlpha ?? false;
	}
	
	updateSliderValue('blurmap-blur-radius', sceneConfig.blurMapBlurRadius);
	updateSliderValue('blurmap-blur-quality', sceneConfig.blurMapBlurQuality);
	
	updateSliderValue('wobble-strength', sceneConfig.wobbleStrengthPx);
	updateSliderValue('wobble-scale', sceneConfig.wobbleScale);
	updateSliderValue('wobble-fps', sceneConfig.wobbleFPS);
	
	updateSliderValue('blurred-strength', sceneConfig.blurredStrength);
	updateSliderValue('blurred-quality', sceneConfig.blurredQuality);
	updateSliderValue('blurred-noise', sceneConfig.blurredNoiseGrain);
	updateSliderValue('blurred-grain-size', sceneConfig.blurredGrainSize);
	updateSliderValue('blurred-grain-fps', sceneConfig.blurredGrainFPS);
	
	updateSliderValue('composite-tile-size', sceneConfig.compositeTileSizePx);
	updateSliderValue('composite-overlay-strength', sceneConfig.compositeOverlayStrength);
	updateSliderValue('composite-base-mid-lift', sceneConfig.compositeBaseMidLift);
	updateSliderValue('composite-background-color', sceneConfig.compositeBackgroundColor);
	updateSliderValue('composite-background-color-value', decimalToHex(sceneConfig.compositeBackgroundColor));
	updateSliderValue('composite-fps', sceneConfig.compositeFps);
	
	// Handle checkbox
	const debugOverlayCheckbox = document.getElementById('composite-debug-overlay-only') as HTMLInputElement;
	if (debugOverlayCheckbox) {
		debugOverlayCheckbox.checked = sceneConfig.compositeDebugOverlayOnly;
	}
	
	console.log('✅ Slider values initialized from current scene config');
}

/**
 * Get current scene configuration from engine or fallback to default
 */
function getCurrentSceneConfig() {
	// Try to get config from the engine if available
	if (globalEngine && globalEngine.getSceneConfig) {
		return globalEngine.getSceneConfig();
	}
	
	// Try to get config from the global scene object
	if ((window as any).pixiRiveScene && (window as any).pixiRiveScene.getCurrentSceneConfig) {
		return (window as any).pixiRiveScene.getCurrentSceneConfig();
	}
	
	// Fallback to default config
	console.log('🎛️ Using default scene config (engine config not available)');
	return DEFAULT_SCENE_CONFIG;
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
	
	// Initialize slider values from scene config first
	initializeSliderValues();
	
	// Blob Pass Controls
	const blobBlurRadius = document.getElementById('blob-blur-radius') as HTMLInputElement;
	const blobBlurQuality = document.getElementById('blob-blur-quality') as HTMLInputElement;
	const blobMatteThreshold = document.getElementById('blob-matte-threshold') as HTMLInputElement;
	const blobMatteFeather = document.getElementById('blob-matte-feather') as HTMLInputElement;
	
	// Shading Pass Controls
	const shadingBlurStrength = document.getElementById('shading-blur-strength') as HTMLInputElement;
	const shadingBlurQuality = document.getElementById('shading-blur-quality') as HTMLInputElement;
	const shadingBackgroundColor = document.getElementById('shading-background-color') as HTMLInputElement;
	
	// Ink-bleed Controls
	const shadingColorBleed = document.getElementById('shading-color-bleed') as HTMLInputElement;
	const shadingAlphaBleed = document.getElementById('shading-alpha-bleed') as HTMLInputElement;
	const shadingSoak = document.getElementById('shading-soak') as HTMLInputElement;
	const shadingFiberAmount = document.getElementById('shading-fiber-amount') as HTMLInputElement;
	const shadingFiberScale = document.getElementById('shading-fiber-scale') as HTMLInputElement;
	const shadingPreserveAlpha = document.getElementById('shading-preserve-alpha') as HTMLInputElement;
	const shadingDisplaceRadius = document.getElementById('shading-displace-radius') as HTMLInputElement;
	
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

	// Composite Pass Controls
	const compositeTileSize = document.getElementById('composite-tile-size') as HTMLInputElement;
	const compositeOverlayStrength = document.getElementById('composite-overlay-strength') as HTMLInputElement;
	const compositeBaseMidLift = document.getElementById('composite-base-mid-lift') as HTMLInputElement;
	const compositeBackgroundColor = document.getElementById('composite-background-color') as HTMLInputElement;
	const compositeDebugOverlayOnly = document.getElementById('composite-debug-overlay-only') as HTMLInputElement;
	const compositeFPS = document.getElementById('composite-fps') as HTMLInputElement;
	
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
	
	// Ink-bleed Event Listeners
	if (shadingColorBleed) {
		shadingColorBleed.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-color-bleed', value.toFixed(2));
			globalEngine.updateShadingParams({ colorBleed: value });
		});
	}
	
	if (shadingAlphaBleed) {
		shadingAlphaBleed.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-alpha-bleed', value.toFixed(2));
			globalEngine.updateShadingParams({ alphaBleed: value });
		});
	}
	
	if (shadingSoak) {
		shadingSoak.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-soak', value.toFixed(2));
			globalEngine.updateShadingParams({ soak: value });
		});
	}
	
	if (shadingFiberAmount) {
		shadingFiberAmount.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-fiber-amount', value.toFixed(2));
			globalEngine.updateShadingParams({ fiberAmount: value });
		});
	}
	
	if (shadingFiberScale) {
		shadingFiberScale.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-fiber-scale', value.toFixed(1));
			globalEngine.updateShadingParams({ fiberScale: value });
		});
	}
	
	if (shadingPreserveAlpha) {
		shadingPreserveAlpha.addEventListener('change', (e) => {
			const checked = (e.target as HTMLInputElement).checked;
			globalEngine.updateShadingParams({ preserveAlpha: checked });
		});
	}

	if (shadingDisplaceRadius) {
		shadingDisplaceRadius.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-displace-radius', value);
			globalEngine.updateShadingParams({ displaceRadius: value });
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

	// Composite Pass Event Listeners
	if (compositeTileSize) {
		compositeTileSize.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			updateValueDisplay('composite-tile-size', value);
			globalEngine.updateCompositeParams({ tileSizePx: value });
		});
	}
	if (compositeOverlayStrength) {
		compositeOverlayStrength.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('composite-overlay-strength', value.toFixed(2));
			globalEngine.updateCompositeParams({ overlayStrength: value });
		});
	}
	if (compositeBaseMidLift) {
		compositeBaseMidLift.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('composite-base-mid-lift', value.toFixed(2));
			globalEngine.updateCompositeParams({ baseMidLift: value });
		});
	}
	if (compositeBackgroundColor) {
		compositeBackgroundColor.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			const hexValue = decimalToHex(value);
			updateValueDisplay('composite-background-color', hexValue);
			globalEngine.updateCompositeParams({ backgroundColor: value });
		});
	}
	if (compositeDebugOverlayOnly) {
		compositeDebugOverlayOnly.addEventListener('change', (e) => {
			const checked = (e.target as HTMLInputElement).checked;
			globalEngine.updateCompositeParams({ debugOverlayOnly: checked });
		});
	}
	if (compositeFPS) {
		compositeFPS.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			updateValueDisplay('composite-fps', value);
			globalEngine.updateCompositeParams({ FPS: value });
		});
	}
	
	
	console.log('✅ All slider controls initialized successfully');
}
