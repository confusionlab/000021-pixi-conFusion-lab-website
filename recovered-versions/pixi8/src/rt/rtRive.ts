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

        // In Pixi v8, renderer may not be initialized yet
        // Prefer renderer dimensions if available, otherwise fall back to the Rive canvas size
        const fallbackWidth = riveCanvasElement.width || riveCanvasElement.clientWidth || riveCanvasElement.offsetWidth || 800;
        const fallbackHeight = riveCanvasElement.height || riveCanvasElement.clientHeight || riveCanvasElement.offsetHeight || 600;
        const width = app.renderer?.width ?? fallbackWidth;
        const height = app.renderer?.height ?? fallbackHeight;

        // Create a render texture with consistent dimensions from PIXI app
        this.riveRenderTexture = PIXI.RenderTexture.create({
            width: width,
            height: height
        });

        // Create persistent sprite once to avoid per-frame object creation/destruction
        this.persistentSprite = new PIXI.Sprite(this.riveTexture);
        this.persistentSprite.eventMode = 'none';
        this.persistentSprite.width = width;
        this.persistentSprite.height = height;

        // Texture will be manually updated by the owner before use
    }

    public resize(): void { this.handleResize(); }

    public updateTexture(): void {
        try {
            this.riveTexture.update();
        } catch { }
    }

    private handleResize(): void {
        // Get current dimensions with fallback
        const canvas = this.riveCanvas.getCanvas();
        const fallbackWidth = canvas.width || canvas.clientWidth || canvas.offsetWidth || 800;
        const fallbackHeight = canvas.height || canvas.clientHeight || canvas.offsetHeight || 600;
        const width = this.app.renderer?.width ?? fallbackWidth;
        const height = this.app.renderer?.height ?? fallbackHeight;
        
        // Recreate render texture with consistent dimensions from PIXI app
        this.riveRenderTexture.destroy(true);
        this.riveRenderTexture = PIXI.RenderTexture.create({
            width: width,
            height: height
        });

        // Update persistent sprite dimensions to match new render texture size
        this.persistentSprite.width = width;
        this.persistentSprite.height = height;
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
            const source = (this.riveTexture as any).source ?? (this.riveTexture as any)._source ?? this.riveTexture.baseTexture;
            if (!source || source.width === 0 || source.height === 0) return;
            if (!this.app.renderer) return;
            this.app.renderer.render(this.persistentSprite, { target: this.riveRenderTexture as any } as any);
        } catch { }
    }

    public cleanup(): void {
        // Note: We don't cleanup riveCanvas here since it's managed externally
        this.persistentSprite.destroy();
        this.riveTexture.destroy();
        this.riveRenderTexture.destroy();
    }
}
