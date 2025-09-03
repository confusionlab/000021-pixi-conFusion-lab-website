import * as PIXI from 'pixi.js';
import { createMainContainer, renderMainContainer, renderShadingContainer, resizeMainContainer, cleanupMainContainer, MainContainerContext } from './mainContainer';
import { RenderPipeline, createBlobAdapter, createBlurMapAdapter, createBlurredAdapter, createShadingPostAdapter, createCompositeAdapter, createWobbleAdapter } from './pipeline';
import { RiveCanvas } from './riveCanvas';
import { RtMainRive } from './rtMainRive';

class Game {
    private app: PIXI.Application;
    private riveCanvas: RiveCanvas;
    private rtMainRive: RtMainRive;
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
    private useRiveAsBase: boolean = true; // Flag to switch between rive and main container as base texture

    constructor() {
        // Create the PIXI Application with viewport-based sizing
        this.app = new PIXI.Application({
            width: 100,
            height: 100,
            backgroundColor: 0x00ff44,
            resolution: window.devicePixelRatio || 1,
            autoDensity: true,
        });

        // Initialize Rive canvas
        this.riveCanvas = new RiveCanvas();

        // Initialize Rive texture integration with Pixi
        this.rtMainRive = new RtMainRive(this.app, this.riveCanvas);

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
            // Execute post-process pipeline in order
            this.pipeline.renderAll();
        });
        renderMainContainer(this.app, this.mainCtx);
        renderShadingContainer(this.app, this.mainCtx);

        // Build modular pipeline matching the original ordering
        this.pipeline = new RenderPipeline(this.app);
        // Seed resources based on the useRiveAsBase flag
        if (this.useRiveAsBase) {
            this.pipeline.registerResource('rtMain', this.rtMainRive.getRenderTexture());
        } else {
            this.pipeline.registerResource('rtMain', this.mainCtx.rtMain);
        }
        this.pipeline.registerResource('rtShading', this.mainCtx.rtShading);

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
            if (e.key === 'ArrowRight') {
                this.debugIndex = (this.debugIndex + 1) % this.debugTextures.length;
            } else if (e.key === 'ArrowLeft') {
                this.debugIndex = (this.debugIndex - 1 + this.debugTextures.length) % this.debugTextures.length;
            } else {
                return;
            }
            const selected = this.debugTextures[this.debugIndex];
            if (this.debugSprite) this.debugSprite.texture = selected.texture;
            // Log which render target is being displayed
            console.log(`Debug view: ${selected.name} (${this.debugIndex + 1}/${this.debugTextures.length})`);
        };
        document.addEventListener('keydown', this.keydownHandler);

        // Handle page unload for cleanup
        window.addEventListener('beforeunload', () => this.cleanup());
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

        // Resize our main container and re-render to texture
        if (this.mainCtx) {
            resizeMainContainer(this.app, this.mainCtx);
            renderMainContainer(this.app, this.mainCtx);
            renderShadingContainer(this.app, this.mainCtx);
            // No-op here; shading post handled by pipeline resize below
        }

        // Update pipeline resource keys to point to resized textures
        if (this.pipeline && this.mainCtx) {
            // Update rtMain based on the useRiveAsBase flag
            if (this.useRiveAsBase) {
                this.pipeline.registerResource('rtMain', this.rtMainRive.getRenderTexture());
            } else {
                this.pipeline.registerResource('rtMain', this.mainCtx.rtMain);
            }
            this.pipeline.registerResource('rtShading', this.mainCtx.rtShading);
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
        this.rtMainRive.cleanup();
        this.riveCanvas.cleanup();
    }

    private refreshDebugTextures(): void {
        this.debugTextures = [];
        
        // Add Rive texture first
        this.debugTextures.push({ name: 'rtMainRive', texture: this.rtMainRive.getTexture() });
        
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
}

// Start the game when the page loads
window.addEventListener('load', () => {
    new Game();
});
