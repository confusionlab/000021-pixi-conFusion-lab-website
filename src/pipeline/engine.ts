import * as PIXI from 'pixi.js';
import { initDevtools } from '@pixi/devtools';
import { RenderPipeline, createBlobAdapter, createBlurredAdapter, createShadingPostAdapter, createCompositeAdapter, createWobbleAdapter, createAntialiasingAdapter, createBlurMapPostAdapter } from './renderAdapters';
import type { ShadingPassContext } from '../rt/rtShading';
import type { CombineContext } from '../rt/rtCombine';
import { createCombinePass, updateCombinedContent, resizeCombinePass, cleanupCombinePass } from '../rt/rtCombine';
import type { PixiGraphicContext, SceneContainer } from '../rt/rtPixiGraphic';
import { createPixiGraphicContext, setSceneContainer, renderSceneToTextures, resizePixiGraphicContext, cleanupPixiGraphicContext } from '../rt/rtPixiGraphic';
import type { DebugSystemContext } from '../dev/debugSystem';
import { createDebugSystem, initializeDebugSystem, refreshDebugTextures, handleDebugResize, logDebugControls, cleanupDebugSystem } from '../dev/debugSystem';
import type { PerformanceManagerContext } from '../dev/performanceManager';
import { createPerformanceManager, initializePerformanceManager, updatePerformanceManager, logPerformanceReport, clearPerformanceData, togglePerformanceMonitoring, togglePerformanceOverlay, cleanupPerformanceManager } from '../dev/performanceManager';
import type { InputManagerContext } from './inputManager';
import { createInputManager, initializeInputManager, cssToRenderer, handleInputResize, cleanupInputManager } from './inputManager';
import type { ResizeManagerContext } from './resizeManager';
import { createResizeManager, initializeResizeManager, performCompleteResize, cleanupResizeManager } from './resizeManager';
import { createRiveCanvasManager, setupRiveCanvasLayering, updateRiveMousePositions, toggleRive, toggleRiveLayerOrder, getRiveState, updateRiveTextures, cleanupRiveCanvases, setRiveAnimationStageAll, enableRiveAudio, getRiveAudioStatus, type RiveCanvasManagerContext } from './riveCanvas';
import { labelRenderTexture } from '../dev/renderTexturePerformanceMonitor';
import { getCappedSize, DEFAULT_MAX_RENDER_DIMENSION } from './resolution';
import type { SceneConfig } from './sceneConfig';
import { DEFAULT_SCENE_CONFIG } from './sceneConfig';
import { FontManager } from './font';
import { createHtmlOverlayManager, updateHtmlOverlayScale, cleanupHtmlOverlayManager, flushOverlayUpdates, type HtmlOverlayManagerContext } from './htmlOverlayManager';

declare const __DEV__: boolean;
declare const __BUILD_TIME__: string;
declare const __BUILD_VERSION__: string;
declare const __GIT_COMMIT__: string;
declare const __VERCEL_ENV__: string;


/*
 * Keyboard Controls:
 * Arrow Keys: Cycle through debug textures
 * R/r: Toggle Rive on/off
 * P/p: Toggle Pixi on/off  
 * T/t: Toggle which layer is on top (Rive or Pixi)
 * S/s: Show current state
 * 1: Log performance report
 * 2: Clear performance data
 * 3: Toggle performance monitoring
 * 4: Toggle performance overlay visibility
 */

export class Engine {
    private app: PIXI.Application;
    private riveCanvasManager?: RiveCanvasManagerContext; // Optional - only created if enableRive is true
    private pipeline?: RenderPipeline;
    private debugSystem: DebugSystemContext;
    private usePixi: boolean; // Flag to enable/disable Pixi main container
    private enableRive: boolean; // Flag to control whether Rive is mounted at all

    // Combine contexts for merging Pixi and Rive content (only created if enableRive is true)
    private mainCombine?: CombineContext;
    private shadingCombine?: CombineContext;
    private blurMapCombine?: CombineContext;
    // Pixi graphic context for managing tagged scene content
    private pixiGraphic: PixiGraphicContext;
    private animationFrameId?: number;
    // Performance monitoring system
    private performanceManager: PerformanceManagerContext;
    // Input management system
    private inputManager: InputManagerContext;
    // Resize management system
    private resizeManager: ResizeManagerContext;
    private finalOutputSprite?: PIXI.Sprite; // Production sprite to display final composite
    private maxRenderDimension: number;
    // Animation stage control
    private currentAnimationStage: number;
    // Store the original scene config for reference
    private sceneConfig: SceneConfig;
    // HTML overlay manager for full-resolution overlays
    private htmlOverlayManager: HtmlOverlayManagerContext;
    private hasShownFirstFrame: boolean; // Hide canvas until first proper frame is rendered
    private framesSinceCompositeReady?: number; // Stabilization counter for production reveal

    constructor(mountContainer?: HTMLElement, maxRenderDimension: number = DEFAULT_MAX_RENDER_DIMENSION, sceneConfig?: Partial<SceneConfig>) {
        console.log('🚀 Engine constructor called', { mountContainer, maxRenderDimension, __DEV__ });
        this.maxRenderDimension = maxRenderDimension;
        this.hasShownFirstFrame = false;

        // Apply scene configuration with centralized defaults
        const config: SceneConfig = { ...DEFAULT_SCENE_CONFIG, ...sceneConfig } as SceneConfig;

        // Store the config for reference
        this.sceneConfig = config;

        // Set instance variables from config
        this.enableRive = config.enableRive;
        this.usePixi = config.usePixi;
        this.currentAnimationStage = config.animationStage;
        // Create the PIXI Application with consistent sizing and pixel density
        const capped = getCappedSize(window.innerWidth, window.innerHeight, this.maxRenderDimension);
        this.app = new PIXI.Application({
            width: capped.width,
            height: capped.height,
            backgroundColor: config.backgroundColor,
            backgroundAlpha: __DEV__ ? 1 : 0,
            resolution: 1, // Force pixel density to 1 for consistency
            autoDensity: false, // Disable auto density to maintain consistent sizing
            powerPreference: config.powerPreference,
        });
        
        // Enable z-index sorting on the stage so children render in correct order
        this.app.stage.sortableChildren = true;
        // Ensure stage participates in event system for pointerover/out and hit-testing
        try {
            (this.app.stage as any).eventMode = 'static';
            (this.app.stage as any).hitArea = new PIXI.Rectangle(0, 0, this.app.renderer.width, this.app.renderer.height);
        } catch { }

        // Initialize PixiJS devtools (now enabled in both dev and production)
        // Delay initialization to ensure renderer is fully ready
        // Initialize devtools after the first render to ensure everything is ready
        const initializeDevtools = () => {
            try {
                // Additional safety checks for the renderer
                const renderer = this.app.renderer as any;
                if (renderer && 
                    renderer.gl && 
                    renderer.batch && 
                    this.app.stage) {
                    
                    console.log('🛠️ Initializing PixiJS devtools...');
                    
                    // Try with stage and renderer properties first
                    initDevtools({ 
                        stage: this.app.stage, 
                        renderer: this.app.renderer as any
                    });
                    
                    console.log('🛠️ PixiJS devtools initialized successfully');
                    return true;
                } else {
                    console.warn('⚠️ PixiJS devtools: Renderer components not ready:', {
                        renderer: !!renderer,
                        gl: !!(renderer && renderer.gl),
                        batch: !!(renderer && renderer.batch),
                        stage: !!this.app.stage
                    });
                    return false;
                }
            } catch (error) {
                console.warn('⚠️ Failed to initialize PixiJS devtools:', error);
                return false;
            }
        };

        // Try initialization after a delay, and retry if needed
        let attempts = 0;
        const maxAttempts = 5;
        const tryInit = () => {
            attempts++;
            if (initializeDevtools()) {
                return; // Success
            }
            
            if (attempts < maxAttempts) {
                console.log(`🛠️ PixiJS devtools: Retry attempt ${attempts}/${maxAttempts}`);
                setTimeout(tryInit, 200 * attempts); // Increasing delay
            } else {
                console.warn('⚠️ PixiJS devtools: Max attempts reached, giving up');
            }
        };

        // Start trying after a short delay
        setTimeout(tryInit, 100);

        // Use scale values from scene configuration
        const SCALE_RIVE_MAIN = config.scaleRiveMain;
        const SCALE_RIVE_SHADING = config.scaleRiveShading;
        const SCALE_RIVE_BLURMAP = config.scaleRiveBlurMap;
        const SCALE_RIVE_OVERLAY = config.scaleRiveOverlay;
        const SCALE_BLOB = config.scaleBlob;
        const SCALE_BLURRED = config.scaleBlurred;
        const SCALE_BLURMAP_PIXI = config.scaleBlurMapPixi;

        // Conditionally initialize Rive canvas manager and combine passes
        if (this.enableRive) {
            // Initialize Rive canvas manager
            this.riveCanvasManager = createRiveCanvasManager(
                this.app,
                mountContainer || document.body,
                this.maxRenderDimension,
                config.riveFileUrl,
                SCALE_RIVE_MAIN,
                SCALE_RIVE_SHADING,
                SCALE_RIVE_BLURMAP,
                SCALE_RIVE_OVERLAY,
                config.riveOnTop,
                config.animationStage,
                config.animationStage,
                config.animationStage,
                config.animationStage
            );

            // Ensure overlay canvas is visible and on top of Pixi
            this.riveCanvasManager.canvasOverlayRive.setVisible(true);
            this.riveCanvasManager.canvasOverlayRive.setZIndex(10000);

            // Initialize combine passes for merging Pixi and Rive content
            this.mainCombine = createCombinePass(this.app, undefined, this.riveCanvasManager.rtMainRive.getTexture());
            this.shadingCombine = createCombinePass(this.app, undefined, this.riveCanvasManager.rtShadingRive.getTexture());
            this.blurMapCombine = createCombinePass(this.app, undefined, this.riveCanvasManager.rtBlurMapRive.getTexture());

            // Label render textures for debugging
            labelRenderTexture(this.mainCombine.rtCombined, 'CombinedMain');
            labelRenderTexture(this.shadingCombine.rtCombined, 'CombinedShading');
            labelRenderTexture(this.blurMapCombine.rtCombined, 'CombinedBlurMap');
        }

        // Add the PIXI canvas to the container div
        const canvas = this.app.view as HTMLCanvasElement;
        canvas.id = 'pixi-canvas';
        // Set CSS size and hide BEFORE appending to avoid any flash with stylesheet defaults
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.display = 'none';
        canvas.style.position = 'absolute';
        canvas.style.top = '0';
        canvas.style.left = '0';
        canvas.style.zIndex = '1000'; // Above Rive canvases for debugging
        const containerEl = mountContainer || document.getElementById('canvas-container');
        if (containerEl) {
            // Make container fixed and full-screen for scroll-driven scenes
            containerEl.style.position = 'fixed';
            containerEl.style.top = '0';
            containerEl.style.left = '0';
            containerEl.style.width = '100vw';
            containerEl.style.height = '100vh';
            containerEl.style.zIndex = '100';
            containerEl.style.pointerEvents = 'auto'; // Enable interaction with canvas
            
            containerEl.appendChild(canvas);
        }
        
        // Optimize canvas rendering for sharp text and graphics
        // Use smooth scaling for better quality when canvas is scaled
        (canvas.style as any).imageRendering = 'auto';
        (canvas.style as any).webkitFontSmoothing = 'antialiased';
        (canvas.style as any).mozOsxFontSmoothing = 'grayscale';
        (canvas.style as any).fontSmooth = 'always';

        // Initialize Pixi graphic context for managing tagged scene content
        this.pixiGraphic = createPixiGraphicContext(this.app);

        // Initialize debug system
        this.debugSystem = createDebugSystem();

        // Initialize performance monitoring system
        this.performanceManager = createPerformanceManager();

        // Initialize input management system
        this.inputManager = createInputManager();

        // Initialize resize management system
        this.resizeManager = createResizeManager(this.maxRenderDimension);

        // Initialize HTML overlay manager for full-resolution overlays
        this.htmlOverlayManager = createHtmlOverlayManager(
            this.app,
            containerEl || document.body,
            capped.scale
        );

        // Initialize input management system with Rive canvases (if Rive is enabled)
        if (this.riveCanvasManager) {
            initializeInputManager(this.app, this.inputManager, this.riveCanvasManager.canvasMainRive, this.riveCanvasManager.canvasShadingRive, this.riveCanvasManager.canvasBlurMapRive, this.riveCanvasManager.canvasOverlayRive);

            // Setup Rive canvas layering and event delegation
            setupRiveCanvasLayering(this.riveCanvasManager);
        } else {
            // Initialize input manager without Rive canvases
            initializeInputManager(this.app, this.inputManager, null as any, null as any, null as any, null as any);
        }

        // Preload bitmap font BEFORE scene creation (critical!)
        // Scene creation must wait for font to be available
        console.log('⏳ Loading bitmap font before scene creation...');
        FontManager.preloadFonts().then(() => {
            console.log('✅ Bitmap font loaded - proceeding with scene creation');
            this.initializeScene(config);
        }).catch(err => {
            console.error('❌ Bitmap font preload failed:', err);
            console.error('⚠️ Attempting scene creation without bitmap font (will fail if text is used)');
            // Still try to create scene - it will fail if text is used, but that's clear feedback
            this.initializeScene(config);
        });

        // Build modular pipeline matching the original ordering
        this.pipeline = new RenderPipeline(this.app);

        // Note: Scene creation and texture registration moved to initializeScene()
        // which is called after bitmap font loads

        // Passes: shading blur (in-place on rtShading)
        const shadingPost = createShadingPostAdapter('shadingPost', 'rtShadingCombined', {
            // Blur parameters
            blurRadius: config.shadingBlurRadius,
            backgroundColor: config.shadingBackgroundColor,
            blurQuality: config.shadingBlurQuality,
            // Displacement parameters
            displacementScale: config.shadingDisplacementScale,
            displacementRadius: config.shadingDisplacementRadius,
            displacementFbmOctaves: config.shadingDisplacementFbmOctaves,
            blurBeforeWarp: config.shadingBlurBeforeWarp,
            // Cloud params from scene config
            useCloudBackground: config.shadingUseCloudBackground,
            cloudColors: config.shadingCloudColors,
            cloudScale: config.shadingCloudScale,
            cloudContrast: config.shadingCloudContrast,
            cloudWarpStrength: config.shadingCloudWarpStrength,
            cloudOctaves: config.shadingCloudOctaves,
            cloudSpeed: config.shadingCloudSpeed,
            cloudOffsetX: config.shadingCloudOffsetX,
            cloudOffsetY: config.shadingCloudOffsetY,
        } as any);
        this.pipeline.addPass(shadingPost);

        // Blur map post processing (in-place on rtBlurMapCombined)
        const blurMapPost = createBlurMapPostAdapter('blurMapPost', 'rtBlurMapCombined', {
            blurRadius: config.blurMapBlurRadius,
            blurQuality: config.blurMapBlurQuality,
        });
        this.pipeline.addPass(blurMapPost);

        // Blob from rtMain -> rtBlob
        const blobPass = createBlobAdapter('blob', 'rtMainCombined', 'rtBlob', SCALE_BLOB, {
            blurRadius: config.blobBlurRadius,
            blurQuality: config.blobBlurQuality,
            matteThreshold: config.blobMatteThreshold,
            matteFeather: config.blobMatteFeather,
        });
        this.pipeline.addPass(blobPass);
        // Wobble from rtBlob -> rtWobble
        const wobblePass = createWobbleAdapter('wobble', 'rtBlob', 'rtWobble', {
            strengthPx: config.wobbleStrengthPx,
            scale: config.wobbleScale,
            fps: config.wobbleFPS,
        });
        this.pipeline.addPass(wobblePass);

        // Check if antialiasing is enabled (any parameter > 0)
        const isAntialiasingEnabled = config.antialiasingStrength > 0 || config.antialiasingQuality > 0 || config.antialiasingSharpenStrength > 0;

        // Antialiasing from rtWobble -> rtAntialiasing (only if enabled)
        if (isAntialiasingEnabled) {
            const antialiasingPass = createAntialiasingAdapter('antialiasing', 'rtWobble', 'rtAntialiasing', {
                strength: config.antialiasingStrength,
                quality: config.antialiasingQuality,
                sharpenStrength: config.antialiasingSharpenStrength,
            });
            this.pipeline.addPass(antialiasingPass);
        }

        // Progressive blur: use rtAntialiasing if enabled, otherwise rtWobble
        const blurredInputKey = isAntialiasingEnabled ? 'rtAntialiasing' : 'rtWobble';
        const blurredPass = createBlurredAdapter('blurred', blurredInputKey, 'rtBlurMapCombined', 'rtBlurred', SCALE_BLURRED, {
            blurStrength: config.blurredStrength,
            blurQuality: config.blurredQuality,
            noiseGrain: config.blurredNoiseGrain,
            grainSize: config.blurredGrainSize,
            grainFPS: config.blurredGrainFPS,
        });
        this.pipeline.addPass(blurredPass);
        // Composite: rtShading x rtBlurred -> rtComposite (without Pixi overlay)
        const compositePass = createCompositeAdapter('composite', 'rtShadingCombined', 'rtBlurred', 'rtComposite', config.overlayImageUrl, {
            tileSizePx: config.compositeTileSizePx,
            overlayStrength: config.compositeOverlayStrength,
            baseMidLift: config.compositeBaseMidLift,
            backgroundColor: config.compositeBackgroundColor,
            debugOverlayOnly: config.compositeDebugOverlayOnly,
            FPS: config.compositeFps,
        });
        this.pipeline.addPass(compositePass);

        // Note: Pipeline initialization (createAll) moved to initializeScene()
        // Must happen AFTER resources are registered

        // Initialize resize management system
        initializeResizeManager(this.app, this.resizeManager, () => this.handleResize());

        // Initialize performance monitoring system (development only) - async initialization
        if (__DEV__) {
            initializePerformanceManager(this.app, this.performanceManager, this.pipeline).then(() => {
                console.log('📊 Performance monitoring system ready');
            }).catch((error) => {
                console.warn('Failed to initialize performance monitoring:', error);
            });
        }

        // Initialize debug system (development only)
        if (__DEV__) {
            initializeDebugSystem(this.app, this.debugSystem, this.pipeline, this.performanceManager.renderTextureMonitor, {
                onToggleRive: () => {
                    if (this.riveCanvasManager) {
                        toggleRive(this.riveCanvasManager);
                        this.updateCombinedContent();
                    } else {
                        console.log('Rive is not enabled (enableRive: false)');
                    }
                },
                onTogglePixi: () => {
                    this.usePixi = !this.usePixi;
                    console.log(`Pixi ${this.usePixi ? 'enabled' : 'disabled'}`);
                    this.updateCombinedContent();
                },
                onToggleLayer: () => {
                    if (this.riveCanvasManager) {
                        toggleRiveLayerOrder(this.riveCanvasManager);
                        this.updateCombinedContent();
                    } else {
                        console.log('Rive is not enabled (enableRive: false)');
                    }
                },
                onShowState: () => {
                    if (this.riveCanvasManager) {
                        const riveState = getRiveState(this.riveCanvasManager);
                        console.log(`Current state: Rive=${riveState.useRive}, Pixi=${this.usePixi}, RiveOnTop=${riveState.riveOnTop}`);
                    } else {
                        console.log(`Current state: Rive=disabled (not mounted), Pixi=${this.usePixi}`);
                    }
                },
                onPerformanceReport: () => {
                    logPerformanceReport(this.performanceManager);
                },
                onClearPerformance: () => {
                    clearPerformanceData(this.performanceManager);
                    console.log('Performance data cleared');
                },
                onTogglePerformanceMonitoring: () => {
                    const newState = togglePerformanceMonitoring(this.performanceManager);
                    console.log(`Performance monitoring ${newState ? 'enabled' : 'disabled'}`);
                },
                onTogglePerformanceOverlay: () => {
                    const newState = togglePerformanceOverlay(this.performanceManager);
                    console.log(`Performance overlay ${newState ? 'shown' : 'hidden'}`);
                },
                onIncrementAnimationStage: () => {
                    const newStage = this.currentAnimationStage + 1;
                    this.setAnimationStage(newStage);
                    console.log(`🎬 Animation stage incremented to: ${newStage}`);
                },
                onDecrementAnimationStage: () => {
                    const newStage = Math.max(1, this.currentAnimationStage - 1);
                    this.setAnimationStage(newStage);
                    console.log(`🎬 Animation stage decremented to: ${newStage}`);
                }
            });
            // Note: refreshDebugTextures moved to initializeScene()
            // Must happen AFTER pipeline is fully initialized
        }

        // Add overlay container to stage at top z-index (directly rendered, no render texture)
        if (this.pixiGraphic.overlayContainer) {
            this.pixiGraphic.overlayContainer.zIndex = 10000; // Top z-index
            this.pixiGraphic.overlayContainer.sortableChildren = true;
            try { (this.pixiGraphic.overlayContainer as any).eventMode = 'none'; } catch { }
            if (__DEV__) {
                this.app.stage.addChild(this.pixiGraphic.overlayContainer);
                console.log('🎭 Overlay container added to stage at z-index (dev):', this.pixiGraphic.overlayContainer.zIndex);
            } else {
                console.log('🎭 Overlay container prepared (will attach at reveal in production)');
            }
        }

        if (!__DEV__) {
            // Production mode: Create sprite to display final composite output
            class FinalOutputSprite extends PIXI.Sprite {
                constructor() {
                    super();
                    this.name = 'Final Output';
                }
            }
            
            this.finalOutputSprite = new FinalOutputSprite();
            this.finalOutputSprite.x = 0;
            this.finalOutputSprite.y = 0;
            this.finalOutputSprite.interactive = false; // Disable interactivity for RT sprite
            try { (this.finalOutputSprite as any).eventMode = 'none'; } catch { }
            // Defer stage attachment until reveal to avoid flashes
            console.log('🎭 Production output sprite created (will attach at reveal)');
            this.framesSinceCompositeReady = 0;
        }

        // Handle page unload for cleanup
        window.addEventListener('beforeunload', () => this.cleanup());

        if (__DEV__) {
            // Log initial state
            console.log('🎮 Game initialized with performance monitoring');
            console.log(`📐 Renderer size: ${this.app.renderer.width}x${this.app.renderer.height} (max: ${this.maxRenderDimension})`);
            console.log(`🖥️ Window size: ${window.innerWidth}x${window.innerHeight}`);
            logDebugControls();
        } else {
            // Production debugging info
            console.log('🚀 PixiRive Engine - Production Build');
            console.log(`📦 Version: ${__BUILD_VERSION__}`);
            console.log(`📅 Build Time: ${__BUILD_TIME__}`);
            console.log(`🔗 Git Commit: ${__GIT_COMMIT__}`);
            console.log(`☁️ Vercel Environment: ${__VERCEL_ENV__}`);
            console.log(`🌐 Host: ${window.location.hostname}`);
            console.log(`📐 Renderer: ${this.app.renderer.width}x${this.app.renderer.height} (max: ${this.maxRenderDimension})`);
            console.log(`🖥️ Viewport: ${window.innerWidth}x${window.innerHeight}`);
            console.log(`🎨 WebGL: ${(this.app.renderer as any).gl?.getParameter?.((this.app.renderer as any).gl.VERSION) || 'Unknown'}`);
            console.log(`🔧 Browser: ${navigator.userAgent.split(' ').slice(-2).join(' ')}`);

            // Log render texture status
            console.log('🎭 Render Textures Initialized:');
            if (this.enableRive && this.mainCombine && this.shadingCombine && this.blurMapCombine) {
                console.log(`  - Combined Main: ${this.mainCombine.rtCombined.width}x${this.mainCombine.rtCombined.height}`);
                console.log(`  - Combined Shading: ${this.shadingCombine.rtCombined.width}x${this.shadingCombine.rtCombined.height}`);
                console.log(`  - Combined BlurMap: ${this.blurMapCombine.rtCombined.width}x${this.blurMapCombine.rtCombined.height}`);
            } else {
                console.log(`  - Pixi Main: ${this.pixiGraphic.rtMainPixi.width}x${this.pixiGraphic.rtMainPixi.height}`);
                console.log(`  - Pixi Shading: ${this.pixiGraphic.rtShadingPixi.width}x${this.pixiGraphic.rtShadingPixi.height}`);
                console.log(`  - Pixi BlurMap: ${this.pixiGraphic.rtBlurMapPixi.width}x${this.pixiGraphic.rtBlurMapPixi.height}`);
            }

            // Continuous debug diagnostics removed - only event-based logging remains
        }

        // Start unified animation loop for scene + pipeline
        this.startAnimationLoop();

        // Expose engine globally for development tools only
        if (__DEV__) {
            (window as any).pixiRiveEngine = this;
            // Expose text rendering status checker
            (window as any).checkTextStatus = () => FontManager.getStatus();
            console.log('💡 Debug tip: Type checkTextStatus() in console to verify bitmap font status');
        }
    }


    /**
     * Initialize scene after bitmap font is loaded.
     * This must be called after FontManager.preloadFonts() completes.
     */
    private initializeScene(config: SceneConfig): void {
        // Create unified scene-level Pixi container (per-scene)
        try {
            const createScene = (config.createScenePixiContainer as any);
            console.log('🎬 createScenePixiContainer type:', typeof createScene);
            console.log('🎬 createScenePixiContainer value:', createScene);
            if (typeof createScene === 'function') {
                console.log('🎬 Calling createScene function...');
                const sceneContainer = createScene(this.app, this.inputManager, this);
                setSceneContainer(this.pixiGraphic, sceneContainer);

                // Attach scene container to stage (safe even in production as canvas stays hidden until reveal)
                this.app.stage.addChild(sceneContainer);
                sceneContainer.zIndex = -1000; // Bottom layer
                sceneContainer.x = 0;
                sceneContainer.y = 0;
                console.log('🎬 Scene container attached to app stage at z-index:', sceneContainer.zIndex);
            } else {
                console.log('🎬 No createScenePixiContainer provided - using empty container');
                // Create custom class for better dev tools visibility
                class EmptySceneContainer extends PIXI.Container {
                    constructor() {
                        super();
                        this.name = 'Empty Scene Container';
                    }
                }
                const emptyContainer = new EmptySceneContainer();
                setSceneContainer(this.pixiGraphic, emptyContainer);
                this.app.stage.addChild(emptyContainer);
                emptyContainer.zIndex = -1000; // Bottom layer
                emptyContainer.x = 0;
                emptyContainer.y = 0;
            }
        } catch (error) {
            console.error('🎬 Error creating scene container:', error);
            // Create custom class for better dev tools visibility
            class FallbackSceneContainer extends PIXI.Container {
                constructor() {
                    super();
                    this.name = 'Fallback Scene Container';
                }
            }
            const fallbackContainer = new FallbackSceneContainer();
            setSceneContainer(this.pixiGraphic, fallbackContainer);
            this.app.stage.addChild(fallbackContainer);
            fallbackContainer.zIndex = -1000; // Bottom layer
            fallbackContainer.x = 0;
            fallbackContainer.y = 0;
        }

        // Do initial render of scene container to populate Pixi render textures
        console.log('🎬 About to render scene to textures...');
        renderSceneToTextures(this.app, this.pixiGraphic);
        console.log('🎬 Scene rendered to textures');

        // Register textures with pipeline (combined if Rive is enabled, otherwise direct Pixi textures)
        if (this.enableRive && this.mainCombine && this.shadingCombine && this.blurMapCombine) {
            // Initialize the combined content and register with pipeline
            this.updateCombinedContent();
            this.pipeline!.registerResource('rtMainCombined', this.mainCombine.rtCombined);

            // Register combined textures for shading and blurmap (following same pattern as rtMain)
            this.updateShadingCombinedContent();
            this.updateBlurMapCombinedContent();
            this.pipeline!.registerResource('rtShadingCombined', this.shadingCombine.rtCombined);
            this.pipeline!.registerResource('rtBlurMapCombined', this.blurMapCombine.rtCombined);
        } else {
            // Use Pixi textures directly without combining
            this.pipeline!.registerResource('rtMainCombined', this.pixiGraphic.rtMainPixi);
            this.pipeline!.registerResource('rtShadingCombined', this.pixiGraphic.rtShadingPixi);
            this.pipeline!.registerResource('rtBlurMapCombined', this.pixiGraphic.rtBlurMapPixi);
        }
        // Register Pixi blurmap source texture produced by the scene
        this.pipeline!.registerResource('rtBlurMapPixi', this.pixiGraphic.rtBlurMapPixi);

        // Now that all resources are registered, initialize all pipeline passes
        console.log('🎬 Initializing pipeline passes...');
        this.pipeline!.createAll();
        console.log('🎬 Pipeline passes initialized');

        // Refresh debug textures now that pipeline is fully initialized
        if (__DEV__) {
            refreshDebugTextures(this.app, this.debugSystem, this.pixiGraphic, this.mainCombine, this.shadingCombine, this.blurMapCombine, this.riveCanvasManager, this.pipeline);
            console.log('🎬 Debug textures refreshed');
        }

        console.log('🎬 Scene initialization complete');
    }

    private startAnimationLoop(): void {
        const tick = () => {
            if (this.resizeManager.isResizing) {
                this.animationFrameId = requestAnimationFrame(tick);
                return;
            }

            // Render scene-provided layers
            renderSceneToTextures(this.app, this.pixiGraphic);
            // Update scene mouse tracking (queues HTML overlay updates)
            this.updateSceneMouseTracking();
            
            // Flush HTML overlay updates RIGHT AFTER scene renders, before post-processing
            // This ensures HTML updates apply in the same frame as the scene geometry
            flushOverlayUpdates(this.htmlOverlayManager);
            
            // Update combined content (only if Rive is enabled)
            if (this.enableRive) {
                this.updateCombinedContent();
                this.updateShadingCombinedContent();
                this.updateBlurMapCombinedContent();
            }
            // Execute post-process pipeline in order
            if (this.pipeline) {
                this.pipeline.renderAll();
            }
            // Update production output sprite with final composite
            if (!__DEV__ && this.finalOutputSprite && this.pipeline) {
                const compositeTexture = this.pipeline.getResource('rtComposite');
                if (compositeTexture) {
                    this.finalOutputSprite.texture = compositeTexture;
                    // Count frames after composite texture assignment for stability
                    if (typeof this.framesSinceCompositeReady === 'number') {
                        this.framesSinceCompositeReady++;
                    }
                }
            }
            // Reveal the canvas only when safe:
            // - In dev: after first frame
            // - In production: after finalOutputSprite has a composite texture
            if (!this.hasShownFirstFrame) {
                let shouldReveal = false;
                if (__DEV__) {
                    shouldReveal = true;
                } else {
                    const tex = this.finalOutputSprite?.texture as PIXI.Texture | undefined;
                    // Require texture to be valid and a couple frames of stability
                    const hasValidTex = !!(tex && tex.width > 0 && tex.height > 0);
                    const stable = (this.framesSinceCompositeReady ?? 0) >= 2;
                    if (hasValidTex && stable) shouldReveal = true;
                }
                if (shouldReveal) {
                    // Attach production-only stage elements and force a render BEFORE showing canvas
                    if (!__DEV__) {
                        if (this.finalOutputSprite && !this.finalOutputSprite.parent) {
                            this.app.stage.addChild(this.finalOutputSprite);
                        }
                        if (this.pixiGraphic.overlayContainer && !this.pixiGraphic.overlayContainer.parent) {
                            this.app.stage.addChild(this.pixiGraphic.overlayContainer);
                        }
                        // Ensure first visible frame already contains the composite
                        try {
                            this.app.renderer.render(this.app.stage);
                        } catch (e) {
                            console.warn('⚠️ Failed to pre-render before reveal', e);
                        }
                    }
                    const canvas = this.app.view as HTMLCanvasElement;
                    if (canvas && canvas.style) {
                        canvas.style.display = 'block';
                    }
                    this.hasShownFirstFrame = true;
                }
            }
            
            this.animationFrameId = requestAnimationFrame(tick);
        };
        this.animationFrameId = requestAnimationFrame(tick);
    }



    private handleResize(): void {
        performCompleteResize(
            this.app,
            this.resizeManager,
            this.mainCombine,
            this.shadingCombine,
            this.blurMapCombine,
            this.pixiGraphic,
            this.debugSystem,
            this.inputManager,
            this.pipeline,
            this.riveCanvasManager,
            () => this.updateCombinedContent(),
            () => this.updateShadingCombinedContent(),
            () => this.updateBlurMapCombinedContent()
        );
        
        // Update HTML overlay scale after resize
        const capped = getCappedSize(window.innerWidth, window.innerHeight, this.maxRenderDimension);
        updateHtmlOverlayScale(this.htmlOverlayManager, capped.scale);
    }

    private cleanup(): void {
        if (this.animationFrameId) cancelAnimationFrame(this.animationFrameId);
        if (this.pipeline) {
            this.pipeline.cleanupAll();
        }
        // Clean up combine passes (only if they exist)
        if (this.mainCombine) cleanupCombinePass(this.mainCombine);
        if (this.shadingCombine) cleanupCombinePass(this.shadingCombine);
        if (this.blurMapCombine) cleanupCombinePass(this.blurMapCombine);
        // Clean up Pixi graphic context
        cleanupPixiGraphicContext(this.pixiGraphic);

        // Clean up debug system
        cleanupDebugSystem(this.debugSystem);

        // Clean up performance monitoring system
        cleanupPerformanceManager(this.performanceManager);

        // Clean up input management system
        cleanupInputManager(this.inputManager);

        // Clean up resize management system
        cleanupResizeManager(this.resizeManager);

        // Clean up Rive canvas manager (only if it exists)
        if (this.riveCanvasManager) {
            cleanupRiveCanvases(this.riveCanvasManager);
        }

        // Clean up HTML overlay manager
        cleanupHtmlOverlayManager(this.htmlOverlayManager);
    }


    /**
     * Updates the combined main content by combining Pixi and Rive content.
     * Only called when Rive is enabled.
     */
    private updateCombinedContent(): void {
        if (!this.riveCanvasManager || !this.mainCombine) return;
        // Ensure Rive canvas-based texture is up-to-date before composing
        updateRiveTextures(this.riveCanvasManager);
        // Update the combine context with current textures
        this.mainCombine.rtPixi = this.pixiGraphic.rtMainPixi;
        this.mainCombine.rtRive = this.riveCanvasManager.rtMainRive.getTexture();
        // Use the new combine function
        const riveState = getRiveState(this.riveCanvasManager);
        updateCombinedContent(this.app, this.mainCombine, this.usePixi, riveState.useRive, riveState.riveOnTop);
    }

    /**
     * Updates the combined shading content by combining Pixi shading container with Rive shading canvas.
     * Only called when Rive is enabled.
     */
    private updateShadingCombinedContent(): void {
        if (!this.riveCanvasManager || !this.shadingCombine) return;
        // Ensure Rive canvas-based texture is up-to-date before composing
        this.riveCanvasManager.rtShadingRive.updateTexture();
        // Update the combine context with current textures
        this.shadingCombine.rtPixi = this.pixiGraphic.rtShadingPixi;
        this.shadingCombine.rtRive = this.riveCanvasManager.rtShadingRive.getTexture();
        // Use the new combine function
        const riveState = getRiveState(this.riveCanvasManager);
        updateCombinedContent(this.app, this.shadingCombine, this.usePixi, riveState.useRive, riveState.riveOnTop);
    }

    /**
     * Updates the combined blurmap content by combining Pixi blurmap container with Rive blurmap canvas.
     * Only called when Rive is enabled.
     */
    private updateBlurMapCombinedContent(): void {
        if (!this.riveCanvasManager || !this.blurMapCombine) return;
        // Ensure Rive canvas-based texture is up-to-date before composing
        this.riveCanvasManager.rtBlurMapRive.updateTexture();
        // Get the Pixi blurmap texture from the Pixi graphic context (not pipeline)
        const pixiBlurMapTexture = this.pixiGraphic.rtBlurMapPixi;
        // Update the combine context with current textures
        this.blurMapCombine.rtPixi = pixiBlurMapTexture;
        this.blurMapCombine.rtRive = this.riveCanvasManager.rtBlurMapRive.getTexture();
        // Use the new combine function
        const riveState = getRiveState(this.riveCanvasManager);
        updateCombinedContent(this.app, this.blurMapCombine, this.usePixi, riveState.useRive, riveState.riveOnTop);
    }

    /**
     * Updates scene mouse tracking by calling scene-specific update functions.
     */
    private updateSceneMouseTracking(): void {
        // Get the scene container and call its mouse tracking update if it exists
        const sceneContainer = this.pixiGraphic.sceneContainer;
        if (sceneContainer && sceneContainer.updateBlurMapPosition) {
            sceneContainer.updateBlurMapPosition();
        }
    }

    /**
     * Generic parameter updater for one or more passes.
     * Examples:
     *  - updateParams('blob', { blurRadius: 10 })
     *  - updateParams(['blob','wobble'], { blurQuality: 2 })
     *  - updateParams({ blob: { blurRadius: 10 }, blurred: { blurStrength: 50 } })
     */
    public updateParams(pass: string | string[], params: Record<string, any>): void;
    public updateParams(batch: Record<string, Record<string, any>>): void;
    public updateParams(arg1: any, arg2?: any): void {
        if (!this.pipeline) return;

        const updates: Array<{ pass: string; params: Record<string, any> }> = [];

        if (typeof arg1 === 'string') {
            updates.push({ pass: arg1, params: arg2 || {} });
        } else if (Array.isArray(arg1)) {
            for (const p of arg1) {
                updates.push({ pass: p, params: arg2 || {} });
            }
        } else if (arg1 && typeof arg1 === 'object') {
            for (const key of Object.keys(arg1)) {
                updates.push({ pass: key, params: arg1[key] || {} });
            }
        }

        for (const u of updates) {
            const handle = (this.pipeline as any).getPassHandle?.(u.pass) as any;
            if (handle && typeof handle.setParams === 'function') {
                try {
                    handle.setParams(u.params);
                } catch (e) {
                    console.warn(`⚠️ Failed to set params for pass "${u.pass}"`, e);
                }
            } else {
                // It's valid for some passes (e.g., composite) to not expose setParams
                console.warn(`❌ Pass handle or setParams not available for "${u.pass}"`);
            }
        }
    }

    /**
     * Updates blob pass parameters in real time.
     */
    public updateBlobParams(params: { blurRadius?: number; blurQuality?: number; matteThreshold?: number; matteFeather?: number }): void {
        this.updateParams('blob', params);
    }

    /**
     * Updates shading post parameters in real time.
     */
    public updateShadingParams(params: { blurRadius?: number; backgroundColor?: number; blurQuality?: number; displacementScale?: number; displacementRadius?: number; displacementFbmOctaves?: number; blurBeforeWarp?: boolean; useCloudBackground?: boolean; cloudColors?: number[]; cloudScale?: number; cloudContrast?: number; cloudWarpStrength?: number; cloudOctaves?: number; cloudSpeed?: number; cloudOffsetX?: number; cloudOffsetY?: number; }): void {
        this.updateParams('shadingPost', params as any);
    }

    /**
     * Updates blur map post parameters in real time.
     */
    public updateBlurMapParams(params: { blurRadius?: number; blurQuality?: number }): void {
        this.updateParams('blurMapPost', params);
    }

    /**
     * Updates wobble pass parameters in real time.
     */
    public updateWobbleParams(params: { strengthPx?: number; scale?: number; fps?: number }): void {
        this.updateParams('wobble', params);
    }

    /**
     * Updates blurred pass parameters in real time.
     */
    public updateBlurredParams(params: { blurStrength?: number; blurQuality?: number; noiseGrain?: number; grainSize?: number; grainFPS?: number }): void {
        this.updateParams('blurred', params);
    }

    /**
     * Updates composite pass parameters in real time.
     */
    public updateCompositeParams(params: { tileSizePx?: number; overlayStrength?: number; baseMidLift?: number; backgroundColor?: number; debugOverlayOnly?: boolean; FPS?: number }): void {
        this.updateParams('composite', params);
    }

    /**
     * Updates animation stage for all Rive canvases and Pixi containers.
     * This is the main control method for scene-level animation state.
     */
    public setAnimationStage(stage: number): void {
        // Update all Rive canvases (only if Rive is enabled)
        if (this.riveCanvasManager) {
            setRiveAnimationStageAll(this.riveCanvasManager, stage);
        }

        // Store the current animation stage for Pixi containers to access
        this.currentAnimationStage = stage;

        // Notify Pixi containers if they have animation stage handlers
        this.notifyAnimationStageChange(stage);
    }

    /**
     * Gets the current animation stage.
     */
    public getAnimationStage(): number {
        return this.currentAnimationStage;
    }

    /**
     * Notifies Pixi containers about animation stage changes.
     * Containers can implement updateAnimationStage method to respond to changes.
     */
    private notifyAnimationStageChange(stage: number): void {
        const sceneContainer = this.pixiGraphic.sceneContainer;
        if (sceneContainer && sceneContainer.updateAnimationStage) {
            sceneContainer.updateAnimationStage(stage);
        }
    }

    /**
     * Enables audio for all Rive canvases.
     * This can be called manually or will be triggered automatically on first user interaction.
     * Only works if Rive is enabled.
     */
    public enableAudio(): void {
        if (this.riveCanvasManager) {
            enableRiveAudio(this.riveCanvasManager);
        }
    }

    /**
     * Gets the current audio status for all Rive canvases.
     * Returns false for all if Rive is not enabled.
     */
    public getAudioStatus(): { main: boolean; shading: boolean; blurMap: boolean; overlay?: boolean } {
        if (this.riveCanvasManager) {
            return getRiveAudioStatus(this.riveCanvasManager);
        }
        return { main: false, shading: false, blurMap: false, overlay: false };
    }

    /**
     * Gets the overlay container for adding overlay content directly.
     * This container is rendered at the top z-index and does not go through render textures.
     */
    public getOverlayContainer(): PIXI.Container | undefined {
        return this.pixiGraphic.overlayContainer;
    }

    /**
     * Gets the HTML overlay manager for adding full-resolution HTML/CSS overlays.
     * Use this for crisp text and UI elements while keeping Pixi rendering at capped resolution.
     */
    public getHtmlOverlayManager(): HtmlOverlayManagerContext {
        return this.htmlOverlayManager;
    }

    /**
     * Gets the final composite render texture for pixel sampling.
     * Returns undefined if the pipeline hasn't been initialized yet.
     */
    public getCompositeTexture(): PIXI.RenderTexture | undefined {
        return this.pipeline?.getResource('rtComposite');
    }

    /**
     * Gets the current scene configuration.
     * This is used by development tools like slider controls to sync with current values.
     */
    public getSceneConfig(): SceneConfig {
        // Return the current configuration used by this engine instance
        // This includes any runtime parameter updates that have been applied
        return {
            // Use stored config values for static properties
            riveFileUrl: this.sceneConfig.riveFileUrl,
            overlayImageUrl: this.sceneConfig.overlayImageUrl,

            // Rendering scales
            scaleRiveMain: this.sceneConfig.scaleRiveMain,
            scaleRiveShading: this.sceneConfig.scaleRiveShading,
            scaleRiveBlurMap: this.sceneConfig.scaleRiveBlurMap,
            scaleBlob: this.sceneConfig.scaleBlob,
            scaleBlurred: this.sceneConfig.scaleBlurred,
            scaleBlurMapPixi: this.sceneConfig.scaleBlurMapPixi,

            // Layer control flags
            enableRive: this.enableRive,
            useRive: this.riveCanvasManager ? getRiveState(this.riveCanvasManager).useRive : false,
            usePixi: this.usePixi,
            riveOnTop: this.riveCanvasManager ? getRiveState(this.riveCanvasManager).riveOnTop : false,

            // Animation stage
            animationStage: this.currentAnimationStage,

            // PIXI Application settings
            backgroundColor: this.app.renderer.background?.color || this.sceneConfig.backgroundColor,
            powerPreference: this.sceneConfig.powerPreference,

            // Get current parameter values from the pipeline passes
            // These will reflect any runtime updates made via slider controls
            ...this.getCurrentPipelineParams(),
        } as SceneConfig;
    }

    /**
     * Gets current parameter values from all pipeline passes.
     * This ensures sliders reflect the actual current values, not just defaults.
     */
    private getCurrentPipelineParams(): Partial<SceneConfig> {
        const params: Partial<SceneConfig> = {};

        if (!this.pipeline) return params;

        // Get blob pass parameters
        const blobHandle = (this.pipeline as any).getPassHandle?.('blob');
        if (blobHandle && typeof blobHandle.getParams === 'function') {
            const blobParams = blobHandle.getParams();
            if (blobParams) {
                params.blobBlurRadius = blobParams.blurRadius;
                params.blobBlurQuality = blobParams.blurQuality;
                params.blobMatteThreshold = blobParams.matteThreshold;
                params.blobMatteFeather = blobParams.matteFeather;
            }
        }

        // Get shading pass parameters
        const shadingHandle = (this.pipeline as any).getPassHandle?.('shadingPost');
        if (shadingHandle && typeof shadingHandle.getParams === 'function') {
            const shadingParams = shadingHandle.getParams();
            if (shadingParams) {
                params.shadingBlurRadius = shadingParams.blurRadius;
                params.shadingBlurQuality = shadingParams.blurQuality;
                params.shadingBackgroundColor = shadingParams.backgroundColor;
                params.shadingDisplacementScale = shadingParams.displacementScale;
                params.shadingDisplacementRadius = shadingParams.displacementRadius;
                params.shadingDisplacementFbmOctaves = shadingParams.displacementFbmOctaves;
                params.shadingBlurBeforeWarp = shadingParams.blurBeforeWarp;
                params.shadingUseCloudBackground = shadingParams.useCloudBackground;
                params.shadingCloudColors = shadingParams.cloudColors;
                params.shadingCloudScale = shadingParams.cloudScale;
                params.shadingCloudContrast = shadingParams.cloudContrast;
                params.shadingCloudWarpStrength = shadingParams.cloudWarpStrength;
                params.shadingCloudOctaves = shadingParams.cloudOctaves;
                params.shadingCloudSpeed = shadingParams.cloudSpeed;
                params.shadingCloudOffsetX = shadingParams.cloudOffsetX;
                params.shadingCloudOffsetY = shadingParams.cloudOffsetY;
            }
        }

        // Get blur map pass parameters
        const blurMapHandle = (this.pipeline as any).getPassHandle?.('blurMapPost');
        if (blurMapHandle && typeof blurMapHandle.getParams === 'function') {
            const blurMapParams = blurMapHandle.getParams();
            if (blurMapParams) {
                params.blurMapBlurRadius = blurMapParams.blurRadius;
                params.blurMapBlurQuality = blurMapParams.blurQuality;
            }
        }

        // Get wobble pass parameters
        const wobbleHandle = (this.pipeline as any).getPassHandle?.('wobble');
        if (wobbleHandle && typeof wobbleHandle.getParams === 'function') {
            const wobbleParams = wobbleHandle.getParams();
            if (wobbleParams) {
                params.wobbleStrengthPx = wobbleParams.strengthPx;
                params.wobbleScale = wobbleParams.scale;
                params.wobbleFPS = wobbleParams.fps;
            }
        }

        // Get blurred pass parameters
        const blurredHandle = (this.pipeline as any).getPassHandle?.('blurred');
        if (blurredHandle && typeof blurredHandle.getParams === 'function') {
            const blurredParams = blurredHandle.getParams();
            if (blurredParams) {
                params.blurredStrength = blurredParams.blurStrength;
                params.blurredQuality = blurredParams.blurQuality;
                params.blurredNoiseGrain = blurredParams.noiseGrain;
                params.blurredGrainSize = blurredParams.grainSize;
                params.blurredGrainFPS = blurredParams.grainFPS;
            }
        }

        // Get composite pass parameters
        const compositeHandle = (this.pipeline as any).getPassHandle?.('composite');
        if (compositeHandle && typeof compositeHandle.getParams === 'function') {
            const compositeParams = compositeHandle.getParams();
            if (compositeParams) {
                params.compositeTileSizePx = compositeParams.tileSizePx;
                params.compositeOverlayStrength = compositeParams.overlayStrength;
                params.compositeBaseMidLift = compositeParams.baseMidLift;
                params.compositeBackgroundColor = compositeParams.backgroundColor;
                params.compositeDebugOverlayOnly = compositeParams.debugOverlayOnly;
                params.compositeFps = compositeParams.FPS;
            }
        }

        return params;
    }
}

// Dev auto-run is handled by landingPageScene.ts

export function mountPixiRive(container: HTMLElement, maxRenderDimension?: number, sceneConfig?: Partial<SceneConfig>): Engine {
    return new Engine(container, maxRenderDimension, sceneConfig);
}
