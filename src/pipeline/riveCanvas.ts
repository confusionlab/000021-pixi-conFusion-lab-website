import { Rive, Layout, Fit, Alignment } from '@rive-app/canvas';
import { DEFAULT_MAX_RENDER_DIMENSION, getCappedSize } from './resolution';
import * as PIXI from 'pixi.js';
import { RtRive } from '../rt/rtRive';

export class RiveCanvas {
    private canvas: HTMLCanvasElement;
    private rive: Rive | null = null;
    private passesValue: number;
    private mouseXProperty: any = null;
    private mouseYProperty: any = null;
    private devicePixelRatio: number = 1;
    private renderScale: number = 0.001;
    private maxRenderDimension: number = DEFAULT_MAX_RENDER_DIMENSION;
    private lastMouseCssX: number = 0;
    private lastMouseCssY: number = 0;
    private lastNormalize: boolean = true;
    private resizeDebounceId: number | null = null;
    private isPaused: boolean = false;
    private riveFileUrl: string;

    constructor(id: string, passes: number, renderScale: number = 1, maxRenderDimension: number = DEFAULT_MAX_RENDER_DIMENSION, mountContainer?: HTMLElement, riveFileUrl: string = '/rive/pixitest.riv') {
        this.passesValue = passes;
        this.devicePixelRatio = 1; // Force pixel density to 1 for consistency
        this.renderScale = Math.max(0.1, Math.min(renderScale, 1));
        this.maxRenderDimension = maxRenderDimension;
        this.riveFileUrl = riveFileUrl;
        
        // Create canvas element
        this.canvas = document.createElement('canvas');
        this.canvas.id = id;
        
        // Set canvas size with consistent dimensions
        this.setCanvasSize();
        this.lastMouseCssX = window.innerWidth / 2;
        this.lastMouseCssY = window.innerHeight / 2;
        this.lastNormalize = true;
        
        // Set CSS size to fill parent container while keeping internal resolution capped for performance
        this.canvas.style.width = '100%';
        this.canvas.style.height = '100%';
        this.canvas.style.display = 'block';
        this.canvas.style.position = 'absolute';
        this.canvas.style.top = '0';
        this.canvas.style.left = '0';
        this.canvas.style.pointerEvents = 'none'; // Disable pointer events on individual canvases
        // this.canvas.style.visibility = 'hidden';
        this.canvas.style.opacity = '0';

        // Add canvas to provided container if available, otherwise fallback
        const container = mountContainer || document.getElementById('canvas-container');
        if (container) {
            container.appendChild(this.canvas);
        } else {
            document.body.appendChild(this.canvas); // Fallback
        }
        
        // Load and display Rive content
        this.loadRive();
        
        // Handle resize events (debounced)
        window.addEventListener('resize', () => this.onResize());
    }

    private async loadRive(): Promise<void> {
        try {
            // Load the Rive file with data binding enabled
            this.rive = new Rive({
                src: this.riveFileUrl,
                canvas: this.canvas,
                autoplay: true,
                stateMachines: 'State Machine 1', // You can adjust this based on your .riv file
                autoBind: true, // Enable data binding to get access to view model instance
                layout: new Layout({ fit: Fit.Cover, alignment: Alignment.Center }),
                onLoad: () => {
                    // Set the passes input after Rive is loaded
                    this.setPassesInput();
                    
                    // Setup data binding for mouse coordinates
                    this.setupMouseDataBinding();
                    // Enforce DPR 1 if supported to keep render cost stable
                    try {
                        if (this.rive && typeof (this.rive as any).setDevicePixelRatio === 'function') {
                            (this.rive as any).setDevicePixelRatio(1);
                        }
                    } catch {}
                    // Ensure Rive drawing surface matches current canvas dimensions
                    this.resizeRiveToCanvas();
                }
            });
            

            
        } catch (error) {
            console.error('Failed to load Rive file:', error);
        }
    }

    private onResize(): void {
        if (this.resizeDebounceId !== null) {
            clearTimeout(this.resizeDebounceId);
        }
        this.resizeDebounceId = window.setTimeout(() => {
            this.resizeDebounceId = null;
            this.handleResize();
        }, 200);
    }

    private handleResize(): void {
        this.setCanvasSize();
        
        // Update CSS size to fill parent container
        this.canvas.style.width = '100%';
        this.canvas.style.height = '100%';
        // Inform Rive runtime that the canvas size changed
        this.resizeRiveToCanvas();
        
        // Avoid resizing drawing surface to CSS DPR; keep DPR at 1 if supported
        try {
            if (this.rive && typeof (this.rive as any).setDevicePixelRatio === 'function') {
                (this.rive as any).setDevicePixelRatio(1);
            }
        } catch {}
        // Re-apply last mouse position so normalization recomputes against new size
        requestAnimationFrame(() => {
            this.updateMousePosition(this.lastMouseCssX, this.lastMouseCssY, this.lastNormalize);
        });
    }

    public pause(): void {
        this.isPaused = true;
        try {
            if (this.rive && typeof (this.rive as any).pause === 'function') {
                (this.rive as any).pause();
            } else if (this.rive && typeof (this.rive as any).stop === 'function') {
                (this.rive as any).stop();
            }
        } catch {}
    }

    public resume(): void {
        this.isPaused = false;
        try {
            if (this.rive && typeof (this.rive as any).play === 'function') {
                (this.rive as any).play();
            }
        } catch {}
    }

    private setCanvasSize(): void {
        // Cap the canvas backing resolution by maxRenderDimension
        const capped = getCappedSize(window.innerWidth, window.innerHeight, this.maxRenderDimension);
        this.canvas.width = Math.max(1, Math.round(capped.width * this.renderScale));
        this.canvas.height = Math.max(1, Math.round(capped.height * this.renderScale));
        
        // CSS size stays 100% to upscale in layout
        // No need to update CSS size here since it's relative
    }

    public getCanvas(): HTMLCanvasElement {
        return this.canvas;
    }

    public setPasses(value: number): void {
        this.passesValue = value;
        
        // Set the input immediately if Rive is loaded
        if (this.rive) {
            this.setPassesInput();
        }
    }

    public getPasses(): number {
        return this.passesValue;
    }

    public setZIndex(zIndex: number): void {
        // Z-index is now managed by CSS, but we can still set it dynamically if needed
        this.canvas.style.zIndex = zIndex.toString();
    }

    public setVisible(visible: boolean): void {
        this.canvas.style.opacity = visible ? '1' : '0';
    }

    private setPassesInput(): void {
        if (this.rive) {
            try {
                // Get the inputs via the name of the state machine
                const inputs = (this.rive as any).stateMachineInputs('State Machine 1');
                
                if (inputs) {
                    // Find the "Passes" input
                    const passesInput = inputs.find((i: any) => i.name === 'Passes');
                    
                    if (passesInput) {
                        // Set the value of the Passes input
                        passesInput.value = this.passesValue;
                    } else {
                        console.warn(`Passes input not found in state machine for ${this.canvas.id}`);
                    }
                } else {
                    console.warn(`Could not get state machine inputs for ${this.canvas.id}`);
                }
                
            } catch (error) {
                console.warn(`Could not set Passes input for ${this.canvas.id}:`, error);
            }
        }
    }

    public testInputSetting(): void {
        if (this.rive) {
            this.setPassesInput();
        } else {
            console.warn(`Rive not loaded yet`);
        }
    }

    public cleanup(): void {
        if (this.rive) {
            this.rive.stop();
            this.rive = null;
        }
        if (this.canvas.parentNode) {
            this.canvas.parentNode.removeChild(this.canvas);
        }
    }

    private setupMouseDataBinding(): void {
        if (!this.rive) return;

        try {
            // Get the auto-bound view model instance
            const vmi = (this.rive as any).viewModelInstance;
            
            if (vmi) {
                // Try to get existing mouseX and mouseY properties, or create them if they don't exist
                try {
                    this.mouseXProperty = vmi.number("mouseX");
                } catch (e) {
                    // mouseX property not found, will need to be created in Rive editor
                }
                
                try {
                    this.mouseYProperty = vmi.number("mouseY");
                } catch (e) {
                    // mouseY property not found, will need to be created in Rive editor
                }
                
                
                
            } else {
                console.warn(`No view model instance available for ${this.canvas.id}`);
            }
            
        } catch (error) {
            console.warn(`Could not setup mouse data binding for ${this.canvas.id}:`, error);
        }
    }

    public updateMousePosition(x: number, y: number, normalize: boolean = false): void {
        // Cache last known CSS-space mouse position and mode for resize reapplication
        this.lastMouseCssX = x;
        this.lastMouseCssY = y;
        this.lastNormalize = normalize;
        // If normalize is requested, compute 0..1 based on the visible artboard region
        // under Fit.Cover + Alignment.Center so screen 0..1 maps 1:1 to the visible area.
        if (normalize) {
            const rect = this.canvas.getBoundingClientRect();
            const cssNormX = (x - rect.left) / rect.width;
            const cssNormY = (y - rect.top) / rect.height;
            const artboardWidth = this.rive ? (this.rive as any).artboardWidth as number : 0;
            const artboardHeight = this.rive ? (this.rive as any).artboardHeight as number : 0;
            if (artboardWidth > 0 && artboardHeight > 0) {
                // Fit.Cover scale in CSS pixels
                const scale = Math.max(rect.width / artboardWidth, rect.height / artboardHeight);
                // Size of the visible artboard portion in artboard units
                const visibleArtW = rect.width / scale;
                const visibleArtH = rect.height / scale;
                // Center-aligned: compute left/top of visible window in artboard units
                const artLeft = (artboardWidth - visibleArtW) * 0.5;
                const artTop = (artboardHeight - visibleArtH) * 0.5;
                // Map screen 0..1 to artboard coordinates across the visible region
                const artX = artLeft + cssNormX * visibleArtW;
                const artY = artTop + cssNormY * visibleArtH;
                if (this.mouseXProperty) {
                    this.mouseXProperty.value = artX;
                }
                if (this.mouseYProperty) {
                    this.mouseYProperty.value = artY;
                }
                return;
            }
            // Fallback: CSS-normalized 0..1 if artboard size unavailable
            if (this.mouseXProperty) {
                this.mouseXProperty.value = cssNormX;
            }
            if (this.mouseYProperty) {
                this.mouseYProperty.value = cssNormY;
            }
            return;
        }

        // Otherwise, convert to canvas pixel coordinates (device pixels)
        const canvasCoords = this.convertToCanvasCoordinates(x, y);
        const finalX = canvasCoords.x;
        const finalY = canvasCoords.y;
        if (this.mouseXProperty) {
            this.mouseXProperty.value = finalX;
        }
        if (this.mouseYProperty) {
            this.mouseYProperty.value = finalY;
        }
    }

    public getCanvasDimensions(): { width: number, height: number, devicePixelRatio: number } {
        return {
            width: this.canvas.width,
            height: this.canvas.height,
            devicePixelRatio: this.devicePixelRatio
        };
    }

    private resizeRiveToCanvas(): void {
        try {
            if (!this.rive) return;
            const anyRive = this.rive as any;
            // Ensure DPR is locked at 1 for predictable cost
            if (typeof anyRive.setDevicePixelRatio === 'function') {
                anyRive.setDevicePixelRatio(1);
            }
            // Resize backing store to match canvas and DPR
            if (typeof anyRive.resizeDrawingSurfaceToCanvas === 'function') {
                anyRive.resizeDrawingSurfaceToCanvas(1);
            }
            // Update layout to the new canvas size
            if (typeof anyRive.resizeToCanvas === 'function') {
                anyRive.resizeToCanvas();
            }
        } catch {}
    }

    private convertToCanvasCoordinates(cssX: number, cssY: number): { x: number, y: number } {
        // Get the canvas bounding rect to account for any CSS transforms or positioning
        const rect = this.canvas.getBoundingClientRect();
        
        // Calculate the scale factor between CSS and canvas coordinates
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;
        
        // Convert CSS coordinates to canvas coordinates
        const canvasX = (cssX - rect.left) * scaleX;
        const canvasY = (cssY - rect.top) * scaleY;
        
        return { x: canvasX, y: canvasY };
    }
}

/**
 * Interface for Rive canvas management context
 */
export interface RiveCanvasManagerContext {
    canvasMainRive: RiveCanvas;
    canvasShadingRive: RiveCanvas;
    canvasBlurMapRive: RiveCanvas;
    rtMainRive: RtRive;
    rtShadingRive: RtRive;
    rtBlurMapRive: RtRive;
    useRive: boolean;
    riveOnTop: boolean;
}

/**
 * Creates a Rive canvas manager context for handling all Rive canvas operations.
 */
export function createRiveCanvasManager(
    app: PIXI.Application,
    mountContainer: HTMLElement,
    maxRenderDimension: number = DEFAULT_MAX_RENDER_DIMENSION,
    riveFileUrl: string = 'https://confusion-lab-graphics.vercel.app/rive/confusion_lab_landing_page.riv',
    scaleRiveMain: number = 0.5,
    scaleRiveShading: number = 0.25,
    scaleRiveBlurMap: number = 0.25
): RiveCanvasManagerContext {
    // Initialize Rive canvases (explicit render scales)
    const canvasMainRive = new RiveCanvas('rive-canvas-main', 1, scaleRiveMain, maxRenderDimension, mountContainer, riveFileUrl);
    const canvasShadingRive = new RiveCanvas('rive-canvas-shading', 2, scaleRiveShading, maxRenderDimension, mountContainer, riveFileUrl);
    const canvasBlurMapRive = new RiveCanvas('rive-canvas-blurmap', 3, scaleRiveBlurMap, maxRenderDimension, mountContainer, riveFileUrl);

    // Initialize Rive texture integrations with Pixi for different layers
    const rtMainRive = new RtRive(app, canvasMainRive);
    const rtShadingRive = new RtRive(app, canvasShadingRive);
    const rtBlurMapRive = new RtRive(app, canvasBlurMapRive);

    // Prewarm to eliminate first-use spikes
    rtMainRive.prewarm();
    rtShadingRive.prewarm();
    rtBlurMapRive.prewarm();

    return {
        canvasMainRive,
        canvasShadingRive,
        canvasBlurMapRive,
        rtMainRive,
        rtShadingRive,
        rtBlurMapRive,
        useRive: true,
        riveOnTop: true
    };
}

/**
 * Sets up Rive canvas layering and event delegation.
 */
export function setupRiveCanvasLayering(ctx: RiveCanvasManagerContext): void {
    // Z-index is now managed by CSS for consistent layering
    // No need for event delegation overlay anymore - using data binding instead
}

/**
 * Pauses all Rive canvases during heavy operations like resize.
 */
export function pauseRiveCanvases(ctx: RiveCanvasManagerContext): void {
    ctx.canvasMainRive.pause();
    ctx.canvasShadingRive.pause();
    ctx.canvasBlurMapRive.pause();
}

/**
 * Resumes all Rive canvases after heavy operations.
 */
export function resumeRiveCanvases(ctx: RiveCanvasManagerContext): void {
    ctx.canvasMainRive.resume();
    ctx.canvasShadingRive.resume();
    ctx.canvasBlurMapRive.resume();
}

/**
 * Resizes all Rive canvases and render textures.
 */
export function resizeRiveCanvases(ctx: RiveCanvasManagerContext): void {
    // Pause Rive during heavy resize work
    pauseRiveCanvases(ctx);

    // Ensure Rive render targets stay in sync with new renderer dimensions
    ctx.rtMainRive.resize();
    ctx.rtShadingRive.resize();
    ctx.rtBlurMapRive.resize();
}

/**
 * Updates mouse positions across all Rive canvases.
 */
export function updateRiveMousePositions(
    ctx: RiveCanvasManagerContext,
    mouseX: number,
    mouseY: number,
    normalize: boolean = false
): void {
    ctx.canvasMainRive.updateMousePosition(mouseX, mouseY, normalize);
    ctx.canvasShadingRive.updateMousePosition(mouseX, mouseY, normalize);
    ctx.canvasBlurMapRive.updateMousePosition(mouseX, mouseY, normalize);
}

/**
 * Toggles Rive on/off for all canvases.
 */
export function toggleRive(ctx: RiveCanvasManagerContext): boolean {
    ctx.useRive = !ctx.useRive;
    console.log(`Rive ${ctx.useRive ? 'enabled' : 'disabled'}`);
    return ctx.useRive;
}

/**
 * Toggles which layer is on top (Rive or Pixi).
 */
export function toggleRiveLayerOrder(ctx: RiveCanvasManagerContext): boolean {
    ctx.riveOnTop = !ctx.riveOnTop;
    console.log(`Rive is now ${ctx.riveOnTop ? 'on top' : 'on bottom'}`);
    return ctx.riveOnTop;
}

/**
 * Gets the current state of Rive canvases.
 */
export function getRiveState(ctx: RiveCanvasManagerContext): { useRive: boolean; riveOnTop: boolean } {
    return {
        useRive: ctx.useRive,
        riveOnTop: ctx.riveOnTop
    };
}

/**
 * Updates all Rive textures for rendering.
 */
export function updateRiveTextures(ctx: RiveCanvasManagerContext): void {
    ctx.rtMainRive.updateTexture();
    ctx.rtShadingRive.updateTexture();
    ctx.rtBlurMapRive.updateTexture();
}

/**
 * Cleans up all Rive canvas resources.
 */
export function cleanupRiveCanvases(ctx: RiveCanvasManagerContext): void {
    ctx.rtMainRive.cleanup();
    ctx.rtShadingRive.cleanup();
    ctx.rtBlurMapRive.cleanup();
    ctx.canvasMainRive.cleanup();
    ctx.canvasShadingRive.cleanup();
    ctx.canvasBlurMapRive.cleanup();
}
