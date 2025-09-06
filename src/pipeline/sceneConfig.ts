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
