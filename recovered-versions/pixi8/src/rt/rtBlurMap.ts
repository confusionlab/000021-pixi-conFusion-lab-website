import * as PIXI from 'pixi.js';

// Note: Default values are now centralized in sceneConfig.ts

export interface BlurMapPassContext {
    rtBlurMapCombined: PIXI.RenderTexture;
    blurFilter: PIXI.BlurFilter;
    tempRT: PIXI.RenderTexture;
    sourceSprite: PIXI.Sprite;
    copySprite: PIXI.Sprite;
    blurRadius: number;
    blurQuality: number;
}

export interface BlurMapPassOptions {
    blurRadius?: number;
    blurQuality?: number;
}

export function createBlurMapPass(app: PIXI.Application, sourceTexture: PIXI.RenderTexture, opts?: BlurMapPassOptions): BlurMapPassContext {
    const blurRadius = opts?.blurRadius ?? 0; // Will be overridden by context values
    const blurQuality = opts?.blurQuality ?? 2; // Will be overridden by context values

    // Create blur filter
    const blurFilter = new PIXI.BlurFilter();
    blurFilter.strength = blurRadius;
    blurFilter.quality = blurQuality;
    // Avoid clipping by alpha/edges: add padding and clamp sampling at edges
    const computePadding = (radius: number, quality: number) => Math.max(2, Math.ceil(radius * Math.max(1, quality)) * 2 + 2);
    blurFilter.padding = computePadding(blurRadius, blurQuality);
    // Try to enable edge repeat if available (Pixi v7)
    if ((blurFilter as any).repeatEdgePixels !== undefined) {
        (blurFilter as any).repeatEdgePixels = true;
    }

    // Create temporary render texture for blur pass
    const tempRT = PIXI.RenderTexture.create({
        width: sourceTexture.width,
        height: sourceTexture.height,
    });

    // Sprites used for the two-pass process
    const sourceSprite = new PIXI.Sprite(sourceTexture);
    sourceSprite.eventMode = 'none';
    sourceSprite.filters = [blurFilter];
    const copySprite = new PIXI.Sprite(tempRT);
    copySprite.eventMode = 'none';

    return {
        rtBlurMapCombined: sourceTexture,
        blurFilter,
        tempRT,
        sourceSprite,
        copySprite,
        blurRadius,
        blurQuality,
    };
}

export function renderBlurMapPass(app: PIXI.Application, ctx: BlurMapPassContext): void {
    // Check if the combined texture is available
    if (!ctx.rtBlurMapCombined) {
        console.warn('BlurMapPass: rtBlurMapCombined texture not available during render');
        return;
    }

    // Skip blur if radius is 0 (no blur needed)
    if (ctx.blurRadius === 0) {
        return;
    }

    // Ensure sprites use current textures
    if (ctx.sourceSprite.texture !== ctx.rtBlurMapCombined) {
        ctx.sourceSprite.texture = ctx.rtBlurMapCombined;
    }
    if (ctx.copySprite.texture !== ctx.tempRT) {
        ctx.copySprite.texture = ctx.tempRT;
    }

    // Update blur filter with current parameters
    ctx.blurFilter.strength = ctx.blurRadius;
    ctx.blurFilter.quality = ctx.blurQuality;

    // Recompute padding in case blur strength/quality changed
    const computePadding = (radius: number, quality: number) => Math.max(2, Math.ceil(radius * Math.max(1, quality)) * 2 + 2);
    ctx.blurFilter.padding = computePadding(ctx.blurRadius, ctx.blurQuality);

    // Pass 1: render source with blur filter to tempRT
    app.renderer.render(ctx.sourceSprite, { target: ctx.tempRT as any, clear: true } as any);

    // Pass 2: copy tempRT back into rtBlurMapCombined (no filters)
    const previousFilters = ctx.copySprite.filters;
    ctx.copySprite.filters = null;
    app.renderer.render(ctx.copySprite, { target: ctx.rtBlurMapCombined as any, clear: true } as any);
    ctx.copySprite.filters = previousFilters as any || null;
}

export function resizeBlurMapPass(app: PIXI.Application, ctx: BlurMapPassContext): void {
    // Check if the combined texture is available
    if (!ctx.rtBlurMapCombined) {
        console.warn('BlurMapPass: rtBlurMapCombined texture not available during resize');
        return;
    }

    // Recreate tempRT to match new size
    ctx.copySprite.texture = PIXI.Texture.EMPTY;
    ctx.tempRT.destroy(true);
    ctx.tempRT = PIXI.RenderTexture.create({
        width: ctx.rtBlurMapCombined.width,
        height: ctx.rtBlurMapCombined.height,
    });
    ctx.copySprite.texture = ctx.tempRT;
    // Ensure source uses the updated combined texture
    ctx.sourceSprite.texture = ctx.rtBlurMapCombined;
}

export function cleanupBlurMapPass(ctx: BlurMapPassContext): void {
    ctx.tempRT.destroy(true);
}
