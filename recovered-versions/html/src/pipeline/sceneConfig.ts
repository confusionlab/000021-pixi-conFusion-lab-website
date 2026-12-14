// Generalized scene configuration that can be used by any scene
import * as PIXI from 'pixi.js';
import type { InputManagerContext } from './inputManager';
import type { Engine } from './engine';

export interface SceneConfig {
	// Rive and overlay URLs
	riveFileUrl: string;
	overlayImageUrl: string;

	// Rendering scales for different passes
	scaleRiveMain: number;
	scaleRiveShading: number;
	scaleRiveBlurMap: number;
	scaleRiveOverlay: number;
	scaleBlob: number;
	scaleBlurred: number;
	scaleBlurMapPixi: number;

	// Layer control flags
	enableRive: boolean; // Whether to mount Rive at all (if false, Rive is not created)
	useRive: boolean; // Whether to show Rive content (only applies if enableRive is true)
	usePixi: boolean;
	riveOnTop: boolean;

	// Animation stage control (affects both Rive and Pixi)
	animationStage: number;

	// PIXI Application settings
	backgroundColor: number;
	powerPreference: 'high-performance' | 'low-power' | 'default';

	// Blob pass params
	blobBlurRadius: number;
	blobBlurQuality: number;
	blobMatteThreshold: number;
	blobMatteFeather: number;
	blobDownscale: number;

	// Wobble pass params
	wobbleStrengthPx: number;
	wobbleScale: number;
	wobbleFPS: number;

	// Antialiasing pass params
	antialiasingStrength: number;
	antialiasingQuality: number;
	antialiasingSharpenStrength: number;

	// Blurred pass params
	blurredStrength: number;
	blurredQuality: number;
	blurredNoiseGrain: number;
	blurredGrainSize: number;
	blurredGrainFPS: number;
	blurredDownscale: number;

	// Composite pass params
	compositeTileSizePx: number;
	compositeOverlayStrength: number; // 0..1
	compositeBaseMidLift: number;     // 0..1
	compositeBackgroundColor: number;
	compositeDebugOverlayOnly: boolean;
	compositeFps: number;

	// Shading post params
	shadingBlurRadius: number;
	shadingBackgroundColor: number;
	shadingBlurQuality: number;
	// Ink-bleed parameters
	shadingDisplacementScale: number;
	shadingDisplacementRadius: number;
	shadingDisplacementFbmOctaves: number;
	shadingBlurBeforeWarp: boolean;
	// Cloud gradient background parameters
	shadingUseCloudBackground: boolean;
	shadingCloudColors: number[];
	shadingCloudScale: number;
	shadingCloudContrast: number;
	shadingCloudWarpStrength: number;
	shadingCloudOctaves: number;
	shadingCloudSpeed: number;
	shadingCloudOffsetX: number;
	shadingCloudOffsetY: number;

	// BlurMap post processing params
	blurMapBlurRadius: number;
	blurMapBlurQuality: number;

	// Optional: scene-provided Pixi container factory for unified tagging per scene
	createScenePixiContainer?: (app: PIXI.Application, inputManager: InputManagerContext, engine: Engine) => PIXI.Container;
}

// Central default configuration for all scenes and passes
export const DEFAULT_SCENE_CONFIG: SceneConfig = {
	// Rive and overlay URLs
	riveFileUrl: 'https://confusion-lab-graphics.vercel.app/rive/confusion_lab_landing_page.riv',
	overlayImageUrl: 'https://confusion-lab-graphics.vercel.app/Seamless_01_CompBW.webp',

	// Rendering scales
	scaleRiveMain: 0.5,
	scaleRiveShading: 0.25,
	scaleRiveBlurMap: 0.25,
	scaleRiveOverlay: 0.5,
	scaleBlob: 1,
	scaleBlurred: 1,
	scaleBlurMapPixi: 0.25,

	// Layer control
	enableRive: true, // Set to false to disable Rive entirely (no mounting, no combining)
	useRive: true,
	usePixi: true,
	riveOnTop: false,

	// Animation stage control
	animationStage: 1,

	// PIXI Application settings
	backgroundColor: 0x00ff44,
	powerPreference: 'high-performance',

	// Blob pass params (match HOME_SCENE_CONFIG from landingPageScene.ts)
	blobBlurRadius: 20,
	blobBlurQuality: 12,
	blobMatteThreshold: 0.25,
	blobMatteFeather: 0.01,
	blobDownscale: 0.5,

	// Wobble pass params (match HOME_SCENE_CONFIG from landingPageScene.ts)
	wobbleStrengthPx: 2.5,
	wobbleScale: 0.03,
	wobbleFPS: 3,

	// Antialiasing pass params (match HOME_SCENE_CONFIG from landingPageScene.ts)
	antialiasingStrength: 0,
	antialiasingQuality: 0,
	antialiasingSharpenStrength: 0,

	// Blurred pass params (match HOME_SCENE_CONFIG from landingPageScene.ts)
	blurredStrength: 45.0,
	blurredQuality: 3,
	blurredNoiseGrain: 0.4,
	blurredGrainSize: 1,
	blurredGrainFPS: 3,
	blurredDownscale: 0.4,

	// Composite pass params (match HOME_SCENE_CONFIG from landingPageScene.ts)
	compositeTileSizePx: 320.0,
	compositeOverlayStrength: 1,
	compositeBaseMidLift: 0.35,
	compositeBackgroundColor: 0xffffff,
	compositeDebugOverlayOnly: false,
	compositeFps: 3.0,

	// Shading post params (match HOME_SCENE_CONFIG from landingPageScene.ts)
	shadingBlurRadius: 45,
	shadingBackgroundColor: new PIXI.Color('rgb(74,94,85)').toNumber(),
	shadingBlurQuality: 5,
	// Ink-bleed parameters
	shadingDisplacementScale: 20,
	shadingDisplacementRadius: 20,
	shadingDisplacementFbmOctaves: 5,
	shadingBlurBeforeWarp: true,
	// Cloud gradient background parameters
	shadingUseCloudBackground: true,
	shadingCloudColors: [
		new PIXI.Color('rgb(74,94,85)').toNumber(),
		new PIXI.Color('rgb(43,62,48)').toNumber(),
		new PIXI.Color('rgb(161,168,170)').toNumber(),
		new PIXI.Color('rgb(212,221,223)').toNumber()
	],
	shadingCloudScale: 400,
	shadingCloudContrast: 1.0,
	shadingCloudWarpStrength: 0.05,
	shadingCloudOctaves: 2,
	shadingCloudSpeed: 0.8,
	shadingCloudOffsetX: 0,
	shadingCloudOffsetY: 0,

	// BlurMap post processing params (match HOME_SCENE_CONFIG from landingPageScene.ts)
	blurMapBlurRadius: 90,
	blurMapBlurQuality: 8,
};
