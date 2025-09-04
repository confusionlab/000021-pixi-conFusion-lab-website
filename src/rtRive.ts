import * as PIXI from 'pixi.js';
import { RiveCanvas } from './riveCanvas';

export class RtRive {
    private app: PIXI.Application;
    private riveCanvas: RiveCanvas;
    private riveTexture: PIXI.Texture;
    private riveRenderTexture: PIXI.RenderTexture;
    private persistentSprite: PIXI.Sprite;
    private isSafari: boolean;
    private sourceCanvas: HTMLCanvasElement;
    private mirror2dCanvas?: HTMLCanvasElement;
    private mirror2dCtx?: CanvasRenderingContext2D | null;

    constructor(app: PIXI.Application, riveCanvas: RiveCanvas) {
        this.app = app;
        this.riveCanvas = riveCanvas;
        this.isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
        
        // Get the Rive canvas element
        const riveCanvasElement = this.riveCanvas.getCanvas();
        this.sourceCanvas = riveCanvasElement;
        
        // Safari fallback: mirror WebGL canvas into a 2D canvas to avoid texImage2D issues
        if (this.isSafari) {
            const mirror = document.createElement('canvas');
            mirror.width = riveCanvasElement.width;
            mirror.height = riveCanvasElement.height;
            const ctx = mirror.getContext('2d', { alpha: true });
            this.mirror2dCanvas = mirror;
            this.mirror2dCtx = ctx;
            this.sourceCanvas = mirror;
        }
        
        // Create a texture from the Rive canvas
        this.riveTexture = PIXI.Texture.from(this.sourceCanvas);
        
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
                // Safari: copy Rive WebGL canvas into 2D mirror before updating texture
                if (this.isSafari && this.mirror2dCanvas && this.mirror2dCtx) {
                    const src = this.riveCanvas.getCanvas();
                    if (this.mirror2dCanvas.width !== src.width || this.mirror2dCanvas.height !== src.height) {
                        this.mirror2dCanvas.width = src.width;
                        this.mirror2dCanvas.height = src.height;
                    }
                    this.mirror2dCtx.clearRect(0, 0, this.mirror2dCanvas.width, this.mirror2dCanvas.height);
                    this.mirror2dCtx.drawImage(src, 0, 0);
                }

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

        // Keep mirror canvas in sync with Rive canvas backing store size
        if (this.isSafari && this.mirror2dCanvas) {
            const src = this.riveCanvas.getCanvas();
            this.mirror2dCanvas.width = src.width;
            this.mirror2dCanvas.height = src.height;
        }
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
