import * as PIXI from 'pixi.js';
import { createMainContainer, renderMainContainer, resizeMainContainer, cleanupMainContainer, MainContainerContext } from './mainContainer';
import { createBlobPass, renderBlobPass, resizeBlobPass, cleanupBlobPass, BlobPassContext } from './rtBlob';

class Game {
    private app: PIXI.Application;
    private mainCtx?: MainContainerContext;
    private blobCtx?: BlobPassContext;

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
    }

    private cleanup(): void {
        if (this.mainCtx) {
            cleanupMainContainer(this.mainCtx);
        }
        if (this.blobCtx) {
            cleanupBlobPass(this.blobCtx);
        }
    }
}

// Start the game when the page loads
window.addEventListener('load', () => {
    new Game();
});
