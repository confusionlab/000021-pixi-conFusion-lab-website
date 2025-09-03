import * as PIXI from 'pixi.js';
import { RiveCanvas } from './riveCanvas';

export class RtRive {
    private app: PIXI.Application;
    private riveCanvas: RiveCanvas;
    private riveTexture: PIXI.Texture;
    private riveRenderTexture: PIXI.RenderTexture;

    constructor(app: PIXI.Application, riveCanvas: RiveCanvas) {
        this.app = app;
        this.riveCanvas = riveCanvas;
        
        // Get the Rive canvas element
        const riveCanvasElement = this.riveCanvas.getCanvas();
        
        // Create a texture from the Rive canvas
        this.riveTexture = PIXI.Texture.from(riveCanvasElement);
        
        // Create a render texture with consistent dimensions from PIXI app
        this.riveRenderTexture = PIXI.RenderTexture.create({
            width: app.renderer.width,
            height: app.renderer.height
        });
        
        // Keep texture in sync with Rive canvas animation
        this.app.ticker.add(() => {
            try {
                // Update the texture each frame so Rive animation is visible in Pixi
                this.riveTexture.update();

                const base = this.riveTexture.baseTexture;
                if (!base || !base.valid || base.width === 0 || base.height === 0) {
                    return; // Skip this frame while texture is not ready (e.g., during resize)
                }

                // Render the updated texture to the render texture
                const sprite = new PIXI.Sprite(this.riveTexture);
                sprite.width = app.renderer.width;
                sprite.height = app.renderer.height;
                this.app.renderer.render(sprite, { renderTexture: this.riveRenderTexture });
                sprite.destroy();
            } catch (err) {
                // Guard against transient WebGL/texture errors during resize/context loss
                // Silently skip the frame to keep the app responsive
            }
        });
        
        // Handle resize events
        window.addEventListener('resize', () => this.handleResize());
    }

    private handleResize(): void {
        // Recreate render texture with consistent dimensions from PIXI app
        this.riveRenderTexture.destroy();
        this.riveRenderTexture = PIXI.RenderTexture.create({
            width: this.app.renderer.width,
            height: this.app.renderer.height
        });
    }

    public getTexture(): PIXI.Texture {
        return this.riveTexture;
    }

    public getRenderTexture(): PIXI.RenderTexture {
        return this.riveRenderTexture;
    }

    public cleanup(): void {
        // Note: We don't cleanup riveCanvas here since it's managed externally
        this.riveTexture.destroy();
        this.riveRenderTexture.destroy();
    }
}
