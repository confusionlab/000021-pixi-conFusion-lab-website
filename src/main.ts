import * as PIXI from 'pixi.js';
import { createMainContainer, renderMainContainer, renderShadingContainer, resizeMainContainer, cleanupMainContainer, MainContainerContext } from './mainContainer';
import { RenderPipeline, createBlobAdapter, createBlurMapAdapter, createBlurredAdapter, createShadingPostAdapter, createCompositeAdapter, createWobbleAdapter } from './pipeline';
import { RiveCanvas } from './riveCanvas';
import { RtRive } from './rtRive';

/*
 * Keyboard Controls:
 * Arrow Keys: Cycle through debug textures
 * R/r: Toggle Rive on/off
 * P/p: Toggle Pixi on/off  
 * T/t: Toggle which layer is on top (Rive or Pixi)
 * S/s: Show current state
 */

class Game {
    private app: PIXI.Application;
    private riveCanvasMain: RiveCanvas;
    private riveCanvasShading: RiveCanvas;
    private riveCanvasBlurMap: RiveCanvas;
    private rtMainRive: RtRive;
    private rtShadingRive: RtRive;
    private rtBlurMapRive: RtRive;
    private mainCtx?: MainContainerContext;
    private pipeline?: RenderPipeline;
    private blurMapPass?: ReturnType<typeof createBlurMapAdapter>;
    private isResizing: boolean = false;
    private debugTextures: { name: string; texture: PIXI.Texture }[] = [];
    private debugIndex: number = 0;
    private keydownHandler?: (e: KeyboardEvent) => void;
    private mouseX: number = 0;
    private mouseY: number = 0;
    private debugSprite?: PIXI.Sprite;
    private useRive: boolean = true; // Flag to enable/disable Rive
    private usePixi: boolean = true; // Flag to enable/disable Pixi main container
    private riveOnTop: boolean = true; // Flag to control which is on top (true = Rive on top, false = Pixi on top)
    
    // Persistent sprites for combining content (performance optimized - no per-frame object creation)
    private riveSprite: PIXI.Sprite;
    private pixiSprite: PIXI.Sprite;
    private combinedContainer: PIXI.Container;
    private combinedRenderTexture: PIXI.RenderTexture;
    private eventOverlay?: HTMLCanvasElement; // Added for event delegation

    constructor() {
        // Create the PIXI Application with viewport-based sizing
        this.app = new PIXI.Application({
            width: 100,
            height: 100,
            backgroundColor: 0x00ff44,
            resolution: window.devicePixelRatio || 1,
            autoDensity: true,
        });

        // Initialize Rive canvases for different layers with their respective passes values
        this.riveCanvasMain = new RiveCanvas('rive-canvas-main', 1);      // Pass 1: Main/Silhouette
        this.riveCanvasShading = new RiveCanvas('rive-canvas-shading', 2); // Pass 2: Shading
        this.riveCanvasBlurMap = new RiveCanvas('rive-canvas-blurmap', 3); // Pass 3: BlurMap

        // Initialize Rive texture integrations with Pixi for different layers
        this.rtMainRive = new RtRive(this.app, this.riveCanvasMain);
        this.rtShadingRive = new RtRive(this.app, this.riveCanvasShading);
        this.rtBlurMapRive = new RtRive(this.app, this.riveCanvasBlurMap);

        // Initialize persistent sprites and container for combining content
        this.combinedContainer = new PIXI.Container();
        this.riveSprite = new PIXI.Sprite();
        this.pixiSprite = new PIXI.Sprite();
        this.combinedContainer.addChild(this.pixiSprite, this.riveSprite);
        
        // Create the combined render texture
        this.combinedRenderTexture = PIXI.RenderTexture.create({
            width: window.innerWidth,
            height: window.innerHeight
        });

        // Add the canvas to the DOM
        const canvas = this.app.view as HTMLCanvasElement;
        canvas.id = 'pixi-canvas';
        document.body.appendChild(canvas);

        // Set CSS to use viewport units
        canvas.style.width = '100vw';
        canvas.style.height = '100vh';
        canvas.style.display = 'block';

        // Handle resize events
        this.handleResize();
        window.addEventListener('resize', () => this.handleResize());

        // Setup mouse tracking
        this.setupMouseTracking();

        // Setup Rive canvas layering and event delegation
        this.setupRiveCanvasLayering();

        // Create main container and render to texture
        this.mainCtx = createMainContainer(this.app, () => {
            if (this.isResizing) return;
            if (!this.mainCtx || !this.pipeline) return;
            // Update mouse-driven blur map state and render main/shading sources
            if (this.blurMapPass) {
                this.blurMapPass.setPointer(this.mouseX, this.mouseY);
            }
            renderMainContainer(this.app, this.mainCtx);
            renderShadingContainer(this.app, this.mainCtx);
            // Update the combined content with fresh textures
            this.updateCombinedContent();
            // Execute post-process pipeline in order
            this.pipeline.renderAll();
        });
        renderMainContainer(this.app, this.mainCtx);
        renderShadingContainer(this.app, this.mainCtx);

        // Build modular pipeline matching the original ordering
        this.pipeline = new RenderPipeline(this.app);
        
        // Initialize the combined content and register with pipeline
        this.updateCombinedContent();
        this.pipeline.registerResource('rtMain', this.combinedRenderTexture);
        this.pipeline.registerResource('rtShading', this.mainCtx.rtShading);
        // Register Rive render textures for debug/consumption
        this.pipeline.registerResource('rtMainRive', this.rtMainRive.getRenderTexture());
        this.pipeline.registerResource('rtShadingRive', this.rtShadingRive.getRenderTexture());
        this.pipeline.registerResource('rtBlurMapRive', this.rtBlurMapRive.getRenderTexture());

        // Passes: shading blur (in-place on rtShading)
        const shadingPost = createShadingPostAdapter('shadingPost', 'rtShading');
        this.pipeline.addPass(shadingPost);
        // Blob from rtMain -> rtBlob
        const blobPass = createBlobAdapter('blob', 'rtMain', 'rtBlob');
        this.pipeline.addPass(blobPass);
        // Wobble from rtBlob -> rtWobble
        const wobblePass = createWobbleAdapter('wobble', 'rtBlob', 'rtWobble');
        this.pipeline.addPass(wobblePass);
        // Blur map generator -> rtBlurMap (mouse-driven)
        this.blurMapPass = createBlurMapAdapter('blurMap', 'rtBlurMap');
        this.pipeline.addPass(this.blurMapPass);
        // Progressive blur: rtWobble x rtBlurMap -> rtBlurred
        const blurredPass = createBlurredAdapter('blurred', 'rtWobble', 'rtBlurMap', 'rtBlurred');
        this.pipeline.addPass(blurredPass);
        // Composite: rtShading x rtBlurred -> rtComposite
        const compositePass = createCompositeAdapter('composite', 'rtShading', 'rtBlurred', 'rtComposite');
        this.pipeline.addPass(compositePass);

        // Initialize all passes once
        this.pipeline.createAll();

        // Setup debug texture cycling (default to rtMainRive - first in the array)
        this.debugIndex = 0;
        // Stage a dedicated debug sprite
        this.debugSprite = new PIXI.Sprite();
        this.debugSprite.x = 0;
        this.debugSprite.y = 0;
        this.app.stage.addChild(this.debugSprite);
        this.refreshDebugTextures();
        this.keydownHandler = (e: KeyboardEvent) => {
            if (this.debugTextures.length === 0) return;
            
            // Debug texture cycling
            if (e.key === 'ArrowRight') {
                this.debugIndex = (this.debugIndex + 1) % this.debugTextures.length;
                const selected = this.debugTextures[this.debugIndex];
                if (this.debugSprite) this.debugSprite.texture = selected.texture;
                console.log(`Debug view: ${selected.name} (${this.debugIndex + 1}/${this.debugTextures.length})`);
            } else if (e.key === 'ArrowLeft') {
                this.debugIndex = (this.debugIndex - 1 + this.debugTextures.length) % this.debugTextures.length;
                const selected = this.debugTextures[this.debugIndex];
                if (this.debugSprite) this.debugSprite.texture = selected.texture;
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
        };
        document.addEventListener('keydown', this.keydownHandler);

        // Handle page unload for cleanup
        window.addEventListener('beforeunload', () => this.cleanup());

        // Log initial state
        console.log(`Initial state: Rive=${this.useRive}, Pixi=${this.usePixi}, RiveOnTop=${this.riveOnTop}`);
        console.log('Keyboard controls: R/r (toggle Rive), P/p (toggle Pixi), T/t (toggle order), S/s (show state)');
    }

    private setupRiveCanvasLayering(): void {
        this.riveCanvasMain.setZIndex(0); // Main/Silhouette
        this.riveCanvasShading.setZIndex(1); // Shading
        this.riveCanvasBlurMap.setZIndex(2); // BlurMap
        
        // Create a transparent overlay canvas to capture all pointer events
        this.setupEventDelegation();
    }

    private setupEventDelegation(): void {
        // Create a transparent overlay canvas that sits on top of all Rive canvases
        const overlayCanvas = document.createElement('canvas');
        overlayCanvas.id = 'rive-event-overlay';
        overlayCanvas.width = window.innerWidth;
        overlayCanvas.height = window.innerHeight;
        
        // Style the overlay to be transparent but capture all events
        overlayCanvas.style.position = 'absolute';
        overlayCanvas.style.top = '0';
        overlayCanvas.style.left = '0';
        overlayCanvas.style.width = '100vw';
        overlayCanvas.style.height = '100vh';
        overlayCanvas.style.zIndex = '10'; // Higher than all Rive canvases
        overlayCanvas.style.pointerEvents = 'auto';
        overlayCanvas.style.backgroundColor = 'transparent';
        
        // Add to DOM
        document.body.appendChild(overlayCanvas);
        
        // Capture all pointer events and distribute them to all Rive layers
        overlayCanvas.addEventListener('mousedown', (e) => this.distributePointerEvent('mousedown', e));
        overlayCanvas.addEventListener('mouseup', (e) => this.distributePointerEvent('mouseup', e));
        overlayCanvas.addEventListener('mousemove', (e) => this.distributePointerEvent('mousemove', e));
        overlayCanvas.addEventListener('click', (e) => this.distributePointerEvent('click', e));
        overlayCanvas.addEventListener('touchstart', (e) => this.distributePointerEvent('touchstart', e));
        overlayCanvas.addEventListener('touchend', (e) => this.distributePointerEvent('touchend', e));
        overlayCanvas.addEventListener('touchmove', (e) => this.distributePointerEvent('touchmove', e));
        
        // Store reference for cleanup
        this.eventOverlay = overlayCanvas;
        
        console.log('Event delegation overlay created - all Rive layers can now receive pointer events');
    }

    private distributePointerEvent(eventType: string, event: Event): void {
        // Create a synthetic event for each Rive canvas
        const syntheticEvent = new Event(eventType, { bubbles: true, cancelable: true });
        
        // Distribute the event to all Rive canvases
        this.riveCanvasMain.getCanvas().dispatchEvent(syntheticEvent);
        this.riveCanvasShading.getCanvas().dispatchEvent(syntheticEvent);
        this.riveCanvasBlurMap.getCanvas().dispatchEvent(syntheticEvent);
        
        // Log for debugging
        console.log(`Distributed ${eventType} event to all Rive layers`);
    }

    private setupMouseTracking(): void {
        // Track mouse position
        document.addEventListener('mousemove', (e) => {
            this.mouseX = e.clientX;
            this.mouseY = e.clientY;
        });

        // Initialize mouse position to center of screen
        this.mouseX = window.innerWidth / 2;
        this.mouseY = window.innerHeight / 2;
    }

    private handleResize(): void {
        // Update the renderer size to match the viewport
        this.isResizing = true;
        this.app.renderer.resize(window.innerWidth, window.innerHeight);

        // Temporarily hide debug sprite to avoid rendering a destroyed texture during resize
        const shouldRestoreVisibility = !!this.debugSprite && this.debugSprite.visible;
        if (this.debugSprite) {
            this.debugSprite.visible = false;
        }

        // Resize the combined render texture
        this.combinedRenderTexture.destroy(true);
        this.combinedRenderTexture = PIXI.RenderTexture.create({
            width: window.innerWidth,
            height: window.innerHeight
        });

        // Resize the event overlay if it exists
        if (this.eventOverlay) {
            this.eventOverlay.width = window.innerWidth;
            this.eventOverlay.height = window.innerHeight;
        }

        // Resize our main container and re-render to texture
        if (this.mainCtx) {
            resizeMainContainer(this.app, this.mainCtx);
            renderMainContainer(this.app, this.mainCtx);
            renderShadingContainer(this.app, this.mainCtx);
            // No-op here; shading post handled by pipeline resize below
        }

        // Update pipeline resource keys to point to resized textures
        if (this.pipeline && this.mainCtx) {
            // Update rtMain with the new combined render texture
            this.updateCombinedContent();
            this.pipeline.registerResource('rtShading', this.mainCtx.rtShading);
                    // Re-register Rive render textures which were recreated on resize
        this.pipeline.registerResource('rtMainRive', this.rtMainRive.getRenderTexture());
        this.pipeline.registerResource('rtShadingRive', this.rtShadingRive.getRenderTexture());
        this.pipeline.registerResource('rtBlurMapRive', this.rtBlurMapRive.getRenderTexture());
            // Resize downstream passes and render once
            this.pipeline.resizeAll();
            renderMainContainer(this.app, this.mainCtx);
            renderShadingContainer(this.app, this.mainCtx);
            this.pipeline.renderAll();
        }

        // Refresh debug textures to use resized render textures
        this.refreshDebugTextures();

        // Restore sprite visibility after textures are valid
        if (this.debugSprite && shouldRestoreVisibility) {
            this.debugSprite.visible = true;
        }
        this.isResizing = false;
    }

    private cleanup(): void {
        if (this.mainCtx) {
            cleanupMainContainer(this.mainCtx);
        }
        if (this.pipeline) {
            this.pipeline.cleanupAll();
        }
        if (this.keydownHandler) {
            document.removeEventListener('keydown', this.keydownHandler);
        }
        
        // Clean up persistent sprites and container
        this.combinedContainer.destroy({ children: true });
        this.combinedRenderTexture.destroy(true);
        
        this.rtMainRive.cleanup();
        this.rtShadingRive.cleanup();
        this.rtBlurMapRive.cleanup();
        this.riveCanvasMain.cleanup();
        this.riveCanvasShading.cleanup();
        this.riveCanvasBlurMap.cleanup();
        if (this.eventOverlay) {
            this.eventOverlay.remove();
        }
    }

    private refreshDebugTextures(): void {
        this.debugTextures = [];
        
        // Add Rive textures first
        this.debugTextures.push({ name: 'rtMainRive', texture: this.rtMainRive.getRenderTexture() });
        this.debugTextures.push({ name: 'rtShadingRive', texture: this.rtShadingRive.getRenderTexture() });
        this.debugTextures.push({ name: 'rtBlurMapRive', texture: this.rtBlurMapRive.getRenderTexture() });
        
        if (this.mainCtx) {
            this.debugTextures.push({ name: 'rtMain', texture: this.mainCtx.rtMain });
            this.debugTextures.push({ name: 'rtShading', texture: this.mainCtx.rtShading });
        }
        if (this.pipeline) {
            const fromPipeline = this.pipeline.getDebugTextures();
            // Keep stable ordering where possible
            const order = ['rtBlob', 'rtWobble', 'rtBlurred', 'rtComposite', 'rtBlurMap'];
            order.forEach((name) => {
                const found = fromPipeline.find(t => t.name === name);
                if (found) this.debugTextures.push(found);
            });
        }
        if (!this.debugSprite) return;
        if (this.debugTextures.length === 0) return;
        this.debugIndex = ((this.debugIndex % this.debugTextures.length) + this.debugTextures.length) % this.debugTextures.length;
        const selected = this.debugTextures[this.debugIndex];
        this.debugSprite.texture = selected.texture;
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
        // Update sprite textures and visibility based on flags
        if (this.usePixi && this.mainCtx) {
            this.pixiSprite.texture = this.mainCtx.rtMain;
            this.pixiSprite.visible = true;
        } else {
            this.pixiSprite.visible = false;
        }
        
        if (this.useRive) {
            this.riveSprite.texture = this.rtMainRive.getTexture();
            this.riveSprite.visible = true;
        } else {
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
}

// Start the game when the page loads
window.addEventListener('load', () => {
    new Game();
});
