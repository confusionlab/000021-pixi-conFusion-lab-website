import * as PIXI from 'pixi.js';
import { getCappedSize, DEFAULT_MAX_RENDER_DIMENSION } from './resolution';
import { resizeCombinePass, type CombineContext } from '../rt/rtCombine';
import { resizePixiGraphicContext, type PixiGraphicContext } from '../rt/rtPixiGraphic';
import { refreshDebugTextures, handleDebugResize, type DebugSystemContext } from '../dev/debugSystem';
import { handleInputResize, type InputManagerContext } from './inputManager';
import { labelRenderTexture } from '../dev/renderTexturePerformanceMonitor';
import { pauseRiveCanvases, resumeRiveCanvases, resizeRiveCanvases, type RiveCanvasManagerContext } from './riveCanvas';

export interface ResizeManagerContext {
    isResizing: boolean;
    resizeDebounceId: number | null;
    maxRenderDimension: number;
    resizeHandler?: () => void;
}

/**
 * Creates a resize manager context for handling resize operations.
 */
export function createResizeManager(maxRenderDimension: number = DEFAULT_MAX_RENDER_DIMENSION): ResizeManagerContext {
    return {
        isResizing: false,
        resizeDebounceId: null,
        maxRenderDimension,
        resizeHandler: undefined,
    };
}

/**
 * Initializes the resize manager with event listeners.
 */
export function initializeResizeManager(
    app: PIXI.Application,
    ctx: ResizeManagerContext,
    onResize: () => void
): void {
    ctx.resizeHandler = onResize;
    
    // Handle resize events (debounced to avoid thrashing during interactive resize)
    ctx.resizeHandler();
    window.addEventListener('resize', () => handleResizeEvent(ctx));
    
    console.log('📐 Resize manager initialized');
}

/**
 * Handles resize events with debouncing.
 */
export function handleResizeEvent(ctx: ResizeManagerContext): void {
    // Mark as resizing immediately so per-frame work can early-out
    ctx.isResizing = true;
    if (ctx.resizeDebounceId !== null) {
        clearTimeout(ctx.resizeDebounceId);
    }
    // Coalesce multiple resize events into a single heavy resize
    ctx.resizeDebounceId = window.setTimeout(() => {
        ctx.resizeDebounceId = null;
        if (ctx.resizeHandler) {
            ctx.resizeHandler();
        }
    }, 200);
}

/**
 * Checks if the system is currently resizing.
 */
export function isResizing(ctx: ResizeManagerContext): boolean {
    return ctx.isResizing;
}

/**
 * Sets the resizing state.
 */
export function setResizing(ctx: ResizeManagerContext, resizing: boolean): void {
    ctx.isResizing = resizing;
}

/**
 * Resizes the PIXI application renderer.
 */
export function resizeRenderer(
    app: PIXI.Application,
    ctx: ResizeManagerContext
): { width: number; height: number } {
    const nativeWidth = window.innerWidth;
    const nativeHeight = window.innerHeight;
    const capped = getCappedSize(nativeWidth, nativeHeight, ctx.maxRenderDimension);

    // Renderer now matches native screen resolution for crisp overlay rendering
    app.renderer.resize(nativeWidth, nativeHeight);
    
    // Update CSS canvas size to fill parent container
    const canvas = app.view as HTMLCanvasElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    
    return capped;
}

/**
 * Resizes all combine passes.
 */
export function resizeCombinePasses(
    app: PIXI.Application,
    mainCombine: CombineContext,
    shadingCombine: CombineContext,
    blurMapCombine: CombineContext,
    targetWidth: number,
    targetHeight: number
): void {
    // Resize the combine passes
    resizeCombinePass(app, mainCombine, targetWidth, targetHeight);
    resizeCombinePass(app, shadingCombine, targetWidth, targetHeight);
    resizeCombinePass(app, blurMapCombine, targetWidth, targetHeight);
    
    // Re-label render textures for debugging
    labelRenderTexture(mainCombine.rtCombined, 'CombinedMain');
    labelRenderTexture(shadingCombine.rtCombined, 'CombinedShading');
    labelRenderTexture(blurMapCombine.rtCombined, 'CombinedBlurMap');
}

/**
 * Resizes all Rive canvases and render textures using the RiveCanvasManager.
 */
export function resizeRiveComponentsWithManager(riveCanvasManager: RiveCanvasManagerContext): void {
    resizeRiveCanvases(riveCanvasManager);
}

/**
 * Resumes Rive canvases after resize using the RiveCanvasManager.
 */
export function resumeRiveComponentsWithManager(riveCanvasManager: RiveCanvasManagerContext): void {
    resumeRiveCanvases(riveCanvasManager);
}

/**
 * Resizes the pipeline and updates resources.
 */
export function resizePipeline(
    app: PIXI.Application,
    pipeline: any,
    mainCombine: CombineContext | undefined,
    shadingCombine: CombineContext | undefined,
    blurMapCombine: CombineContext | undefined,
    pixiGraphic: PixiGraphicContext,
    targetWidth: number,
    targetHeight: number
): void {
    if (!pipeline) return;

    // Resize Pixi graphic context
    resizePixiGraphicContext(app, pixiGraphic, targetWidth, targetHeight);

    // Update pipeline resource keys to point to resized textures
    if (mainCombine && shadingCombine && blurMapCombine) {
        // Rive is enabled - use combined textures
        pipeline.registerResource('rtMainCombined', mainCombine.rtCombined);
        pipeline.registerResource('rtShadingCombined', shadingCombine.rtCombined);
        pipeline.registerResource('rtBlurMapCombined', blurMapCombine.rtCombined);
        
        // Ensure shading pass uses the new shading texture
        const shadingCtx = pipeline.getPassContext('shadingPost');
        if (shadingCtx) {
            shadingCtx.rtShading = shadingCombine.rtCombined;
            shadingCtx.sourceSprite.texture = shadingCombine.rtCombined;
        }
    } else {
        // Rive is disabled - use Pixi textures directly
        pipeline.registerResource('rtMainCombined', pixiGraphic.rtMainPixi);
        pipeline.registerResource('rtShadingCombined', pixiGraphic.rtShadingPixi);
        pipeline.registerResource('rtBlurMapCombined', pixiGraphic.rtBlurMapPixi);
        
        // Ensure shading pass uses the new shading texture
        const shadingCtx = pipeline.getPassContext('shadingPost');
        if (shadingCtx) {
            shadingCtx.rtShading = pixiGraphic.rtShadingPixi;
            shadingCtx.sourceSprite.texture = pixiGraphic.rtShadingPixi;
        }
    }
    
    pipeline.registerResource('rtBlurMapPixi', pixiGraphic.rtBlurMapPixi);

    // Note: Individual Rive render textures are no longer registered for debugging
    // Only the combined versions (Pixi + Rive) are used for cleaner debugging

    // Resize downstream passes
    pipeline.resizeAll();
}

/**
 * Handles debug system resize.
 */
export function handleDebugSystemResize(
    app: PIXI.Application,
    debugSystem: DebugSystemContext,
    pixiGraphic: PixiGraphicContext,
    mainCombine: CombineContext | undefined,
    shadingCombine: CombineContext | undefined,
    blurMapCombine: CombineContext | undefined,
    riveCanvasManager?: any,
    pipeline?: any
): boolean {
    if (!__DEV__) return false;

    // Handle debug system resize
    const shouldRestoreVisibility = !!debugSystem.debugSprite && debugSystem.debugSprite.visible;

    // Refresh debug textures to use resized render textures
    refreshDebugTextures(app, debugSystem, pixiGraphic, mainCombine, shadingCombine, blurMapCombine, riveCanvasManager, pipeline);
    handleDebugResize(app, debugSystem, shouldRestoreVisibility);

    return shouldRestoreVisibility;
}

/**
 * Performs GPU cleanup after resize.
 */
export function performGPUCleanup(app: PIXI.Application): void {
    // Proactively free unused GPU resources and reset GL state (helps Safari)
    try {
        const r: any = (app.renderer as any);
        if (r && r.textureGC && typeof r.textureGC.run === 'function') {
            r.textureGC.run();
        }
        if (r && typeof r.reset === 'function') {
            r.reset();
        }
    } catch {
        // Ignore cleanup errors
    }
}

/**
 * Handles input system resize.
 */
export function handleInputSystemResize(inputManager: InputManagerContext): void {
    // Recalculate mouse remapping after all sizes/textures are updated
    handleInputResize(inputManager);
}

/**
 * Performs a complete resize operation.
 */
export function performCompleteResize(
    app: PIXI.Application,
    ctx: ResizeManagerContext,
    mainCombine: CombineContext | undefined,
    shadingCombine: CombineContext | undefined,
    blurMapCombine: CombineContext | undefined,
    pixiGraphic: PixiGraphicContext,
    debugSystem: DebugSystemContext,
    inputManager: InputManagerContext,
    pipeline: any,
    riveCanvasManager: RiveCanvasManagerContext | undefined,
    updateCombinedContent: () => void,
    updateShadingCombinedContent: () => void,
    updateBlurMapCombinedContent: () => void
): void {
    // Resize renderer
    const capped = resizeRenderer(app, ctx);
    
    // Resize combine passes (only if they exist)
    if (mainCombine && shadingCombine && blurMapCombine) {
        resizeCombinePasses(app, mainCombine, shadingCombine, blurMapCombine, capped.width, capped.height);
    }
    
    // Resize Rive components (only if Rive is enabled)
    if (riveCanvasManager) {
        resizeRiveComponentsWithManager(riveCanvasManager);
    }
    
    // Resize pipeline
    resizePipeline(app, pipeline, mainCombine, shadingCombine, blurMapCombine, pixiGraphic, capped.width, capped.height);
    
    // Handle debug system resize
    handleDebugSystemResize(app, debugSystem, pixiGraphic, mainCombine, shadingCombine, blurMapCombine, riveCanvasManager, pipeline);
    
    // Perform GPU cleanup
    performGPUCleanup(app);
    
    // Set resizing state to false
    ctx.isResizing = false;
    
    // Handle input system resize
    handleInputSystemResize(inputManager);
    
    // Re-render containers and update combined textures
    updateCombinedContent();
    updateShadingCombinedContent();
    updateBlurMapCombinedContent();
    
    // Run the pipeline once with the refreshed resources
    if (pipeline) {
        pipeline.renderAll();
    }
    
    // Warm-up one frame after resize and resume Rive playback
    requestAnimationFrame(() => {
        try {
            updateCombinedContent();
            updateShadingCombinedContent();
            updateBlurMapCombinedContent();
            if (pipeline) pipeline.renderAll();
        } finally {
            if (riveCanvasManager) {
                resumeRiveComponentsWithManager(riveCanvasManager);
            }
        }
    });
}

/**
 * Updates the maximum render dimension.
 */
export function updateMaxRenderDimension(ctx: ResizeManagerContext, newMaxDimension: number): void {
    ctx.maxRenderDimension = newMaxDimension;
}

/**
 * Gets the current maximum render dimension.
 */
export function getMaxRenderDimension(ctx: ResizeManagerContext): number {
    return ctx.maxRenderDimension;
}

/**
 * Cleans up the resize manager resources.
 */
export function cleanupResizeManager(ctx: ResizeManagerContext): void {
    if (ctx.resizeDebounceId !== null) {
        clearTimeout(ctx.resizeDebounceId);
        ctx.resizeDebounceId = null;
    }
    
    ctx.resizeHandler = undefined;
}

declare const __DEV__: boolean;
