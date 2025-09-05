import * as PIXI from 'pixi.js';
import { RenderPipeline, createBlobAdapter, createBlurredAdapter, createShadingPostAdapter, createCompositeAdapter, createWobbleAdapter } from './renderAdapters';
import type { ShadingPassContext } from '../rt/rtShading';
import { RiveCanvas } from './riveCanvas';
import { RtRive } from '../rt/rtRive';
// import { labelRenderTexture } from '../dev/renderTexturePerformanceMonitor';
import { getCappedSize, DEFAULT_MAX_RENDER_DIMENSION } from './resolution';
import type { SceneConfig } from './sceneConfig';

declare const __DEV__: boolean;
declare const __BUILD_TIME__: string;
declare const __BUILD_VERSION__: string;
declare const __GIT_COMMIT__: string;
declare const __VERCEL_ENV__: string;

// Simple utility function for labeling render textures (dev only)
function labelRenderTexture(renderTexture: PIXI.RenderTexture, label: string): void {
    if (__DEV__) {
        (renderTexture as any).label = label;
    }
}

// Default configuration for backward compatibility
const DEFAULT_RIVE_FILE_URL = 'https://confusion-lab-graphics.vercel.app/rive/confusion_lab_landing_page.riv';
const DEFAULT_OVERLAY_IMAGE_URL = 'https://confusion-lab-graphics.vercel.app/Seamless_01_CompBW.webp';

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
    private riveCanvasMain: RiveCanvas;
    private riveCanvasShading: RiveCanvas;
    private riveCanvasBlurMap: RiveCanvas;
    private rtMainRive: RtRive;
    private rtShadingRive: RtRive;
    private rtBlurMapRive: RtRive;
    private pipeline?: RenderPipeline;
    private isResizing: boolean = false;
    private debugTextures: { name: string; texture: PIXI.Texture }[] = [];
    private debugIndex: number = 0;
    private keydownHandler?: (e: KeyboardEvent) => void;
    private mouseX: number = 0;
    private mouseY: number = 0;
    private mouseUpdateScheduled: boolean = false;
    private debugSprite?: PIXI.Sprite;
    private useRive: boolean; // Flag to enable/disable Rive
    private usePixi: boolean; // Flag to enable/disable Pixi main container
    private riveOnTop: boolean; // Flag to control which is on top (true = Rive on top, false = Pixi on top)
    
    // Persistent sprites for combining content (performance optimized - no per-frame object creation)
    private riveSprite: PIXI.Sprite;
    private pixiSprite: PIXI.Sprite;
    private combinedContainer: PIXI.Container;
    private combinedRenderTexture: PIXI.RenderTexture;
    
    // Combined textures for shading and blurmap (following same pattern as rtMain)
    private shadingRiveSprite: PIXI.Sprite;
    private shadingPixiSprite: PIXI.Sprite;
    private shadingCombinedContainer: PIXI.Container;
    private shadingCombinedRenderTexture: PIXI.RenderTexture;
    
    private blurMapRiveSprite: PIXI.Sprite;
    private blurMapPixiSprite: PIXI.Sprite;
    private blurMapCombinedContainer: PIXI.Container;
    private blurMapCombinedRenderTexture: PIXI.RenderTexture;
    // Unified scene-level Pixi content
    private sceneContainer?: PIXI.Container;
    private rtPixiMain?: PIXI.RenderTexture;
    private rtPixiShading?: PIXI.RenderTexture;
    private rtPixiBlurMapPixi?: PIXI.RenderTexture;
    private animationFrameId?: number;
    // Removed eventOverlay - using data binding instead
    private renderTextureMonitor?: any; // Type will be resolved dynamically in dev mode
    private finalOutputSprite?: PIXI.Sprite; // Production sprite to display final composite
    private maxRenderDimension: number;
    private resizeDebounceId: number | null = null;

    constructor(mountContainer?: HTMLElement, maxRenderDimension: number = DEFAULT_MAX_RENDER_DIMENSION, sceneConfig?: Partial<SceneConfig>) {
        console.log('🚀 Engine constructor called', { mountContainer, maxRenderDimension, __DEV__ });
        this.maxRenderDimension = maxRenderDimension;
        
        // Apply scene configuration with defaults
        const config = {
            riveFileUrl: DEFAULT_RIVE_FILE_URL,
            overlayImageUrl: DEFAULT_OVERLAY_IMAGE_URL,
            scaleRiveMain: 0.5,
            scaleRiveShading: 0.25,
            scaleRiveBlurMap: 0.25,
            scaleBlob: 0.5,
            scaleBlurred: 0.4,
            scaleBlurMapPixi: 1,
            useRive: true,
            usePixi: true,
            riveOnTop: true,
            backgroundColor: 0x00ff44,
            powerPreference: 'high-performance' as const,
            ...sceneConfig
        };
        
        // Set instance variables from config
        this.useRive = config.useRive;
        this.usePixi = config.usePixi;
        this.riveOnTop = config.riveOnTop;
        // Create the PIXI Application with consistent sizing and pixel density
        const capped = getCappedSize(window.innerWidth, window.innerHeight, this.maxRenderDimension);
        this.app = new PIXI.Application({
            width: capped.width,
            height: capped.height,
            backgroundColor: config.backgroundColor,
            resolution: 1, // Force pixel density to 1 for consistency
            autoDensity: false, // Disable auto density to maintain consistent sizing
            powerPreference: config.powerPreference,
        });

        // Use scale values from scene configuration
        const SCALE_RIVE_MAIN = config.scaleRiveMain;
        const SCALE_RIVE_SHADING = config.scaleRiveShading;
        const SCALE_RIVE_BLURMAP = config.scaleRiveBlurMap;
        const SCALE_BLOB = config.scaleBlob;
        const SCALE_BLURRED = config.scaleBlurred;
        const SCALE_BLURMAP_PIXI = config.scaleBlurMapPixi;

        // Initialize Rive canvases (explicit render scales)
        this.riveCanvasMain = new RiveCanvas('rive-canvas-main', 1, SCALE_RIVE_MAIN, this.maxRenderDimension, mountContainer, config.riveFileUrl);      // Pass 1: Main/Silhouette
        this.riveCanvasShading = new RiveCanvas('rive-canvas-shading', 2, SCALE_RIVE_SHADING, this.maxRenderDimension, mountContainer, config.riveFileUrl); // Pass 2: Shading (downscaled)
        this.riveCanvasBlurMap = new RiveCanvas('rive-canvas-blurmap', 3, SCALE_RIVE_BLURMAP, this.maxRenderDimension, mountContainer, config.riveFileUrl); // Pass 3: BlurMap (heavily downscaled)

        // Initialize Rive texture integrations with Pixi for different layers
        this.rtMainRive = new RtRive(this.app, this.riveCanvasMain);
        this.rtShadingRive = new RtRive(this.app, this.riveCanvasShading);
        this.rtBlurMapRive = new RtRive(this.app, this.riveCanvasBlurMap);

        // Prewarm to eliminate first-use spikes
        this.rtMainRive.prewarm();
        this.rtShadingRive.prewarm();
        this.rtBlurMapRive.prewarm();

        // Initialize persistent sprites and container for combining content
        this.combinedContainer = new PIXI.Container();
        this.riveSprite = new PIXI.Sprite();
        this.pixiSprite = new PIXI.Sprite();
        this.combinedContainer.addChild(this.pixiSprite, this.riveSprite);
        
        // Create the combined render texture with consistent dimensions from PIXI app
        this.combinedRenderTexture = PIXI.RenderTexture.create({
            width: this.app.renderer.width,
            height: this.app.renderer.height
        });
        labelRenderTexture(this.combinedRenderTexture, 'CombinedMain');

        // Initialize combined textures for shading (following same pattern as rtMain)
        this.shadingCombinedContainer = new PIXI.Container();
        this.shadingRiveSprite = new PIXI.Sprite();
        this.shadingPixiSprite = new PIXI.Sprite();
        this.shadingCombinedContainer.addChild(this.shadingPixiSprite, this.shadingRiveSprite);
        
        this.shadingCombinedRenderTexture = PIXI.RenderTexture.create({
            width: this.app.renderer.width,
            height: this.app.renderer.height
        });
        labelRenderTexture(this.shadingCombinedRenderTexture, 'CombinedShading');

        // Initialize combined textures for blurmap (following same pattern as rtMain)
        this.blurMapCombinedContainer = new PIXI.Container();
        this.blurMapRiveSprite = new PIXI.Sprite();
        this.blurMapPixiSprite = new PIXI.Sprite();
        this.blurMapCombinedContainer.addChild(this.blurMapPixiSprite, this.blurMapRiveSprite);
        
        this.blurMapCombinedRenderTexture = PIXI.RenderTexture.create({
            width: this.app.renderer.width,
            height: this.app.renderer.height
        });
        labelRenderTexture(this.blurMapCombinedRenderTexture, 'CombinedBlurMap');

        // Add the PIXI canvas to the container div
        const canvas = this.app.view as HTMLCanvasElement;
        canvas.id = 'pixi-canvas';
        const containerEl = mountContainer || document.getElementById('canvas-container');
        if (containerEl) {
            containerEl.appendChild(canvas);
        } else {
            document.body.appendChild(canvas); // Fallback
        }

        // Set CSS size to fill parent container while keeping internal resolution capped for performance
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.display = 'block';
        canvas.style.position = 'absolute';
        canvas.style.top = '0';
        canvas.style.left = '0';

        // Create integrated performance monitor (development only)
        if (__DEV__) {
            this.initializePerformanceMonitor();
        }

        // Handle resize events (debounced to avoid thrashing during interactive resize)
        this.handleResize();
        window.addEventListener('resize', () => this.onResize());

        // Setup mouse tracking
        this.setupMouseTracking();

        // Setup Rive canvas layering and event delegation
        this.setupRiveCanvasLayering();

        // Create unified scene-level Pixi container (per-scene)
        try {
            const createScene = (config.createScenePixiContainer as any);
            console.log('🎬 createScenePixiContainer type:', typeof createScene);
            console.log('🎬 createScenePixiContainer value:', createScene);
            if (typeof createScene === 'function') {
                console.log('🎬 Calling createScene function...');
                this.sceneContainer = createScene(this.app);
                console.log('🎬 Scene container created with', this.sceneContainer?.children.length || 0, 'children');
                if (this.sceneContainer && this.sceneContainer.children.length > 0) {
                    this.sceneContainer.children.forEach((child, i) => {
                        console.log(`🎬 Child ${i}: name="${(child as any).name}", visible=${child.visible}`);
                    });
                }
            } else {
                this.sceneContainer = new PIXI.Container();
                console.log('🎬 Empty scene container created (no createScenePixiContainer provided)');
            }
        } catch (error) {
            console.error('🎬 Error creating scene container:', error);
            this.sceneContainer = new PIXI.Container();
        }
        // Create per-layer Pixi render textures (main, shading, blurMapPixi)
        this.rtPixiMain = PIXI.RenderTexture.create({ width: this.app.renderer.width, height: this.app.renderer.height });
        this.rtPixiShading = PIXI.RenderTexture.create({ width: this.app.renderer.width, height: this.app.renderer.height });
        this.rtPixiBlurMapPixi = PIXI.RenderTexture.create({ width: this.app.renderer.width, height: this.app.renderer.height });

        // Build modular pipeline matching the original ordering
        this.pipeline = new RenderPipeline(this.app);
        
        // Pipeline reference will be set in initializePerformanceMonitor after async loading
        
        // Do initial render of scene container to populate Pixi render textures
        console.log('🎬 About to render scene to textures...');
        this.renderSceneToTextures();
        console.log('🎬 Scene rendered to textures');
        
        // Initialize the combined content and register with pipeline
        this.updateCombinedContent();
        this.pipeline.registerResource('rtMain', this.combinedRenderTexture);
        
        // Register combined textures for shading and blurmap (following same pattern as rtMain)
        this.updateShadingCombinedContent();
        this.updateBlurMapCombinedContent();
        this.pipeline.registerResource('rtShading', this.shadingCombinedRenderTexture);
        this.pipeline.registerResource('rtBlurMap', this.blurMapCombinedRenderTexture);
        // Register Pixi blurmap source texture produced by the scene
        if (this.rtPixiBlurMapPixi) {
            this.pipeline.registerResource('rtBlurMapPixi', this.rtPixiBlurMapPixi);
        }
        
        // Note: Individual Rive render textures are no longer registered for debugging
        // Only the combined versions (Pixi + Rive) are used for cleaner debugging

        // Passes: shading blur (in-place on rtShading)
        const shadingPost = createShadingPostAdapter('shadingPost', 'rtShading', {
            blurStrength: config.shadingBlurStrength,
            backgroundColor: config.shadingBackgroundColor,
            blurQuality: config.shadingBlurQuality,
        });
        this.pipeline.addPass(shadingPost);
        // Blob from rtMain -> rtBlob
        const blobPass = createBlobAdapter('blob', 'rtMain', 'rtBlob', SCALE_BLOB, {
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
            speed: config.wobbleSpeed,
        });
        this.pipeline.addPass(wobblePass);
        // Progressive blur: rtWobble x rtBlurMap -> rtBlurred
        const blurredPass = createBlurredAdapter('blurred', 'rtWobble', 'rtBlurMap', 'rtBlurred', SCALE_BLURRED, {
            blurStrength: config.blurredStrength,
            blurQuality: config.blurredQuality,
            noiseGrain: config.blurredNoiseGrain,
        });
        this.pipeline.addPass(blurredPass);
        // Composite: rtShading x rtBlurred -> rtComposite
        const compositePass = createCompositeAdapter('composite', 'rtShading', 'rtBlurred', 'rtComposite', config.overlayImageUrl, {
            tileSizePx: config.compositeTileSizePx,
            overlayStrength: config.compositeOverlayStrength,
            baseMidLift: config.compositeBaseMidLift,
            backgroundColor: config.compositeBackgroundColor,
            debugOverlayOnly: config.compositeDebugOverlayOnly,
            fps: config.compositeFps,
        });
        this.pipeline.addPass(compositePass);

        // Initialize all passes once
        this.pipeline.createAll();

        // Setup debug texture cycling (development only)
        if (__DEV__) {
            this.debugIndex = 0;
            // Stage a dedicated debug sprite
            this.debugSprite = new PIXI.Sprite();
            this.debugSprite.x = 0;
            this.debugSprite.y = 0;
            this.app.stage.addChild(this.debugSprite);
            this.refreshDebugTextures();
        } else {
            // Production mode: Create sprite to display final composite output
            this.finalOutputSprite = new PIXI.Sprite();
            this.finalOutputSprite.x = 0;
            this.finalOutputSprite.y = 0;
            this.app.stage.addChild(this.finalOutputSprite);
            console.log('🎭 Production output sprite created');
        }
        if (__DEV__) {
            this.keydownHandler = (e: KeyboardEvent) => {
                if (this.debugTextures.length === 0) return;
                
                // Debug texture cycling
                if (e.key === 'ArrowRight') {
                    this.debugIndex = (this.debugIndex + 1) % this.debugTextures.length;
                    const selected = this.debugTextures[this.debugIndex];
                    if (this.debugSprite) {
                        const base = selected && selected.texture ? selected.texture.baseTexture : null;
                        if (selected && selected.texture && base && base.valid && base.width > 0 && base.height > 0) {
                            this.debugSprite.texture = selected.texture;
                            this.debugSprite.width = this.app.renderer.width;
                            this.debugSprite.height = this.app.renderer.height;
                            base.scaleMode = PIXI.SCALE_MODES.LINEAR;
                            this.debugSprite.visible = true;
                        } else {
                            this.debugSprite.texture = PIXI.Texture.EMPTY;
                            this.debugSprite.visible = false;
                        }
                    }
                    console.log(`Debug view: ${selected.name} (${this.debugIndex + 1}/${this.debugTextures.length})`);
                } else if (e.key === 'ArrowLeft') {
                    this.debugIndex = (this.debugIndex - 1 + this.debugTextures.length) % this.debugTextures.length;
                    const selected = this.debugTextures[this.debugIndex];
                    if (this.debugSprite) {
                        const base = selected && selected.texture ? selected.texture.baseTexture : null;
                        if (selected && selected.texture && base && base.valid && base.width > 0 && base.height > 0) {
                            this.debugSprite.texture = selected.texture;
                            this.debugSprite.width = this.app.renderer.width;
                            this.debugSprite.height = this.app.renderer.height;
                            base.scaleMode = PIXI.SCALE_MODES.LINEAR;
                            this.debugSprite.visible = true;
                        } else {
                            this.debugSprite.texture = PIXI.Texture.EMPTY;
                            this.debugSprite.visible = false;
                        }
                    }
                    console.log(`Debug view: ${selected.name} (${this.debugIndex + 1}/${this.debugTextures.length})`);
                }
                // Toggle Rive on/off
                else if (e.key === 'r' || e.key === 'R') {
                    this.useRive = !this.useRive;
                    console.log(`Rive ${this.useRive ? 'enabled' : 'disabled'}`);
                    this.updateCombinedContent();
                }
                // Toggle Pixi on/off
                else if (e.key === 'p' || e.key === 'P') {
                    this.usePixi = !this.usePixi;
                    console.log(`Pixi ${this.usePixi ? 'enabled' : 'disabled'}`);
                    this.updateCombinedContent();
                }
                // Toggle which is on top
                else if (e.key === 't' || e.key === 'T') {
                    this.riveOnTop = !this.riveOnTop;
                    console.log(`Rive is now ${this.riveOnTop ? 'on top' : 'on bottom'}`);
                    this.updateCombinedContent();
                }
                // Show current state
                else if (e.key === 's' || e.key === 'S') {
                    console.log(`Current state: Rive=${this.useRive}, Pixi=${this.usePixi}, RiveOnTop=${this.riveOnTop}`);
                }
                // Performance monitoring shortcuts (development only)
                else if (e.key === '1') {
                    this.renderTextureMonitor?.logPerformanceReport();
                } else if (e.key === '2') {
                    this.renderTextureMonitor?.clear();
                    console.log('Performance data cleared');
                } else if (e.key === '3') {
                    if (this.renderTextureMonitor) {
                        const stats = this.renderTextureMonitor.getStatistics();
                        const newState = stats.totalCalls === 0; // If no calls yet, enable it
                        this.renderTextureMonitor.setEnabled(newState);
                        console.log(`Performance monitoring ${newState ? 'enabled' : 'disabled'}`);
                    }
                } else if (e.key === '4') {
                    if (this.renderTextureMonitor) {
                        const isVisible = this.renderTextureMonitor.getStatistics().totalCalls > 0; // Simple check
                        this.renderTextureMonitor.setOverlayVisible(!isVisible);
                        console.log(`Performance overlay ${!isVisible ? 'shown' : 'hidden'}`);
                    }
                }
            };
            document.addEventListener('keydown', this.keydownHandler);
        }

        // Handle page unload for cleanup
        window.addEventListener('beforeunload', () => this.cleanup());

        if (__DEV__) {
            // Log initial state
            console.log('🎮 Game initialized with performance monitoring');
            console.log(`📐 Renderer size: ${this.app.renderer.width}x${this.app.renderer.height} (max: ${this.maxRenderDimension})`);
            console.log(`🖥️ Window size: ${window.innerWidth}x${window.innerHeight}`);
            console.log('📊 Performance shortcuts:');
            console.log('  1 - Detailed performance report');
            console.log('  2 - Monitor performance report');
            console.log('  3 - Toggle profiling on/off');
            console.log('  4 - Clear performance data');
            console.log('  5 - Render texture performance report');
            console.log('  6 - Toggle render texture monitoring');
            console.log('  7 - Toggle render texture overlay visibility');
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
            console.log(`  - Combined Main: ${this.combinedRenderTexture.width}x${this.combinedRenderTexture.height}`);
            console.log(`  - Combined Shading: ${this.shadingCombinedRenderTexture.width}x${this.shadingCombinedRenderTexture.height}`);
            console.log(`  - Combined BlurMap: ${this.blurMapCombinedRenderTexture.width}x${this.blurMapCombinedRenderTexture.height}`);

            // Optional production diagnostics via URL param ?debug=1
            try {
                const params = new URLSearchParams(window.location.search);
                const debugEnabled = params.has('debug');
                if (debugEnabled) {
                    console.log('[debug] Production diagnostics enabled');
                    // Periodically report resource validity to catch when a texture turns transparent/invalid
                    let tick = 0;
                    const logEvery = 60; // roughly once per second at 60fps
                    const diag = () => {
                        tick++;
                        if (tick % logEvery === 0) {
                            const getInfo = (tex: PIXI.RenderTexture | PIXI.Texture | undefined) => {
                                if (!tex) return 'none';
                                const t: any = tex;
                                const base = t.baseTexture || (t.texture ? t.texture.baseTexture : undefined);
                                const valid = !!(base && base.valid && base.width > 0 && base.height > 0);
                                return `${valid ? 'valid' : 'invalid'} ${base ? base.width : 0}x${base ? base.height : 0}`;
                            };
                            const rp = this.pipeline;
                            const res = rp ? {
                                rtMain: rp.getResource('rtMain'),
                                rtShading: rp.getResource('rtShading'),
                                rtBlob: rp.getResource('rtBlob'),
                                rtWobble: rp.getResource('rtWobble'),
                                rtBlurMap: rp.getResource('rtBlurMap'),
                                rtBlurMapPixi: rp.getResource('rtBlurMapPixi'),
                                rtBlurred: rp.getResource('rtBlurred'),
                                rtComposite: rp.getResource('rtComposite'),
                            } : undefined;
                            console.log('[debug] RT status', {
                                combinedMain: getInfo(this.combinedRenderTexture),
                                combinedShading: getInfo(this.shadingCombinedRenderTexture),
                                combinedBlurMap: getInfo(this.blurMapCombinedRenderTexture),
                                pipeline: res ? {
                                    rtMain: getInfo(res.rtMain),
                                    rtShading: getInfo(res.rtShading),
                                    rtBlob: getInfo(res.rtBlob),
                                    rtWobble: getInfo(res.rtWobble),
                                    rtBlurMap: getInfo(res.rtBlurMap),
                                    rtBlurMapPixi: getInfo(res.rtBlurMapPixi),
                                    rtBlurred: getInfo(res.rtBlurred),
                                    rtComposite: getInfo(res.rtComposite),
                                } : 'no pipeline',
                            });
                        }
                        requestAnimationFrame(diag);
                    };
                    requestAnimationFrame(diag);
                }
            } catch {}
        }

        // Start unified animation loop for scene + pipeline
        this.startAnimationLoop();
    }

    private renderSceneToTextures(): void {
        if (!this.sceneContainer) {
            console.log('🎬 No scene container to render');
            return;
        }
        
        console.log('🎬 Scene container has', this.sceneContainer.children.length, 'children');
        
        const renderSceneLayer = (tag: string, target: PIXI.RenderTexture | undefined) => {
            if (!this.sceneContainer || !target) {
                console.log(`🎬 Cannot render ${tag}: container=${!!this.sceneContainer}, target=${!!target}`);
                return;
            }
            const children = this.sceneContainer.children as PIXI.DisplayObject[];
            const prev: boolean[] = [];
            let found = false;
            for (let i = 0; i < children.length; i++) {
                const child = children[i] as any;
                prev[i] = child.visible !== false;
                const n: string = typeof child.name === 'string' ? child.name : '';
                console.log(`🎬 Child ${i}: name="${n}", tag="${tag}", match=${n === tag}`);
                if (n === tag) found = true;
                child.visible = (n === tag);
            }
            if (found) {
                this.app.renderer.render(this.sceneContainer, { renderTexture: target, clear: true });
                console.log(`🎬 Rendered ${tag} layer to texture (${target.width}x${target.height})`);
            } else {
                console.log(`🎬 No ${tag} layer found in scene container`);
            }
            for (let i = 0; i < children.length; i++) {
                const child = children[i] as any;
                child.visible = prev[i];
            }
        };
        
        // Render scene-provided layers
        renderSceneLayer('main', this.rtPixiMain);
        renderSceneLayer('shading', this.rtPixiShading);
        renderSceneLayer('blurMap', this.rtPixiBlurMapPixi);
    }

    private startAnimationLoop(): void {
        const tick = () => {
            if (this.isResizing) {
                this.animationFrameId = requestAnimationFrame(tick);
                return;
            }
            // Render scene-provided layers
            this.renderSceneToTextures();
            // Update combined content
            this.updateCombinedContent();
            this.updateShadingCombinedContent();
            this.updateBlurMapCombinedContent();
            // Execute post-process pipeline in order
            if (this.pipeline) {
                this.pipeline.renderAll();
            }
            // Update production output sprite with final composite
            if (!__DEV__ && this.finalOutputSprite && this.pipeline) {
                const compositeTexture = this.pipeline.getResource('rtComposite');
                if (compositeTexture) {
                    this.finalOutputSprite.texture = compositeTexture;
                }
            }
            this.animationFrameId = requestAnimationFrame(tick);
        };
        this.animationFrameId = requestAnimationFrame(tick);
    }

    private async initializePerformanceMonitor(): Promise<void> {
        if (!__DEV__) return;
        
        try {
            const { RenderTexturePerformanceMonitor } = await import('../dev/renderTexturePerformanceMonitor');
            this.renderTextureMonitor = new RenderTexturePerformanceMonitor(this.app.renderer as PIXI.Renderer);
            
            // Set the pipeline reference after initialization
            if (this.pipeline) {
                this.renderTextureMonitor.setPipeline(this.pipeline);
            }
        } catch (error) {
            console.warn('Failed to load performance monitor:', error);
        }
    }

    private onResize(): void {
        // Mark as resizing immediately so per-frame work can early-out
        this.isResizing = true;
        if (this.resizeDebounceId !== null) {
            clearTimeout(this.resizeDebounceId);
        }
        // Coalesce multiple resize events into a single heavy resize
        this.resizeDebounceId = window.setTimeout(() => {
            this.resizeDebounceId = null;
            this.handleResize();
        }, 200);
    }

    private setupRiveCanvasLayering(): void {
        // Z-index is now managed by CSS for consistent layering
        // No need for event delegation overlay anymore - using data binding instead
    }

    private setupMouseTracking(): void {
        // Track mouse position and update Rive canvases via data binding.
        // Throttle updates to once per animation frame to reduce workload.
        document.addEventListener('mousemove', (e) => {
            this.mouseX = e.clientX;
            this.mouseY = e.clientY;

            if (!this.mouseUpdateScheduled) {
                this.mouseUpdateScheduled = true;
                requestAnimationFrame(() => {
                    this.mouseUpdateScheduled = false;
                    this.updateRiveMousePositions();
                });
            }
        });

        // Initialize mouse position to center of screen
        this.mouseX = window.innerWidth / 2;
        this.mouseY = window.innerHeight / 2;

        // Set initial mouse position in Rive canvases
        this.updateRiveMousePositions();
    }

    private updateRiveMousePositions(): void {
        // Update mouse position in all Rive canvases via data binding
        // Use normalized coordinates (0-1 range) for better Rive animation control
        this.riveCanvasMain.updateMousePosition(this.mouseX, this.mouseY, true);
        this.riveCanvasShading.updateMousePosition(this.mouseX, this.mouseY, true);
        this.riveCanvasBlurMap.updateMousePosition(this.mouseX, this.mouseY, true);
    }

    private cssToRenderer(cssX: number, cssY: number): { x: number; y: number } {
        const canvas = this.app.view as HTMLCanvasElement;
        const rect = canvas.getBoundingClientRect();
        const scaleX = this.app.renderer.width / rect.width;
        const scaleY = this.app.renderer.height / rect.height;
        const x = (cssX - rect.left) * scaleX;
        const y = (cssY - rect.top) * scaleY;
        return { x, y };
    }

    private handleResize(): void {
        // Pause Rive during heavy resize work
        this.riveCanvasMain.pause();
        this.riveCanvasShading.pause();
        this.riveCanvasBlurMap.pause();

        // Update the renderer size to match the viewport
        this.isResizing = true;
        const capped = getCappedSize(window.innerWidth, window.innerHeight, this.maxRenderDimension);
        this.app.renderer.resize(capped.width, capped.height);
        
        // Update CSS canvas size to fill parent container
        const canvas = this.app.view as HTMLCanvasElement;
        canvas.style.width = '100%';
        canvas.style.height = '100%';

        // Temporarily hide debug sprite to avoid rendering a destroyed texture during resize
        const shouldRestoreVisibility = !!this.debugSprite && this.debugSprite.visible;
        if (this.debugSprite) {
            this.debugSprite.visible = false;
        }

        // Resize the combined render texture with consistent dimensions
        this.combinedRenderTexture.destroy(true);
        this.combinedRenderTexture = PIXI.RenderTexture.create({
            width: this.app.renderer.width,
            height: this.app.renderer.height
        });
        labelRenderTexture(this.combinedRenderTexture, 'CombinedMain');

        // Resize the combined shading render texture
        this.shadingCombinedRenderTexture.destroy(true);
        this.shadingCombinedRenderTexture = PIXI.RenderTexture.create({
            width: this.app.renderer.width,
            height: this.app.renderer.height
        });
        labelRenderTexture(this.shadingCombinedRenderTexture, 'CombinedShading');

        // Resize the combined blurmap render texture
        this.blurMapCombinedRenderTexture.destroy(true);
        this.blurMapCombinedRenderTexture = PIXI.RenderTexture.create({
            width: this.app.renderer.width,
            height: this.app.renderer.height
        });
        labelRenderTexture(this.blurMapCombinedRenderTexture, 'CombinedBlurMap');

        // Event overlay removed - using data binding instead

        // Resize unified scene render targets
        if (this.rtPixiMain) {
            this.rtPixiMain.destroy(true);
            this.rtPixiMain = PIXI.RenderTexture.create({ width: this.app.renderer.width, height: this.app.renderer.height });
        }
        if (this.rtPixiShading) {
            this.rtPixiShading.destroy(true);
            this.rtPixiShading = PIXI.RenderTexture.create({ width: this.app.renderer.width, height: this.app.renderer.height });
        }
        if (this.rtPixiBlurMapPixi) {
            this.rtPixiBlurMapPixi.destroy(true);
            this.rtPixiBlurMapPixi = PIXI.RenderTexture.create({ width: this.app.renderer.width, height: this.app.renderer.height });
        }

        // Ensure Rive render targets stay in sync with new renderer dimensions
        this.rtMainRive.resize();
        this.rtShadingRive.resize();
        this.rtBlurMapRive.resize();

        // Update pipeline resource keys to point to resized textures
        if (this.pipeline) {
            // Register resized render textures so pipeline passes reference valid data
            this.pipeline.registerResource('rtMain', this.combinedRenderTexture);
            this.pipeline.registerResource('rtShading', this.shadingCombinedRenderTexture);
            this.pipeline.registerResource('rtBlurMap', this.blurMapCombinedRenderTexture);
            if (this.rtPixiBlurMapPixi) {
                this.pipeline.registerResource('rtBlurMapPixi', this.rtPixiBlurMapPixi);
            }

            // Note: Individual Rive render textures are no longer registered for debugging
            // Only the combined versions (Pixi + Rive) are used for cleaner debugging

            // Ensure shading pass uses the new shading texture
            const shadingCtx = this.pipeline.getPassContext<ShadingPassContext>('shadingPost');
            if (shadingCtx) {
                shadingCtx.rtShading = this.shadingCombinedRenderTexture;
                shadingCtx.sourceSprite.texture = this.shadingCombinedRenderTexture;
            }

            // Resize downstream passes
            this.pipeline.resizeAll();

            // Re-render containers and update combined textures
            this.updateCombinedContent();
            this.updateShadingCombinedContent();
            this.updateBlurMapCombinedContent();

            // Run the pipeline once with the refreshed resources
            if (this.pipeline) {
                this.pipeline.renderAll();
            }
        }

        // Refresh debug textures to use resized render textures (development only)
        if (__DEV__) {
            const currentDebugIndex = this.debugIndex;
            this.refreshDebugTextures();
            // Restore the user's debug selection after refresh
            this.debugIndex = Math.min(currentDebugIndex, this.debugTextures.length - 1);
            if (this.debugTextures.length > 0) {
                const selected = this.debugTextures[this.debugIndex];
                if (this.debugSprite) {
                    const base = selected && selected.texture ? selected.texture.baseTexture : null;
                    if (selected && selected.texture && base && base.valid && base.width > 0 && base.height > 0) {
                        this.debugSprite.texture = selected.texture;
                        this.debugSprite.width = this.app.renderer.width;
                        this.debugSprite.height = this.app.renderer.height;
                        base.scaleMode = PIXI.SCALE_MODES.LINEAR;
                        this.debugSprite.visible = true;
                    } else {
                        this.debugSprite.texture = PIXI.Texture.EMPTY;
                        this.debugSprite.visible = false;
                    }
                }
            }
        }

        // Restore sprite visibility after textures are valid (development only)
        if (__DEV__ && this.debugSprite && shouldRestoreVisibility) {
            this.debugSprite.visible = true;
        }
        // Proactively free unused GPU resources and reset GL state (helps Safari)
        try {
            const r: any = (this.app.renderer as any);
            if (r && r.textureGC && typeof r.textureGC.run === 'function') {
                r.textureGC.run();
            }
            if (r && typeof r.reset === 'function') {
                r.reset();
            }
        } catch {}

        this.isResizing = false;
        // Recalculate mouse remapping after all sizes/textures are updated
        this.updateRiveMousePositions();

        // Warm-up one frame after resize and resume Rive playback
        requestAnimationFrame(() => {
            try {
                this.updateCombinedContent();
                this.updateShadingCombinedContent();
                this.updateBlurMapCombinedContent();
                if (this.pipeline) this.pipeline.renderAll();
            } finally {
                this.riveCanvasMain.resume();
                this.riveCanvasShading.resume();
                this.riveCanvasBlurMap.resume();
            }
        });
    }

    private cleanup(): void {
        if (this.animationFrameId) cancelAnimationFrame(this.animationFrameId);
        if (this.pipeline) {
            this.pipeline.cleanupAll();
        }
        if (this.keydownHandler) {
            document.removeEventListener('keydown', this.keydownHandler);
        }
        
        // Clean up persistent sprites and container
        this.combinedContainer.destroy({ children: true });
        this.combinedRenderTexture.destroy(true);
        
        // Clean up combined textures for shading and blurmap
        this.shadingCombinedContainer.destroy({ children: true });
        this.shadingCombinedRenderTexture.destroy(true);
        this.blurMapCombinedContainer.destroy({ children: true });
        this.blurMapCombinedRenderTexture.destroy(true);
        // Clean up unified scene textures
        this.rtPixiMain?.destroy(true);
        this.rtPixiShading?.destroy(true);
        this.rtPixiBlurMapPixi?.destroy(true);
        this.sceneContainer?.destroy({ children: true });
        
        // Clean up debug sprite (development only)
        if (__DEV__ && this.debugSprite) {
            this.debugSprite.destroy();
        }
        
        this.rtMainRive.cleanup();
        this.rtShadingRive.cleanup();
        this.rtBlurMapRive.cleanup();
        this.riveCanvasMain.cleanup();
        this.riveCanvasShading.cleanup();
        this.riveCanvasBlurMap.cleanup();
        this.renderTextureMonitor?.destroy();
        // Event overlay cleanup removed - using data binding instead
    }

    private refreshDebugTextures(): void {
        if (!__DEV__) return;
        
        this.debugTextures = [];
        
        // Add individual Pixi render textures for debugging
        if (this.rtPixiMain) {
            this.debugTextures.push({ name: 'rtPixiMain', texture: this.rtPixiMain });
        }
        if (this.rtPixiShading) {
            this.debugTextures.push({ name: 'rtPixiShading', texture: this.rtPixiShading });
        }
        if (this.rtPixiBlurMapPixi) {
            this.debugTextures.push({ name: 'rtPixiBlurMapPixi', texture: this.rtPixiBlurMapPixi });
        }
        
        // Add combined textures (Pixi + Rive) for main, shading, and blurmap
        this.debugTextures.push({ name: 'rtMain (Combined)', texture: this.combinedRenderTexture });
        this.debugTextures.push({ name: 'rtShading (Combined)', texture: this.shadingCombinedRenderTexture });
        this.debugTextures.push({ name: 'rtBlurMap (Combined)', texture: this.blurMapCombinedRenderTexture });
        
        // Add individual post-processing render textures
        if (this.pipeline) {
            const fromPipeline = this.pipeline.getDebugTextures();
            // Keep stable ordering for post-processing RTs
            const order = ['rtBlob', 'rtWobble', 'rtBlurred', 'rtComposite'];
            order.forEach((name) => {
                const found = fromPipeline.find(t => t.name === name);
                if (found) this.debugTextures.push(found);
            });
        }
        
        if (!this.debugSprite) return;
        if (this.debugTextures.length === 0) return;
        this.debugIndex = this.debugTextures.length - 1;
        const selected = this.debugTextures[this.debugIndex];
        const base = selected && selected.texture ? selected.texture.baseTexture : null;
        if (selected && selected.texture && base && base.valid && base.width > 0 && base.height > 0) {
            this.debugSprite.texture = selected.texture;
            this.debugSprite.visible = true;
        } else {
            this.debugSprite.texture = PIXI.Texture.EMPTY;
            this.debugSprite.visible = false;
        }
    }

    /**
     * Updates the combined content by modifying existing sprites instead of creating new ones.
     * This approach eliminates the performance overhead of per-frame object creation/destruction.
     * Performance benefits:
     * - No garbage collection pressure
     * - No per-frame memory allocation
     * - Single render pass to update the combined texture
     */
    private updateCombinedContent(): void {
        // Ensure Rive canvas-based texture is up-to-date before composing
        this.rtMainRive.updateTexture();
        // Update sprite textures and visibility based on flags
        if (this.usePixi && this.rtPixiMain) {
            const tex = this.rtPixiMain;
            const base = tex ? tex.baseTexture : null;
            if (tex && base && base.valid && base.width > 0 && base.height > 0) {
                this.pixiSprite.texture = tex;
                this.pixiSprite.width = this.combinedRenderTexture.width;
                this.pixiSprite.height = this.combinedRenderTexture.height;
                this.pixiSprite.visible = true;
            } else {
                this.pixiSprite.texture = PIXI.Texture.EMPTY;
                this.pixiSprite.visible = false;
            }
        } else {
            this.pixiSprite.texture = PIXI.Texture.EMPTY;
            this.pixiSprite.visible = false;
        }
        
        if (this.useRive) {
            const tex = this.rtMainRive.getTexture();
            const base = tex ? tex.baseTexture : null;
            if (tex && base && base.valid && base.width > 0 && base.height > 0) {
                this.riveSprite.texture = tex;
                this.riveSprite.width = this.combinedRenderTexture.width;
                this.riveSprite.height = this.combinedRenderTexture.height;
                this.riveSprite.visible = true;
            } else {
                this.riveSprite.texture = PIXI.Texture.EMPTY;
                this.riveSprite.visible = false;
            }
        } else {
            this.riveSprite.texture = PIXI.Texture.EMPTY;
            this.riveSprite.visible = false;
        }
        
        // Set layer order based on riveOnTop flag
        if (this.riveOnTop) {
            // Pixi first (bottom), then Rive (top)
            this.combinedContainer.setChildIndex(this.pixiSprite, 0);
            this.combinedContainer.setChildIndex(this.riveSprite, 1);
        } else {
            // Rive first (bottom), then Pixi (top)
            this.combinedContainer.setChildIndex(this.riveSprite, 0);
            this.combinedContainer.setChildIndex(this.pixiSprite, 1);
        }
        
        // Render the updated combined container to the render texture
        this.app.renderer.render(this.combinedContainer, { 
            renderTexture: this.combinedRenderTexture, 
            clear: true 
        });
    }

    /**
     * Updates the combined shading content by combining Pixi shading container with Rive shading canvas.
     * Follows the same pattern as updateCombinedContent for consistency and performance.
     */
    private updateShadingCombinedContent(): void {
        // Ensure Rive canvas-based texture is up-to-date before composing
        this.rtShadingRive.updateTexture();
        // Update sprite textures and visibility based on flags
        if (this.usePixi && this.rtPixiShading) {
            const tex = this.rtPixiShading;
            const base = tex ? tex.baseTexture : null;
            if (tex && base && base.valid && base.width > 0 && base.height > 0) {
                this.shadingPixiSprite.texture = tex;
                this.shadingPixiSprite.width = this.shadingCombinedRenderTexture.width;
                this.shadingPixiSprite.height = this.shadingCombinedRenderTexture.height;
                this.shadingPixiSprite.visible = true;
            } else {
                this.shadingPixiSprite.texture = PIXI.Texture.EMPTY;
                this.shadingPixiSprite.visible = false;
            }
        } else {
            this.shadingPixiSprite.texture = PIXI.Texture.EMPTY;
            this.shadingPixiSprite.visible = false;
        }
        
        if (this.useRive) {
            const tex = this.rtShadingRive.getTexture();
            const base = tex ? tex.baseTexture : null;
            if (tex && base && base.valid && base.width > 0 && base.height > 0) {
                this.shadingRiveSprite.texture = tex;
                this.shadingRiveSprite.width = this.shadingCombinedRenderTexture.width;
                this.shadingRiveSprite.height = this.shadingCombinedRenderTexture.height;
                this.shadingRiveSprite.visible = true;
            } else {
                this.shadingRiveSprite.texture = PIXI.Texture.EMPTY;
                this.shadingRiveSprite.visible = false;
            }
        } else {
            this.shadingRiveSprite.texture = PIXI.Texture.EMPTY;
            this.shadingRiveSprite.visible = false;
        }
        
        // Set layer order based on riveOnTop flag (consistent with main content)
        if (this.riveOnTop) {
            // Pixi first (bottom), then Rive (top)
            this.shadingCombinedContainer.setChildIndex(this.shadingPixiSprite, 0);
            this.shadingCombinedContainer.setChildIndex(this.shadingRiveSprite, 1);
        } else {
            // Rive first (bottom), then Pixi (top)
            this.shadingCombinedContainer.setChildIndex(this.shadingRiveSprite, 0);
            this.shadingCombinedContainer.setChildIndex(this.shadingPixiSprite, 1);
        }
        
        // Render the updated combined shading container to the render texture
        this.app.renderer.render(this.shadingCombinedContainer, { 
            renderTexture: this.shadingCombinedRenderTexture, 
            clear: true 
        });
    }

    /**
     * Updates the combined blurmap content by combining Pixi blurmap container with Rive blurmap canvas.
     * Follows the same pattern as updateCombinedContent for consistency and performance.
     */
    private updateBlurMapCombinedContent(): void {
        // Ensure Rive canvas-based texture is up-to-date before composing
        this.rtBlurMapRive.updateTexture();
        // Update sprite textures and visibility based on flags
        if (this.usePixi && this.pipeline) {
            const pixiBlurMapTexture = this.pipeline.getResource('rtBlurMapPixi');
            const base = pixiBlurMapTexture ? pixiBlurMapTexture.baseTexture : null;
            if (pixiBlurMapTexture && base && base.valid && base.width > 0 && base.height > 0) {
                this.blurMapPixiSprite.texture = pixiBlurMapTexture;
                this.blurMapPixiSprite.width = this.blurMapCombinedRenderTexture.width;
                this.blurMapPixiSprite.height = this.blurMapCombinedRenderTexture.height;
                this.blurMapPixiSprite.visible = true;
            } else {
                this.blurMapPixiSprite.texture = PIXI.Texture.EMPTY;
                this.blurMapPixiSprite.visible = false;
            }
        } else {
            this.blurMapPixiSprite.texture = PIXI.Texture.EMPTY;
            this.blurMapPixiSprite.visible = false;
        }
        
        if (this.useRive) {
            const tex = this.rtBlurMapRive.getTexture();
            const base = tex ? tex.baseTexture : null;
            if (tex && base && base.valid && base.width > 0 && base.height > 0) {
                this.blurMapRiveSprite.texture = tex;
                this.blurMapRiveSprite.width = this.blurMapCombinedRenderTexture.width;
                this.blurMapRiveSprite.height = this.blurMapCombinedRenderTexture.height;
                this.blurMapRiveSprite.visible = true;
            } else {
                this.blurMapRiveSprite.texture = PIXI.Texture.EMPTY;
                this.blurMapRiveSprite.visible = false;
            }
        } else {
            this.blurMapRiveSprite.texture = PIXI.Texture.EMPTY;
            this.blurMapRiveSprite.visible = false;
        }
        
        // Set layer order based on riveOnTop flag (consistent with main content)
        if (this.riveOnTop) {
            // Pixi first (bottom), then Rive (top)
            this.blurMapCombinedContainer.setChildIndex(this.blurMapPixiSprite, 0);
            this.blurMapCombinedContainer.setChildIndex(this.blurMapRiveSprite, 1);
        } else {
            // Rive first (bottom), then Pixi (top)
            this.blurMapCombinedContainer.setChildIndex(this.blurMapRiveSprite, 0);
            this.blurMapCombinedContainer.setChildIndex(this.blurMapPixiSprite, 1);
        }
        
        // Render the updated combined blurmap container to the render texture
        this.app.renderer.render(this.blurMapCombinedContainer, { 
            renderTexture: this.blurMapCombinedRenderTexture, 
            clear: true 
        });
    }
}

// Dev-only autorun for local testing
if (typeof __DEV__ !== 'undefined' && __DEV__) {
    window.addEventListener('load', () => {
        new Engine();
    });
}

export function mountPixiRive(container: HTMLElement, maxRenderDimension?: number, sceneConfig?: Partial<SceneConfig>): Engine {
    return new Engine(container, maxRenderDimension, sceneConfig);
}
