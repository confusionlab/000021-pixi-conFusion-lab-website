import * as PIXI from 'pixi.js';
import { RiveCanvas } from '../pipeline/riveCanvas';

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
        this.persistentSprite.interactive = false;
        this.persistentSprite.width = app.renderer.width;
        this.persistentSprite.height = app.renderer.height;

        // Texture will be manually updated by the owner before use
    }

    public resize(): void { this.handleResize(); }

    public updateTexture(): void {
        try {
            this.riveTexture.update();
        } catch { }
    }

    private handleResize(): void {
        // Recreate render texture with consistent dimensions from PIXI app
        this.riveRenderTexture.destroy(true);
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
        } catch { }
    }

    public cleanup(): void {
        // Note: We don't cleanup riveCanvas here since it's managed externally
        this.persistentSprite.destroy();
        this.riveTexture.destroy();
        this.riveRenderTexture.destroy();
    }
}
