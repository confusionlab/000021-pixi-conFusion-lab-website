import * as PIXI from 'pixi.js';
import { RiveCanvas } from './riveCanvas';

export class RtMainRive {
    private app: PIXI.Application;
    private riveCanvas: RiveCanvas;
    private riveTexture: PIXI.Texture;

    constructor(app: PIXI.Application, riveCanvas: RiveCanvas) {
        this.app = app;
        this.riveCanvas = riveCanvas;
        
        // Get the Rive canvas element
        const riveCanvasElement = this.riveCanvas.getCanvas();
        
        // Create a texture from the Rive canvas
        this.riveTexture = PIXI.Texture.from(riveCanvasElement);
        
        // Keep texture in sync with Rive canvas animation
        this.app.ticker.add(() => {
            // Update the texture each frame so Rive animation is visible in Pixi
            this.riveTexture.update();
        });
        
        // Handle resize events
        window.addEventListener('resize', () => this.handleResize());
    }

    private handleResize(): void {
        // Texture will automatically resize with the canvas
    }

    public getTexture(): PIXI.Texture {
        return this.riveTexture;
    }

    public cleanup(): void {
        // Note: We don't cleanup riveCanvas here since it's managed externally
        this.riveTexture.destroy();
    }
}
