// Slider controls for real-time parameter adjustment in development mode
// This module provides UI controls for adjusting render pipeline parameters

import { DEFAULT_SCENE_CONFIG } from '../pipeline/sceneConfig';

declare global {
	interface Window {
		pixiRiveScene?: {
			initPixiRiveScenes: () => void;
			getCurrentSceneConfig: () => any;
			getAvailableScenes?: () => string[];
		};
		pixiRiveEngine?: {
			setAnimationStage: (stage: number) => void;
			getAnimationStage: () => number;
		};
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
	
	// Setup section title click handlers for copying values
	setupSectionCopyHandlers();
	
	// Get engine reference from the global window object
	setTimeout(() => {
		// Try to get engine from window object
		if (window.pixiRiveEngine) {
			globalEngine = window.pixiRiveEngine;
			setupSliderControls();
			// Re-initialize slider values with current scene config after engine is available
			initializeSliderValues();
		} else {
			console.warn('❌ Engine not available for slider controls');
		}
	}, 1000);
	
	// Also try to initialize sliders periodically in case engine loads later
	const retryInterval = setInterval(() => {
		if (window.pixiRiveEngine && !globalEngine) {
			globalEngine = window.pixiRiveEngine;
			setupSliderControls();
			initializeSliderValues();
			clearInterval(retryInterval);
		}
	}, 500);
}

/**
 * Initialize slider values from current scene config
 */
function initializeSliderValues(): void {
	console.log('🎛️ Initializing slider values from current scene config');
	
	// Get current scene config
	const sceneConfig = getCurrentSceneConfig();
	
	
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
	
	updateSliderValue('shading-blur-strength', sceneConfig.shadingBlurRadius);
	updateSliderValue('shading-blur-quality', sceneConfig.shadingBlurQuality);
	
	// Ink-bleed parameters (with defaults if not in config)
	updateSliderValue('shading-fiber-scale', (sceneConfig as any).shadingDisplacementScale ?? 6.0);
	updateSliderValue('shading-displace-radius', (sceneConfig as any).shadingDisplacementRadius ?? sceneConfig.shadingBlurRadius ?? 60);
	updateSliderValue('shading-fbm-octaves', (sceneConfig as any).shadingDisplacementFbmOctaves ?? 5);
	
	// Initialize checkbox for blur before warp
	const shadingBlurBeforeWarp = document.getElementById('shading-blur-before-warp') as HTMLInputElement;
	if (shadingBlurBeforeWarp) {
		shadingBlurBeforeWarp.checked = (sceneConfig as any).shadingBlurBeforeWarp ?? true;
	}
	
	// Cloud gradient background parameters
	updateSliderValue('shading-cloud-scale', (sceneConfig as any).shadingCloudScale ?? 400);
	updateSliderValue('shading-cloud-contrast', (sceneConfig as any).shadingCloudContrast ?? 1.0);
	updateSliderValue('shading-cloud-warp-strength', (sceneConfig as any).shadingCloudWarpStrength ?? 0.05);
	updateSliderValue('shading-cloud-octaves', (sceneConfig as any).shadingCloudOctaves ?? 5);
	updateSliderValue('shading-cloud-speed', (sceneConfig as any).shadingCloudSpeed ?? 1.0);
	updateSliderValue('shading-cloud-offset-x', (sceneConfig as any).shadingCloudOffsetX ?? 0);
	updateSliderValue('shading-cloud-offset-y', (sceneConfig as any).shadingCloudOffsetY ?? 0);
	
	// Initialize checkbox for cloud background
	const shadingUseCloudBackground = document.getElementById('shading-use-cloud-background') as HTMLInputElement;
	if (shadingUseCloudBackground) {
		shadingUseCloudBackground.checked = (sceneConfig as any).shadingUseCloudBackground ?? false;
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
	// Try to get config from the engine if available (this will have current parameter values)
	if (globalEngine && globalEngine.getSceneConfig) {
		console.log('🎛️ Getting scene config from engine (includes current parameter values)');
		return globalEngine.getSceneConfig();
	}
	
	// Try to get config from the global scene object
	if (window.pixiRiveScene && window.pixiRiveScene.getCurrentSceneConfig) {
		console.log('🎛️ Getting scene config from global scene object');
		return window.pixiRiveScene.getCurrentSceneConfig();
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
	
	// Ink-bleed Controls
	const shadingFiberScale = document.getElementById('shading-fiber-scale') as HTMLInputElement;
	const shadingDisplaceRadius = document.getElementById('shading-displace-radius') as HTMLInputElement;
	const shadingFbmOctaves = document.getElementById('shading-fbm-octaves') as HTMLInputElement;
	const shadingBlurBeforeWarp = document.getElementById('shading-blur-before-warp') as HTMLInputElement;
	
	// Cloud gradient background Controls
	const shadingUseCloudBackground = document.getElementById('shading-use-cloud-background') as HTMLInputElement;
	const shadingCloudScale = document.getElementById('shading-cloud-scale') as HTMLInputElement;
	const shadingCloudContrast = document.getElementById('shading-cloud-contrast') as HTMLInputElement;
	const shadingCloudWarpStrength = document.getElementById('shading-cloud-warp-strength') as HTMLInputElement;
	const shadingCloudOctaves = document.getElementById('shading-cloud-octaves') as HTMLInputElement;
	const shadingCloudSpeed = document.getElementById('shading-cloud-speed') as HTMLInputElement;
	const shadingCloudOffsetX = document.getElementById('shading-cloud-offset-x') as HTMLInputElement;
	const shadingCloudOffsetY = document.getElementById('shading-cloud-offset-y') as HTMLInputElement;
	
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
			globalEngine.updateShadingParams({ blurRadius: value });
		});
	}
	
	if (shadingBlurQuality) {
		shadingBlurQuality.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-blur-quality', value);
			globalEngine.updateShadingParams({ blurQuality: value });
		});
	}

	
	
	if (shadingFiberScale) {
		shadingFiberScale.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-fiber-scale', value.toFixed(1));
			globalEngine.updateShadingParams({ displacementScale: value });
		});
	}
	

	if (shadingDisplaceRadius) {
		shadingDisplaceRadius.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-displace-radius', value);
			globalEngine.updateShadingParams({ displacementRadius: value });
		});
	}

	if (shadingFbmOctaves) {
		shadingFbmOctaves.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-fbm-octaves', value);
			globalEngine.updateShadingParams({ displacementFbmOctaves: value });
		});
	}

	if (shadingBlurBeforeWarp) {
		shadingBlurBeforeWarp.addEventListener('change', (e) => {
			const checked = (e.target as HTMLInputElement).checked;
			globalEngine.updateShadingParams({ blurBeforeWarp: checked });
		});
	}
	
	// Cloud gradient background Event Listeners
	if (shadingUseCloudBackground) {
		shadingUseCloudBackground.addEventListener('change', (e) => {
			const checked = (e.target as HTMLInputElement).checked;
			globalEngine.updateShadingParams({ useCloudBackground: checked });
		});
	}
	
	if (shadingCloudScale) {
		shadingCloudScale.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-cloud-scale', value);
			globalEngine.updateShadingParams({ cloudScale: value });
		});
	}
	
	if (shadingCloudContrast) {
		shadingCloudContrast.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-cloud-contrast', value.toFixed(1));
			globalEngine.updateShadingParams({ cloudContrast: value });
		});
	}
	
	if (shadingCloudWarpStrength) {
		shadingCloudWarpStrength.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-cloud-warp-strength', value.toFixed(2));
			globalEngine.updateShadingParams({ cloudWarpStrength: value });
		});
	}
	
	if (shadingCloudOctaves) {
		shadingCloudOctaves.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-cloud-octaves', value);
			globalEngine.updateShadingParams({ cloudOctaves: value });
		});
	}
	
	if (shadingCloudSpeed) {
		shadingCloudSpeed.addEventListener('input', (e) => {
			const value = parseFloat((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-cloud-speed', value.toFixed(1));
			globalEngine.updateShadingParams({ cloudSpeed: value });
		});
	}
	
	if (shadingCloudOffsetX) {
		shadingCloudOffsetX.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-cloud-offset-x', value);
			globalEngine.updateShadingParams({ cloudOffsetX: value });
		});
	}
	
	if (shadingCloudOffsetY) {
		shadingCloudOffsetY.addEventListener('input', (e) => {
			const value = parseInt((e.target as HTMLInputElement).value);
			updateValueDisplay('shading-cloud-offset-y', value);
			globalEngine.updateShadingParams({ cloudOffsetY: value });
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

/**
 * Setup click handlers for section titles to copy values
 */
function setupSectionCopyHandlers(): void {
	console.log('🎛️ Setting up section copy handlers');
	
	// Define section mappings - each section maps to its slider IDs and config property names
	const sectionMappings: Record<string, { sliders?: { id: string; configKey: string }[]; checkboxes?: { id: string; configKey: string }[] }> = {
		'Blob Pass': {
			sliders: [
				{ id: 'blob-blur-radius', configKey: 'blobBlurRadius' },
				{ id: 'blob-blur-quality', configKey: 'blobBlurQuality' },
				{ id: 'blob-matte-threshold', configKey: 'blobMatteThreshold' },
				{ id: 'blob-matte-feather', configKey: 'blobMatteFeather' }
			]
		},
		'Shading Pass (Ink Bleed)': {
			sliders: [
				{ id: 'shading-blur-strength', configKey: 'shadingBlurRadius' },
				{ id: 'shading-blur-quality', configKey: 'shadingBlurQuality' },
				{ id: 'shading-fiber-scale', configKey: 'shadingDisplacementScale' },
				{ id: 'shading-fbm-octaves', configKey: 'shadingDisplacementFbmOctaves' },
				{ id: 'shading-displace-radius', configKey: 'shadingDisplacementRadius' }
			],
			checkboxes: [
				{ id: 'shading-blur-before-warp', configKey: 'shadingBlurBeforeWarp' }
			]
		},
		'Cloud Gradient Background': {
			sliders: [
				{ id: 'shading-cloud-scale', configKey: 'shadingCloudScale' },
				{ id: 'shading-cloud-contrast', configKey: 'shadingCloudContrast' },
				{ id: 'shading-cloud-warp-strength', configKey: 'shadingCloudWarpStrength' },
				{ id: 'shading-cloud-octaves', configKey: 'shadingCloudOctaves' },
				{ id: 'shading-cloud-speed', configKey: 'shadingCloudSpeed' },
				{ id: 'shading-cloud-offset-x', configKey: 'shadingCloudOffsetX' },
				{ id: 'shading-cloud-offset-y', configKey: 'shadingCloudOffsetY' }
			],
			checkboxes: [
				{ id: 'shading-use-cloud-background', configKey: 'shadingUseCloudBackground' }
			]
		},
		'BlurMap Pass': {
			sliders: [
				{ id: 'blurmap-blur-radius', configKey: 'blurMapBlurRadius' },
				{ id: 'blurmap-blur-quality', configKey: 'blurMapBlurQuality' }
			]
		},
		'Wobble Pass': {
			sliders: [
				{ id: 'wobble-strength', configKey: 'wobbleStrengthPx' },
				{ id: 'wobble-scale', configKey: 'wobbleScale' },
				{ id: 'wobble-fps', configKey: 'wobbleFPS' }
			]
		},
		'Blurred Pass': {
			sliders: [
				{ id: 'blurred-strength', configKey: 'blurredStrength' },
				{ id: 'blurred-quality', configKey: 'blurredQuality' },
				{ id: 'blurred-noise', configKey: 'blurredNoiseGrain' },
				{ id: 'blurred-grain-size', configKey: 'blurredGrainSize' },
				{ id: 'blurred-grain-fps', configKey: 'blurredGrainFPS' }
			]
		},
		'Composite Pass': {
			sliders: [
				{ id: 'composite-tile-size', configKey: 'compositeTileSizePx' },
				{ id: 'composite-overlay-strength', configKey: 'compositeOverlayStrength' },
				{ id: 'composite-base-mid-lift', configKey: 'compositeBaseMidLift' },
				{ id: 'composite-fps', configKey: 'compositeFps' }
			],
			checkboxes: [
				{ id: 'composite-debug-overlay-only', configKey: 'compositeDebugOverlayOnly' }
			]
		}
	};
	
	// Add click handlers to all section titles
	Object.keys(sectionMappings).forEach(sectionTitle => {
		const sectionElement = Array.from(document.querySelectorAll('h3')).find(h3 => h3.textContent === sectionTitle);
		if (sectionElement) {
			sectionElement.style.cursor = 'pointer';
			sectionElement.title = 'Click to copy section values to clipboard';
			
			sectionElement.addEventListener('click', () => {
				const sectionConfig = sectionMappings[sectionTitle];
				const configString = generateSectionConfigString(sectionConfig, sectionTitle);
				copyToClipboard(configString, sectionTitle);
			});
		}
	});
}

/**
 * Generate config string for a section
 */
function generateSectionConfigString(sectionConfig: { sliders?: { id: string; configKey: string }[]; checkboxes?: { id: string; configKey: string }[] }, sectionTitle: string): string {
	const configLines: string[] = [];
	
	// Add sliders
	if (sectionConfig.sliders) {
		sectionConfig.sliders.forEach((slider) => {
			const element = document.getElementById(slider.id) as HTMLInputElement;
			if (element) {
				const value = element.value;
				// Format the value appropriately
				let formattedValue = value;
				if (element.type === 'range') {
					// Check if it's a float value
					const floatValue = parseFloat(value);
					if (!isNaN(floatValue) && floatValue % 1 !== 0) {
						formattedValue = floatValue.toString();
					} else {
						formattedValue = parseInt(value).toString();
					}
				}
				configLines.push(`    ${slider.configKey}: ${formattedValue},`);
			}
		});
	}
	
	// Add checkboxes
	if (sectionConfig.checkboxes) {
		sectionConfig.checkboxes.forEach((checkbox) => {
			const element = document.getElementById(checkbox.id) as HTMLInputElement;
			if (element) {
				configLines.push(`    ${checkbox.configKey}: ${element.checked},`);
			}
		});
	}
	
	// Format as a comment block
	const commentHeader = `// ${sectionTitle} Configuration`;
	const configBlock = configLines.join('\n');
	
	return `${commentHeader}\n${configBlock}`;
}

/**
 * Copy text to clipboard with visual feedback
 */
async function copyToClipboard(text: string, sectionTitle: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(text);
		
		// Show visual feedback
		showCopyFeedback(sectionTitle);
		
		console.log(`📋 Copied ${sectionTitle} values to clipboard:`, text);
	} catch (err) {
		console.error('Failed to copy to clipboard:', err);
		
		// Fallback: show in alert
		alert(`Copy this ${sectionTitle} configuration:\n\n${text}`);
	}
}

/**
 * Show visual feedback when values are copied
 */
function showCopyFeedback(sectionTitle: string): void {
	// Create temporary feedback element
	const feedback = document.createElement('div');
	feedback.textContent = `✅ Copied ${sectionTitle} values!`;
	feedback.style.cssText = `
		position: fixed;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		background: rgba(76, 175, 80, 0.9);
		color: white;
		padding: 12px 24px;
		border-radius: 6px;
		font-family: 'Courier New', monospace;
		font-size: 12px;
		z-index: 10000;
		pointer-events: none;
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
	`;
	
	document.body.appendChild(feedback);
	
	// Remove after 2 seconds
	setTimeout(() => {
		if (feedback.parentNode) {
			feedback.parentNode.removeChild(feedback);
		}
	}, 2000);
}
