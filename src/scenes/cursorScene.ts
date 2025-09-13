import { mountPixiRive } from '../pipeline/engine';
import type { Engine } from '../pipeline/engine';
import type { SceneConfig } from '../pipeline/sceneConfig';
import { DEFAULT_SCENE_CONFIG } from '../pipeline/sceneConfig';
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
			getCurrentSceneConfig: () => any;
			getAvailableScenes?: () => string[];
		};
		pixiRiveEngine?: {
			updateShadingParams: (params: { blurStrength: number; displacementRadius: number }) => void;
			setAnimationStage: (stage: number) => void;
			getAnimationStage: () => number;
		};
	}
}

declare const __DEV__: boolean;

function createCursorScene(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): PIXI.Container {
    console.log('🎬 Creating cursor scene with renderer size:', app.renderer.width, 'x', app.renderer.height);
    const container = createTaggedContainer('scene');
    
    // Circle radius variables
    const cursorCircleRadius = 7;
    const physicsCircleRadius = 12;
    
    // Line thickness variable
    const lineThickness = 5;
    
    // Shading circle variables
    const shadingCircleColor = 0x14171c; // Yellow
    const shadingCircleSize = 1.5; // Size multiplier relative to cursor circle
    
    // Physics variables
    const springForce = 0.02; // How strong the pull towards cursor is
    const damping = 0.9; // Damping factor (0-1, closer to 1 = less damping)
    const maxVelocity = 100; // Maximum velocity to prevent extreme speeds
    
    // Create cursor-following circle (instant)
    const cursorCircle = createTaggedGraphics('main');
    cursorCircle.beginFill(0xff0000); // Red color
    cursorCircle.drawCircle(0, 0, cursorCircleRadius);
    cursorCircle.endFill();
    container.addChild(cursorCircle);
    
    // Create shading circle (must be at container level for proper layer rendering)
    const shadingCircle = createTaggedGraphics('shading');
    shadingCircle.beginFill(shadingCircleColor);
    shadingCircle.drawCircle(0, 0, cursorCircleRadius * shadingCircleSize);
    shadingCircle.endFill();
    container.addChild(shadingCircle);
    
    // Create physics circle (with momentum/inertia)
    const physicsCircle = createTaggedGraphics('main');
    physicsCircle.beginFill(0x0000ff); // Blue color
    physicsCircle.drawCircle(0, 0, physicsCircleRadius);
    physicsCircle.endFill();
    container.addChild(physicsCircle);
    
    // Physics state
    let physicsVelocity = { x: 0, y: 0 };
    let physicsPosition = { x: app.renderer.width / 2, y: app.renderer.height / 2 };
    
    // Create line graphics to connect the circles
    const connectionLine = createTaggedGraphics('main');
    connectionLine.lineStyle(lineThickness, 0x00ff00, 1); // Green line with configurable thickness
    container.addChild(connectionLine);
    
    // Update function for cursor circle (instant following)
    const updateCursorPosition = () => {
        const mousePos = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
        cursorCircle.x = mousePos.x;
        cursorCircle.y = mousePos.y;
        // Also update shading circle position
        shadingCircle.x = mousePos.x;
        shadingCircle.y = mousePos.y;
    };
    
    // Update function for physics circle and connection line
    const updatePhysics = () => {
        const mousePos = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
        
        // Calculate distance and direction to cursor
        const dx = mousePos.x - physicsPosition.x;
        const dy = mousePos.y - physicsPosition.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        // Calculate spring force (stronger when further away)
        const forceMultiplier = Math.min(distance * springForce, maxVelocity);
        const forceX = (dx / distance) * forceMultiplier;
        const forceY = (dy / distance) * forceMultiplier;
        
        // Apply force to velocity
        physicsVelocity.x += forceX;
        physicsVelocity.y += forceY;
        
        // Apply damping
        physicsVelocity.x *= damping;
        physicsVelocity.y *= damping;
        
        // Update position
        physicsPosition.x += physicsVelocity.x;
        physicsPosition.y += physicsVelocity.y;
        
        // Update physics circle position
        physicsCircle.x = physicsPosition.x;
        physicsCircle.y = physicsPosition.y;
        
        // Update connection line
        connectionLine.clear();
        connectionLine.lineStyle(lineThickness, 0x00ff00, 1);
        connectionLine.moveTo(cursorCircle.x, cursorCircle.y);
        connectionLine.lineTo(physicsCircle.x, physicsCircle.y);
    };
    
    // Animation loop
    const animate = () => {
        updateCursorPosition();
        updatePhysics();
        requestAnimationFrame(animate);
    };
    
    // Start animation
    animate();
    
    // Store update functions on container for external access
    (container as any).updateCursorPosition = updateCursorPosition;
    (container as any).updatePhysics = updatePhysics;
    
    // Animation stage handler
    (container as any).updateAnimationStage = (stage: number) => {
        console.log('🎬 Animation stage changed to:', stage);
        // Add your custom animation stage logic here
    };
    
    console.log('🎬 Cursor scene container created with', container.children.length, 'children');
    return container;
}

// Configuration for cursorScene
const CURSOR_SCENE_CONFIG: SceneConfig = {
	// Rive and overlay URLs (not used since useRive is false)
	riveFileUrl: '',  // Empty since Rive is disabled
	overlayImageUrl: getAssetUrl('Seamless_01_CompBW.jpeg'),
		
	// Rendering scales for different passes
	scaleRiveMain: DEFAULT_SCENE_CONFIG.scaleRiveMain,	
	scaleRiveShading: DEFAULT_SCENE_CONFIG.scaleRiveShading,
	scaleRiveBlurMap: DEFAULT_SCENE_CONFIG.scaleRiveBlurMap,
	scaleBlob: DEFAULT_SCENE_CONFIG.scaleBlob,
	scaleBlurred: DEFAULT_SCENE_CONFIG.scaleBlurred,
	scaleBlurMapPixi: DEFAULT_SCENE_CONFIG.scaleBlurMapPixi,
	
	// Layer control flags - Rive disabled as requested
	useRive: false,           // Disabled as requested
	usePixi: true,           // Keep Pixi enabled
	riveOnTop: false,
	
	// Animation stage control
	animationStage: DEFAULT_SCENE_CONFIG.animationStage,
	
	// PIXI Application settings
	backgroundColor: DEFAULT_SCENE_CONFIG.backgroundColor,
	powerPreference: DEFAULT_SCENE_CONFIG.powerPreference,

	// Blob pass params
	blobBlurRadius: DEFAULT_SCENE_CONFIG.blobBlurRadius,
	blobBlurQuality: DEFAULT_SCENE_CONFIG.blobBlurQuality,
	blobMatteThreshold: DEFAULT_SCENE_CONFIG.blobMatteThreshold,
	blobMatteFeather: DEFAULT_SCENE_CONFIG.blobMatteFeather,
	blobDownscale: DEFAULT_SCENE_CONFIG.blobDownscale,

	// Wobble pass params (mirror rtWobble defaults)
	wobbleStrengthPx: DEFAULT_SCENE_CONFIG.wobbleStrengthPx,
	wobbleScale: DEFAULT_SCENE_CONFIG.wobbleScale,
	wobbleFPS: DEFAULT_SCENE_CONFIG.wobbleFPS,

	// Antialiasing pass params
	antialiasingStrength: DEFAULT_SCENE_CONFIG.antialiasingStrength,
	antialiasingQuality: DEFAULT_SCENE_CONFIG.antialiasingQuality,
	antialiasingSharpenStrength: DEFAULT_SCENE_CONFIG.antialiasingSharpenStrength,

	// Blurred pass params (mirror rtBlurred defaults)
	blurredStrength: DEFAULT_SCENE_CONFIG.blurredStrength,
	blurredQuality: DEFAULT_SCENE_CONFIG.blurredQuality,  // 1.0 = normal quality, 0.1 = low quality, 2.0+ = high quality
	blurredNoiseGrain: DEFAULT_SCENE_CONFIG.blurredNoiseGrain,
	blurredGrainSize: DEFAULT_SCENE_CONFIG.blurredGrainSize,  // 0.1 = very fine grain, 1.0 = fine grain, 4.0 = medium grain, 16.0+ = coarse grain
	blurredGrainFPS: DEFAULT_SCENE_CONFIG.blurredGrainFPS,  // 0 = no animation, 6 = 6 FPS grain animation
	blurredDownscale: DEFAULT_SCENE_CONFIG.blurredDownscale,

	// Composite pass params (mirror rtComposite defaults)
	compositeTileSizePx: DEFAULT_SCENE_CONFIG.compositeTileSizePx,
	compositeOverlayStrength: DEFAULT_SCENE_CONFIG.compositeOverlayStrength,
	compositeBaseMidLift: DEFAULT_SCENE_CONFIG.compositeBaseMidLift,
	compositeBackgroundColor: DEFAULT_SCENE_CONFIG.compositeBackgroundColor,
	compositeDebugOverlayOnly: DEFAULT_SCENE_CONFIG.compositeDebugOverlayOnly,
	compositeFps: DEFAULT_SCENE_CONFIG.compositeFps,  // 6 FPS for tile animation (changes every 0.1 seconds)

	// Shading post params
	shadingBlurStrength: 10,
	shadingBackgroundColor: 0xBBC2C5,
	shadingBlurQuality: 8,
	// Ink-bleed parameters
	shadingFiberScale: 6.0,
	shadingDisplaceRadius: 60,
	shadingFbmOctaves: 5,
	shadingBlurBeforeWarp: true,

	// BlurMap post processing params
	blurMapBlurRadius: DEFAULT_SCENE_CONFIG.blurMapBlurRadius,
	blurMapBlurQuality: DEFAULT_SCENE_CONFIG.blurMapBlurQuality,

	// Provide scene-level Pixi container factory
	createScenePixiContainer: createCursorScene,
};

export function initCursorScene(): void {
	console.log('🎬 initCursorScene called');
	const nodes = document.querySelectorAll('[data-cursor-scene]');
	console.log(`🎬 Found ${nodes.length} nodes with data-cursor-scene`);
	nodes.forEach((node) => {
		if (!(node instanceof HTMLElement)) return;
		console.log('🎬 Mounting CursorScene to node:', node);
		mountPixiRive(node, undefined, CURSOR_SCENE_CONFIG);
	});
}

// Expose global for the embed to call
if (typeof window !== 'undefined') {
	window.pixiRiveScene = {
        ...(window.pixiRiveScene ?? {}),
		initPixiRiveScenes: initCursorScene,
		// Helper function to control animation stage from console
		setAnimationStage: (stage: number) => {
			if (window.pixiRiveEngine) {
				window.pixiRiveEngine.setAnimationStage(stage);
				console.log('🎬 Animation stage set to:', stage);
			} else {
				console.warn('🎬 Engine not available yet');
			}
		},
		getAnimationStage: () => {
			if (window.pixiRiveEngine) {
				const stage = window.pixiRiveEngine.getAnimationStage();
				console.log('🎬 Current animation stage:', stage);
				return stage;
			} else {
				console.warn('🎬 Engine not available yet');
				return -1;
			}
		},
		// Expose current scene configuration for slider controls
		getCurrentSceneConfig: () => CURSOR_SCENE_CONFIG
	};
}

// In dev, auto-initialize for convenience on the demo index.html (guarded)
if (typeof __DEV__ !== 'undefined' && __DEV__) {
	let __sceneInitialized = false;
	const bootstrap = () => {
		if (__sceneInitialized) return;
		__sceneInitialized = true;
		initCursorScene();
		initSliderControls();
	};
	if (document.readyState === 'complete') {
		bootstrap();
	} else {
		window.addEventListener('load', bootstrap, { once: true });
	}
}
