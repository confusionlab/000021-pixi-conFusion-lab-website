import * as PIXI from 'pixi.js';
import { createMainContainer, renderMainContainer, renderShadingContainer, resizeMainContainer, cleanupMainContainer, MainContainerContext } from './mainContainer';
import { createShadingPass, renderShadingPass, resizeShadingPass, cleanupShadingPass, ShadingPassContext, DEFAULT_SHADING_BLUR_STRENGTH } from './rtShading';
import { createBlobPass, renderBlobPass, resizeBlobPass, cleanupBlobPass, BlobPassContext } from './rtBlob';
import { createBlurMapContainer, renderBlurMap, resizeBlurMapContainer, cleanupBlurMapContainer, BlurMapContext, updateCirclePosition } from './blurMapContainer';
import { createBlurredPass, renderBlurredPass, resizeBlurredPass, cleanupBlurredPass, BlurredPassContext } from './rtBlurred';
import { createCompositePass, renderCompositePass, resizeCompositePass, cleanupCompositePass, CompositePassContext } from './rtComposite';

class Game {
    private app: PIXI.Application;
    private mainCtx?: MainContainerContext;
    private blobCtx?: BlobPassContext;
    private blurCtx?: BlurMapContext;
    private blurredCtx?: BlurredPassContext;
    private compositeCtx?: CompositePassContext;
    private shadingPassCtx?: ShadingPassContext;
    private isResizing: boolean = false;
    private debugTextures: { name: string; texture: PIXI.RenderTexture }[] = [];
    private debugIndex: number = 0;
    private keydownHandler?: (e: KeyboardEvent) => void;
    private mouseX: number = 0;
    private mouseY: number = 0;

    constructor() {
        // Create the PIXI Application with viewport-based sizing
        this.app = new PIXI.Application({
            width: 100,
            height: 100,
            backgroundColor: 0x00ff44,
            resolution: window.devicePixelRatio || 1,
            autoDensity: true,
        });

        // Add the canvas to the DOM
        const canvas = this.app.view as HTMLCanvasElement;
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
            if (this.isResizing) {
                return;
            }
            // Update blur map circle position to follow cursor
            if (this.blurCtx) {
                updateCirclePosition(this.app, this.blurCtx, this.mouseX, this.mouseY);
                renderBlurMap(this.app, this.blurCtx);
            }
            // Render shading pass each frame
            if (this.mainCtx) {
                renderShadingContainer(this.app, this.mainCtx);
                if (this.shadingPassCtx) {
                    renderShadingPass(this.app, this.shadingPassCtx);
                }
            }
            // Re-render the blur pass each frame
            if (this.blobCtx) {
                renderBlobPass(this.app, this.blobCtx, this.mainCtx!.rtMain);
            }
            // Re-render the blurred pass each frame (using blur map)
            if (this.blobCtx && this.blurredCtx && this.blurCtx) {
                renderBlurredPass(this.app, this.blurredCtx, this.blobCtx.rtBlob, this.blurCtx.rtBlurMap);
            }
            // Re-render composite pass each frame using shading as color and blurred as alpha map
            if (this.mainCtx && this.blurredCtx && this.compositeCtx) {
                renderCompositePass(this.app, this.compositeCtx, this.mainCtx.rtShading, this.blurredCtx.rtBlurred);
            }
        });
        renderMainContainer(this.app, this.mainCtx);
        renderShadingContainer(this.app, this.mainCtx);

        // Create shading post-process pass operating on rtShading
        this.shadingPassCtx = createShadingPass(this.app, this.mainCtx.rtShading, DEFAULT_SHADING_BLUR_STRENGTH);
        renderShadingPass(this.app, this.shadingPassCtx);

        // Create post-process blur pass from rtMain -> rtBlob, add output to stage
        this.blobCtx = createBlobPass(this.app, this.mainCtx.rtMain);
        renderBlobPass(this.app, this.blobCtx, this.mainCtx.rtMain);
        this.app.stage.addChild(this.blobCtx.outputSprite);

        // Create blur map container and render to texture (needed before blur pass)
        this.blurCtx = createBlurMapContainer(this.app);
        renderBlurMap(this.app, this.blurCtx);

        // Create progressive blur pass from rtBlob -> rtBlurred
        this.blurredCtx = createBlurredPass(this.app, this.blobCtx.rtBlob);
        renderBlurredPass(this.app, this.blurredCtx, this.blobCtx.rtBlob, this.blurCtx.rtBlurMap);

        // Create composite pass using (rtShading, rtBlurred) -> rtComposite
        this.compositeCtx = createCompositePass(this.app, this.mainCtx.rtShading, this.blurredCtx.rtBlurred);
        renderCompositePass(this.app, this.compositeCtx, this.mainCtx.rtShading, this.blurredCtx.rtBlurred);

        // Setup debug texture cycling (default to showing progressive blurred rtBlurred)
        this.debugIndex = 2; // 0: rtMain, 1: rtBlob, 2: rtBlurred (set below if available)
        this.refreshDebugTextures();
        this.keydownHandler = (e: KeyboardEvent) => {
            if (!this.blobCtx || this.debugTextures.length === 0) return;
            if (e.key === 'ArrowRight') {
                this.debugIndex = (this.debugIndex + 1) % this.debugTextures.length;
            } else if (e.key === 'ArrowLeft') {
                this.debugIndex = (this.debugIndex - 1 + this.debugTextures.length) % this.debugTextures.length;
            } else {
                return;
            }
            const selected = this.debugTextures[this.debugIndex];
            this.blobCtx.outputSprite.texture = selected.texture;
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

        // Temporarily hide on-stage sprite to avoid rendering a destroyed texture during the
        // resize/recreate sequence (prevents null UVs errors inside Sprite rendering)
        const shouldRestoreVisibility = !!this.blobCtx && this.blobCtx.outputSprite.visible;
        if (this.blobCtx) {
            this.blobCtx.outputSprite.visible = false;
        }

        // Resize our main container and re-render to texture
        if (this.mainCtx) {
            resizeMainContainer(this.app, this.mainCtx);
            renderMainContainer(this.app, this.mainCtx);
            renderShadingContainer(this.app, this.mainCtx);
            if (this.shadingPassCtx) {
                resizeShadingPass(this.app, this.shadingPassCtx);
                renderShadingPass(this.app, this.shadingPassCtx);
            }
        }

        // Resize and re-render post-process pass
        if (this.mainCtx && this.blobCtx) {
            resizeBlobPass(this.app, this.blobCtx);
            renderBlobPass(this.app, this.blobCtx, this.mainCtx.rtMain);
        }

        // Resize and re-render blur map
        if (this.blurCtx) {
            resizeBlurMapContainer(this.app, this.blurCtx);
            renderBlurMap(this.app, this.blurCtx);
        }

        // Resize and re-render blurred pass
        if (this.blobCtx && this.blurredCtx && this.blurCtx) {
            resizeBlurredPass(this.app, this.blurredCtx);
            renderBlurredPass(this.app, this.blurredCtx, this.blobCtx.rtBlob, this.blurCtx.rtBlurMap);
        }

        // Resize and re-render composite pass
        if (this.mainCtx && this.blurredCtx && this.compositeCtx) {
            resizeCompositePass(this.app, this.compositeCtx);
            renderCompositePass(this.app, this.compositeCtx, this.mainCtx.rtShading, this.blurredCtx.rtBlurred);
        }

        // Refresh debug textures to use resized render textures
        this.refreshDebugTextures();

        // Restore sprite visibility after textures are valid
        if (this.blobCtx && shouldRestoreVisibility) {
            this.blobCtx.outputSprite.visible = true;
        }
        this.isResizing = false;
    }

    private cleanup(): void {
        if (this.mainCtx) {
            cleanupMainContainer(this.mainCtx);
        }
        if (this.shadingPassCtx) {
            cleanupShadingPass(this.shadingPassCtx);
        }
        if (this.blobCtx) {
            cleanupBlobPass(this.blobCtx);
        }
        if (this.blurCtx) {
            cleanupBlurMapContainer(this.blurCtx);
        }
        if (this.blurredCtx) {
            cleanupBlurredPass(this.blurredCtx);
        }
        if (this.compositeCtx) {
            cleanupCompositePass(this.compositeCtx);
        }
        if (this.keydownHandler) {
            document.removeEventListener('keydown', this.keydownHandler);
        }
    }

    private refreshDebugTextures(): void {
        this.debugTextures = [];
        if (this.mainCtx) {
            this.debugTextures.push({ name: 'rtMain', texture: this.mainCtx.rtMain });
            this.debugTextures.push({ name: 'rtShading', texture: this.mainCtx.rtShading });
        }
        if (this.blobCtx) {
            this.debugTextures.push({ name: 'rtBlob', texture: this.blobCtx.rtBlob });
        }
        if (this.blurredCtx) {
            this.debugTextures.push({ name: 'rtBlurred', texture: this.blurredCtx.rtBlurred });
        }
        if (this.compositeCtx) {
            this.debugTextures.push({ name: 'rtComposite', texture: this.compositeCtx.rtComposite });
        }
        if (this.blurCtx) {
            this.debugTextures.push({ name: 'rtBlurMap', texture: this.blurCtx.rtBlurMap });
        }
        if (!this.blobCtx) return;
        if (this.debugTextures.length === 0) return;
        this.debugIndex = ((this.debugIndex % this.debugTextures.length) + this.debugTextures.length) % this.debugTextures.length;
        const selected = this.debugTextures[this.debugIndex];
        this.blobCtx.outputSprite.texture = selected.texture;
    }
}

// Start the game when the page loads
window.addEventListener('load', () => {
    new Game();
});
