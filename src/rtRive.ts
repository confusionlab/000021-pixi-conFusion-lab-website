import * as PIXI from 'pixi.js';
import { RiveCanvas } from './riveCanvas';

export class RtRive {
    private app: PIXI.Application;
    private riveCanvas: RiveCanvas;
    private riveTexture: PIXI.Texture;
    private riveRenderTexture: PIXI.RenderTexture;
    private persistentSprite: PIXI.Sprite;
    private isSafariLike: boolean;
    private useCanvasCopyFallback: boolean;
    private copyCanvas?: HTMLCanvasElement;
    private copyCtx2d?: CanvasRenderingContext2D | null;

    constructor(app: PIXI.Application, riveCanvas: RiveCanvas) {
        this.app = app;
        this.riveCanvas = riveCanvas;
        const ua = navigator.userAgent;
        const isWebKit = /AppleWebKit/i.test(ua);
        const isChromeFamily = /(Chrome|CriOS|Edg\//i).test(ua);
        const isFirefoxiOS = /FxiOS/i.test(ua);
        this.isSafariLike = isWebKit && !isChromeFamily && !isFirefoxiOS;
        this.useCanvasCopyFallback = this.isSafariLike;
        
        // Get the Rive canvas element
        const riveCanvasElement = this.riveCanvas.getCanvas();

        // On Safari/WebKit, using a WebGL canvas directly as a Pixi texture can fail to update.
        // Fallback: blit the Rive canvas into a 2D canvas each frame and use that as the source.
        if (this.useCanvasCopyFallback) {
            this.copyCanvas = document.createElement('canvas');
            this.copyCanvas.width = Math.max(1, riveCanvasElement.width);
            this.copyCanvas.height = Math.max(1, riveCanvasElement.height);
            this.copyCtx2d = this.copyCanvas.getContext('2d', { willReadFrequently: false });
            if (!this.copyCtx2d) {
                // If 2D context is unavailable, fall back to direct canvas texture
                this.useCanvasCopyFallback = false;
            }
        }

        // Create a texture from the chosen source
        this.riveTexture = PIXI.Texture.from(this.useCanvasCopyFallback && this.copyCanvas ? this.copyCanvas : riveCanvasElement);
        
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
                if (this.useCanvasCopyFallback && this.copyCtx2d && this.copyCanvas) {
                    // Resize copy canvas if Rive canvas backing size changed (e.g., on resize)
                    if (this.copyCanvas.width !== riveCanvasElement.width || this.copyCanvas.height !== riveCanvasElement.height) {
                        this.copyCanvas.width = Math.max(1, riveCanvasElement.width);
                        this.copyCanvas.height = Math.max(1, riveCanvasElement.height);
                    }
                    // Blit current Rive frame into 2D canvas
                    this.copyCtx2d.clearRect(0, 0, this.copyCanvas.width, this.copyCanvas.height);
                    this.copyCtx2d.drawImage(riveCanvasElement, 0, 0);
                }

                // Update the Pixi texture each frame so Rive animation is visible in Pixi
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

        // Keep copy canvas in sync with Rive canvas backing size
        if (this.useCanvasCopyFallback && this.copyCanvas) {
            const riveCanvasElement = this.riveCanvas.getCanvas();
            this.copyCanvas.width = Math.max(1, riveCanvasElement.width);
            this.copyCanvas.height = Math.max(1, riveCanvasElement.height);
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
