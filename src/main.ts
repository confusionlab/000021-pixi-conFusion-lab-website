import * as PIXI from 'pixi.js';
import { createMainContainer, renderMainContainer, resizeMainContainer, cleanupMainContainer, MainContainerContext } from './mainContainer';
import { createBlobPass, renderBlobPass, resizeBlobPass, cleanupBlobPass, BlobPassContext } from './rtBlob';
import { createBlurMapContainer, renderBlurMap, resizeBlurMapContainer, cleanupBlurMapContainer, BlurMapContext } from './blurMapContainer';

class Game {
    private app: PIXI.Application;
    private mainCtx?: MainContainerContext;
    private blobCtx?: BlobPassContext;
    private blurCtx?: BlurMapContext;
    private debugTextures: { name: string; texture: PIXI.RenderTexture }[] = [];
    private debugIndex: number = 0;
    private keydownHandler?: (e: KeyboardEvent) => void;

    constructor() {
        // Create the PIXI Application with viewport-based sizing
        this.app = new PIXI.Application({
            width: 100,
            height: 100,
            backgroundColor: 0xffffff,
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

        // Create main container and render to texture
        this.mainCtx = createMainContainer(this.app, () => {
            // Re-render the blur pass each frame
            if (this.blobCtx) {
                renderBlobPass(this.app, this.blobCtx, this.mainCtx!.rtMain);
            }
        });
        renderMainContainer(this.app, this.mainCtx);

        // Create post-process blur pass from rtMain -> rtBlob, add output to stage
        this.blobCtx = createBlobPass(this.app, this.mainCtx.rtMain);
        renderBlobPass(this.app, this.blobCtx, this.mainCtx.rtMain);
        this.app.stage.addChild(this.blobCtx.outputSprite);

        // Create blur map container and render to texture
        this.blurCtx = createBlurMapContainer(this.app);
        renderBlurMap(this.app, this.blurCtx);

        // Setup debug texture cycling (default to showing post-processed rtBlob)
        this.debugIndex = 1; // 0: rtMain, 1: rtBlob (set below if available)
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
            // Optional: log which texture is being displayed
            // console.log(`Debug view: ${selected.name}`);
        };
        document.addEventListener('keydown', this.keydownHandler);

        // Handle page unload for cleanup
        window.addEventListener('beforeunload', () => this.cleanup());
    }

    private handleResize(): void {
        // Update the renderer size to match the viewport
        this.app.renderer.resize(window.innerWidth, window.innerHeight);

        // Resize our main container and re-render to texture
        if (this.mainCtx) {
            resizeMainContainer(this.app, this.mainCtx);
            renderMainContainer(this.app, this.mainCtx);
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

        // Refresh debug textures to use resized render textures
        this.refreshDebugTextures();
    }

    private cleanup(): void {
        if (this.mainCtx) {
            cleanupMainContainer(this.mainCtx);
        }
        if (this.blobCtx) {
            cleanupBlobPass(this.blobCtx);
        }
        if (this.blurCtx) {
            cleanupBlurMapContainer(this.blurCtx);
        }
        if (this.keydownHandler) {
            document.removeEventListener('keydown', this.keydownHandler);
        }
    }

    private refreshDebugTextures(): void {
        this.debugTextures = [];
        if (this.mainCtx) {
            this.debugTextures.push({ name: 'rtMain', texture: this.mainCtx.rtMain });
        }
        if (this.blobCtx) {
            this.debugTextures.push({ name: 'rtBlob', texture: this.blobCtx.rtBlob });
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
