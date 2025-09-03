import * as PIXI from 'pixi.js';
import { RiveCanvas } from './riveCanvas';

export class RtMainRive {
    private app: PIXI.Application;
    private riveCanvas: RiveCanvas;
    private riveSprite: PIXI.Sprite;
    private riveTexture: PIXI.Texture;

    constructor(app: PIXI.Application, riveCanvas: RiveCanvas) {
        this.app = app;
        this.riveCanvas = riveCanvas;
        
        // Get the Rive canvas element
        const riveCanvasElement = this.riveCanvas.getCanvas();
        
        // Create a texture from the Rive canvas
        this.riveTexture = PIXI.Texture.from(riveCanvasElement);
        
        // Create a sprite with the Rive texture
        this.riveSprite = new PIXI.Sprite(this.riveTexture);
        
        // Position the sprite to cover the entire viewport
        this.riveSprite.width = window.innerWidth;
        this.riveSprite.height = window.innerHeight;
        
        // Add the sprite to the stage
        this.app.stage.addChild(this.riveSprite);
        
        // Keep texture in sync with Rive canvas animation
        this.app.ticker.add(() => {
            // Update the texture each frame so Rive animation is visible in Pixi
            this.riveSprite.texture.update();
        });
        
        // Handle resize events
        window.addEventListener('resize', () => this.handleResize());
    }

    private handleResize(): void {
        // Update sprite dimensions to match viewport
        this.riveSprite.width = window.innerWidth;
        this.riveSprite.height = window.innerHeight;
    }

    public getSprite(): PIXI.Sprite {
        return this.riveSprite;
    }

    public getTexture(): PIXI.Texture {
        return this.riveTexture;
    }

    public cleanup(): void {
        // Note: We don't cleanup riveCanvas here since it's managed externally
        if (this.riveSprite.parent) {
            this.riveSprite.parent.removeChild(this.riveSprite);
        }
        this.riveSprite.destroy();
        this.riveTexture.destroy();
    }
}
