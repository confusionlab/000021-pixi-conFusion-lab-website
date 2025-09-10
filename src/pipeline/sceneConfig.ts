// Generalized scene configuration that can be used by any scene
import type * as PIXI from 'pixi.js';
import type { InputManagerContext } from './inputManager';

export interface SceneConfig {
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

	// BlurMap post processing params
	blurMapBlurRadius: number;
	blurMapBlurQuality: number;

	// Optional: scene-provided Pixi container factory for unified tagging per scene
	createScenePixiContainer?: (app: PIXI.Application, inputManager: InputManagerContext) => PIXI.Container;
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
    scaleBlob: 0.5,
    scaleBlurred: 0.4,
    scaleBlurMapPixi: 1,

    // Layer control
    useRive: true,
    usePixi: true,
    riveOnTop: true,

    // PIXI Application settings
    backgroundColor: 0x00ff44,
    powerPreference: 'high-performance',

    // Blob pass params (match rtBlob defaults)
    blobBlurRadius: 50,
    blobBlurQuality: 12,
    blobMatteThreshold: 0.5,
    blobMatteFeather: 0.03,

    // Wobble pass params (match rtWobble defaults)
    wobbleStrengthPx: 3,
    wobbleScale: 0.035,
    wobbleFPS: 3,

    // Antialiasing pass params (match rtAntialiasing defaults)
    antialiasingStrength: 2.0,
    antialiasingQuality: 1.5,
    antialiasingSharpenStrength: 0.3,

    // Blurred pass params (match rtBlurred defaults)
    blurredStrength: 70.0,
    blurredQuality: 1.0,
    blurredNoiseGrain: 0.4,
    blurredGrainSize: 1.0,
    blurredGrainFPS: 0.0,

    // Composite pass params (match rtComposite defaults)
    compositeTileSizePx: 320.0,
    compositeOverlayStrength: 1.0,
    compositeBaseMidLift: 0.35,
    compositeBackgroundColor: 0xffffff,
    compositeDebugOverlayOnly: false,
    compositeFps: 120,

    // Shading post params (match rtShading defaults)
    shadingBlurStrength: 50,
    shadingBackgroundColor: 0xBBC7CF,
    shadingBlurQuality: 8,

    // BlurMap post processing params (match rtBlurMap defaults)
    blurMapBlurRadius: 0,
    blurMapBlurQuality: 2,
};
