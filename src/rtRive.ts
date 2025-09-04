import * as PIXI from 'pixi.js';
import { RiveCanvas } from './riveCanvas';

export class RtRive {
    private app: PIXI.Application;
    private riveCanvas: RiveCanvas;
    private riveTexture: PIXI.Texture;
    private riveRenderTexture: PIXI.RenderTexture;
    private persistentSprite: PIXI.Sprite;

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
        
        // Create persistent sprite once to avoid per-frame object creation/destruction
        this.persistentSprite = new PIXI.Sprite(this.riveTexture);
        this.persistentSprite.width = app.renderer.width;
        this.persistentSprite.height = app.renderer.height;
        
        // Keep texture in sync with Rive canvas animation
        this.app.ticker.add(() => {
            try {
                // Update the texture each frame so Rive animation is visible in Pixi
                this.riveTexture.update();

                const base = this.riveTexture.baseTexture;
                if (!base || !base.valid || base.width === 0 || base.height === 0) {
                    return; // Skip this frame while texture is not ready (e.g., during resize)
                }

                // Render the updated texture to the render texture using persistent sprite
                this.app.renderer.render(this.persistentSprite, { renderTexture: this.riveRenderTexture });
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
        
        // Update persistent sprite dimensions to match new render texture size
        this.persistentSprite.width = this.app.renderer.width;
        this.persistentSprite.height = this.app.renderer.height;
    }

    public getTexture(): PIXI.Texture {
        return this.riveTexture;
    }

    public getRenderTexture(): PIXI.RenderTexture {
        return this.riveRenderTexture;
    }

    public prewarm(): void {
        try {
            this.riveTexture.update();
            const base = this.riveTexture.baseTexture;
            if (!base || !base.valid || base.width === 0 || base.height === 0) return;
            this.app.renderer.render(this.persistentSprite, { renderTexture: this.riveRenderTexture });
        } catch {}
    }

    public cleanup(): void {
        // Note: We don't cleanup riveCanvas here since it's managed externally
        this.persistentSprite.destroy();
        this.riveTexture.destroy();
        this.riveRenderTexture.destroy();
    }
}
