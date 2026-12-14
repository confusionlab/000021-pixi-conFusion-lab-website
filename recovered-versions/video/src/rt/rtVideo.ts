import * as PIXI from 'pixi.js';

/**
 * RtVideo - Video rendering for Pixi
 *
 * Implementation detail:
 * - We draw the HTMLVideoElement onto an offscreen canvas
 * - We create a PIXI texture from that canvas (CanvasResource)
 * - On each update, we blit the current video frame to the canvas and call texture.update()
 *
 * This avoids using Pixi's VideoResource entirely, preventing recursion/stack overflows
 * seen in some browsers/setups when combining manual and automatic updates.
 */
export class RtVideo {
    private app: PIXI.Application;
    private videoElement: HTMLVideoElement;
    private videoCanvas: HTMLCanvasElement;
    private videoCtx: CanvasRenderingContext2D | null;
    private videoTexture: PIXI.Texture;
    private videoRenderTexture: PIXI.RenderTexture;
    private persistentSprite: PIXI.Sprite;
    private isPlaying: boolean = false;

    constructor(app: PIXI.Application, videoSrc: string, autoplay: boolean = true, loop: boolean = true) {
        this.app = app;

        // Create and configure the video element (not added to DOM)
        this.videoElement = document.createElement('video');
        this.videoElement.preload = 'auto';
        this.videoElement.muted = true;
        this.videoElement.playsInline = true;
        this.videoElement.loop = loop;
        this.videoElement.crossOrigin = 'anonymous';

        // Create an offscreen canvas to draw video frames into
        this.videoCanvas = document.createElement('canvas');
        this.videoCanvas.width = app.renderer.width;
        this.videoCanvas.height = app.renderer.height;
        this.videoCtx = this.videoCanvas.getContext('2d', { alpha: true });
        if (this.videoCtx) {
            this.videoCtx.imageSmoothingEnabled = true;
        }

        // Create a PIXI texture from the offscreen canvas (CanvasResource)
        this.videoTexture = PIXI.Texture.from(this.videoCanvas);

        // Create a render texture for optional prewarm path
        this.videoRenderTexture = PIXI.RenderTexture.create({
            width: app.renderer.width,
            height: app.renderer.height
        });

        // Create persistent sprite once
        this.persistentSprite = new PIXI.Sprite(this.videoTexture);
        this.persistentSprite.interactive = false;
        this.persistentSprite.width = app.renderer.width;
        this.persistentSprite.height = app.renderer.height;

        // Set video source
        this.videoElement.src = videoSrc;
        console.log('🎥 RtVideo: Video source set to:', videoSrc);
        
        // Add event listeners for debugging
        this.videoElement.addEventListener('loadedmetadata', () => {
            console.log('🎥 Video metadata loaded:', {
                width: this.videoElement.videoWidth,
                height: this.videoElement.videoHeight,
                duration: this.videoElement.duration
            });
        });
        
        this.videoElement.addEventListener('canplay', () => {
            console.log('🎥 Video can play (readyState:', this.videoElement.readyState, ')');
        });
        
        this.videoElement.addEventListener('error', (e) => {
            console.error('🎥 Video error:', e, this.videoElement.error);
        });

        // Autoplay if requested (defer one frame to allow setup)
        if (autoplay) {
            requestAnimationFrame(() => {
                this.play();
            });
        }
    }

    public resize(): void { this.handleResize(); }

    private updateCallCount = 0;
    
    public updateTexture(): void {
        // Draw the current video frame to the canvas and update the PIXI texture
        if (!this.isPlaying || !this.videoCtx) {
            if (this.updateCallCount < 5) {
                console.log('🎥 updateTexture skipped:', { isPlaying: this.isPlaying, hasCtx: !!this.videoCtx });
                this.updateCallCount++;
            }
            return;
        }
        if (this.videoElement.readyState < 2) {
            if (this.updateCallCount < 5) {
                console.log('🎥 Video not ready:', this.videoElement.readyState);
                this.updateCallCount++;
            }
            return;
        }

        const vw = this.videoElement.videoWidth || this.app.renderer.width;
        const vh = this.videoElement.videoHeight || this.app.renderer.height;
        const cw = this.app.renderer.width;
        const ch = this.app.renderer.height;

        // Cover the canvas while preserving aspect ratio
        const videoAspect = vw / vh;
        const canvasAspect = cw / ch;
        let drawW: number, drawH: number, dx: number, dy: number;
        if (videoAspect > canvasAspect) {
            drawW = ch * videoAspect;
            drawH = ch;
            dx = (cw - drawW) * 0.5;
            dy = 0;
        } else {
            drawW = cw;
            drawH = cw / videoAspect;
            dx = 0;
            dy = (ch - drawH) * 0.5;
        }

        this.videoCtx.clearRect(0, 0, cw, ch);
        this.videoCtx.drawImage(this.videoElement, dx, dy, drawW, drawH);
        
        if (this.updateCallCount < 5) {
            console.log('🎥 Drew video frame to canvas:', { vw, vh, cw, ch, drawW, drawH });
            this.updateCallCount++;
        }
        
        try {
            this.videoTexture.update();
        } catch (e) {
            if (this.updateCallCount < 5) {
                console.error('🎥 Failed to update texture:', e);
            }
        }
    }

    private handleResize(): void {
        // Resize offscreen canvas and update sprite size
        this.videoCanvas.width = this.app.renderer.width;
        this.videoCanvas.height = this.app.renderer.height;
        if (this.videoCtx) {
            this.videoCtx.imageSmoothingEnabled = true;
        }
        this.persistentSprite.width = this.app.renderer.width;
        this.persistentSprite.height = this.app.renderer.height;
        try {
            this.videoTexture.update();
        } catch { }
    }

    public getTexture(): PIXI.Texture {
        return this.videoTexture;
    }

    public getRenderTexture(): PIXI.RenderTexture {
        return this.videoRenderTexture;
    }

    public prewarm(): void {
        // Draw one frame if available and render to the prewarm RT
        this.updateTexture();
        try {
            const base = this.videoTexture.baseTexture;
            if (!base || !base.valid || base.width === 0 || base.height === 0) return;
            this.app.renderer.render(this.persistentSprite, { renderTexture: this.videoRenderTexture });
        } catch { }
    }

    public play(): void {
        const playPromise = this.videoElement.play();
        if (playPromise !== undefined) {
            playPromise
                .then(() => {
                    this.isPlaying = true;
                    console.log('🎥 Video playing');
                })
                .catch(error => {
                    console.warn('🎥 Video play failed:', error);
                });
        }
    }

    public pause(): void {
        this.videoElement.pause();
        this.isPlaying = false;
        console.log('🎥 Video paused');
    }

    public setCurrentTime(time: number): void {
        this.videoElement.currentTime = time;
    }

    public getCurrentTime(): number {
        return this.videoElement.currentTime;
    }

    public getDuration(): number {
        return this.videoElement.duration;
    }

    public setVolume(volume: number): void {
        this.videoElement.volume = Math.max(0, Math.min(1, volume));
    }

    public setMuted(muted: boolean): void {
        this.videoElement.muted = muted;
    }

    public cleanup(): void {
        this.pause();
        this.persistentSprite.destroy();
        this.videoTexture.destroy(true);
        this.videoRenderTexture.destroy(true);
        this.videoElement.src = '';
        this.videoElement.load();
        this.videoCtx = null;
    }
}

