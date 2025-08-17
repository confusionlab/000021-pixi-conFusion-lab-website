import * as PIXI from 'pixi.js';
import { createMainContainer, renderMainContainer, resizeMainContainer, cleanupMainContainer, MainContainerContext } from './mainContainer';

class Game {
    private app: PIXI.Application;
    private mainCtx?: MainContainerContext;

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

        // Create main container and render to texture, then add to stage
        this.mainCtx = createMainContainer(this.app);
        renderMainContainer(this.app, this.mainCtx);
        this.app.stage.addChild(this.mainCtx.sprite);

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
    }

    private cleanup(): void {
        if (this.mainCtx) {
            cleanupMainContainer(this.mainCtx);
        }
    }
}

// Start the game when the page loads
window.addEventListener('load', () => {
    new Game();
});
