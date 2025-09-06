import * as PIXI from 'pixi.js';
import { getCappedSize, DEFAULT_MAX_RENDER_DIMENSION } from './resolution';
import { resizeCombinePass, type CombineContext } from '../rt/rtCombine';
import { resizePixiGraphicContext, type PixiGraphicContext } from '../rt/rtPixiGraphic';
import { refreshDebugTextures, handleDebugResize, type DebugSystemContext } from '../dev/debugSystem';
import { handleInputResize, type InputManagerContext } from './inputManager';
import { labelRenderTexture } from '../dev/renderTexturePerformanceMonitor';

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
    const capped = getCappedSize(window.innerWidth, window.innerHeight, ctx.maxRenderDimension);
    app.renderer.resize(capped.width, capped.height);
    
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
    blurMapCombine: CombineContext
): void {
    // Resize the combine passes
    resizeCombinePass(app, mainCombine);
    resizeCombinePass(app, shadingCombine);
    resizeCombinePass(app, blurMapCombine);
    
    // Re-label render textures for debugging
    labelRenderTexture(mainCombine.rtCombined, 'CombinedMain');
    labelRenderTexture(shadingCombine.rtCombined, 'CombinedShading');
    labelRenderTexture(blurMapCombine.rtCombined, 'CombinedBlurMap');
}

/**
 * Resizes all Rive canvases and render textures.
 */
export function resizeRiveComponents(
    canvasMainRive: any,
    canvasShadingRive: any,
    canvasBlurMapRive: any,
    rtMainRive: any,
    rtShadingRive: any,
    rtBlurMapRive: any
): void {
    // Pause Rive during heavy resize work
    canvasMainRive.pause();
    canvasShadingRive.pause();
    canvasBlurMapRive.pause();

    // Ensure Rive render targets stay in sync with new renderer dimensions
    rtMainRive.resize();
    rtShadingRive.resize();
    rtBlurMapRive.resize();
}

/**
 * Resumes Rive canvases after resize.
 */
export function resumeRiveComponents(
    canvasMainRive: any,
    canvasShadingRive: any,
    canvasBlurMapRive: any
): void {
    canvasMainRive.resume();
    canvasShadingRive.resume();
    canvasBlurMapRive.resume();
}

/**
 * Resizes the pipeline and updates resources.
 */
export function resizePipeline(
    app: PIXI.Application,
    pipeline: any,
    mainCombine: CombineContext,
    shadingCombine: CombineContext,
    blurMapCombine: CombineContext,
    pixiGraphic: PixiGraphicContext
): void {
    if (!pipeline) return;

    // Resize Pixi graphic context
    resizePixiGraphicContext(app, pixiGraphic);

    // Update pipeline resource keys to point to resized textures
    pipeline.registerResource('rtMain', mainCombine.rtCombined);
    pipeline.registerResource('rtShading', shadingCombine.rtCombined);
    pipeline.registerResource('rtBlurMap', blurMapCombine.rtCombined);
    pipeline.registerResource('rtBlurMapPixi', pixiGraphic.rtBlurMapPixi);

    // Note: Individual Rive render textures are no longer registered for debugging
    // Only the combined versions (Pixi + Rive) are used for cleaner debugging

    // Ensure shading pass uses the new shading texture
    const shadingCtx = pipeline.getPassContext('shadingPost');
    if (shadingCtx) {
        shadingCtx.rtShading = shadingCombine.rtCombined;
        shadingCtx.sourceSprite.texture = shadingCombine.rtCombined;
    }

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
    mainCombine: CombineContext,
    shadingCombine: CombineContext,
    blurMapCombine: CombineContext,
    pipeline?: any
): boolean {
    if (!__DEV__) return false;

    // Handle debug system resize
    const shouldRestoreVisibility = !!debugSystem.debugSprite && debugSystem.debugSprite.visible;

    // Refresh debug textures to use resized render textures
    refreshDebugTextures(app, debugSystem, pixiGraphic, mainCombine, shadingCombine, blurMapCombine, pipeline);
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
    mainCombine: CombineContext,
    shadingCombine: CombineContext,
    blurMapCombine: CombineContext,
    pixiGraphic: PixiGraphicContext,
    debugSystem: DebugSystemContext,
    inputManager: InputManagerContext,
    pipeline: any,
    canvasMainRive: any,
    canvasShadingRive: any,
    canvasBlurMapRive: any,
    rtMainRive: any,
    rtShadingRive: any,
    rtBlurMapRive: any,
    updateCombinedContent: () => void,
    updateShadingCombinedContent: () => void,
    updateBlurMapCombinedContent: () => void
): void {
    // Resize renderer
    const capped = resizeRenderer(app, ctx);
    
    // Resize combine passes
    resizeCombinePasses(app, mainCombine, shadingCombine, blurMapCombine);
    
    // Resize Rive components
    resizeRiveComponents(canvasMainRive, canvasShadingRive, canvasBlurMapRive, rtMainRive, rtShadingRive, rtBlurMapRive);
    
    // Resize pipeline
    resizePipeline(app, pipeline, mainCombine, shadingCombine, blurMapCombine, pixiGraphic);
    
    // Handle debug system resize
    handleDebugSystemResize(app, debugSystem, pixiGraphic, mainCombine, shadingCombine, blurMapCombine, pipeline);
    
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
            resumeRiveComponents(canvasMainRive, canvasShadingRive, canvasBlurMapRive);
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
