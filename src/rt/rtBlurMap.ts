import * as PIXI from 'pixi.js';

// Default blur configuration
const DEFAULT_BLUR_RADIUS = 0;
const DEFAULT_BLUR_QUALITY = 2;

export interface BlurMapPassContext {
    rtBlurMapCombined: PIXI.RenderTexture;
    blurFilter: PIXI.BlurFilter;
    tempRT: PIXI.RenderTexture;
    copySprite: PIXI.Sprite;
}

export interface BlurMapPassOptions {
    blurRadius?: number;
    blurQuality?: number;
}

export function createBlurMapPass(app: PIXI.Application, sourceTexture: PIXI.RenderTexture, opts?: BlurMapPassOptions): BlurMapPassContext {
    const blurRadius = opts?.blurRadius ?? DEFAULT_BLUR_RADIUS;
    const blurQuality = opts?.blurQuality ?? DEFAULT_BLUR_QUALITY;

    // Create blur filter
    const blurFilter = new PIXI.BlurFilter();
    blurFilter.blur = blurRadius;
    blurFilter.quality = blurQuality;

    // Create temporary render texture for blur pass
    const tempRT = PIXI.RenderTexture.create({
        width: sourceTexture.width,
        height: sourceTexture.height,
    });

    // Create sprite for copying
    const copySprite = new PIXI.Sprite(sourceTexture);
    copySprite.filters = [blurFilter];

    return {
        rtBlurMapCombined: sourceTexture,
        blurFilter,
        tempRT,
        copySprite,
    };
}

export function renderBlurMapPass(app: PIXI.Application, ctx: BlurMapPassContext): void {
    // Check if the combined texture is available
    if (!ctx.rtBlurMapCombined) {
        console.warn('BlurMapPass: rtBlurMapCombined texture not available during render');
        return;
    }

    // Skip blur if radius is 0 (no blur needed)
    if (ctx.blurFilter.blur === 0) {
        console.log('BlurMapPass: Skipping blur (radius = 0)');
        return;
    }

    console.log(`BlurMapPass: Applying blur with radius ${ctx.blurFilter.blur}, quality ${ctx.blurFilter.quality}`);

    // Pass 1: render source with blur filter to tempRT
    app.renderer.render(ctx.copySprite, { renderTexture: ctx.tempRT, clear: true });

    // Pass 2: copy tempRT back into rtBlurMapCombined (no filters)
    ctx.copySprite.filters = [];
    ctx.copySprite.texture = ctx.tempRT;
    app.renderer.render(ctx.copySprite, { renderTexture: ctx.rtBlurMapCombined, clear: true });

    // Restore original texture and filters for next frame
    ctx.copySprite.texture = ctx.rtBlurMapCombined;
    ctx.copySprite.filters = [ctx.blurFilter];
}

export function resizeBlurMapPass(app: PIXI.Application, ctx: BlurMapPassContext): void {
    // Check if the combined texture is available
    if (!ctx.rtBlurMapCombined) {
        console.warn('BlurMapPass: rtBlurMapCombined texture not available during resize');
        return;
    }

    // Recreate tempRT to match new size
    ctx.tempRT.destroy(true);
    ctx.tempRT = PIXI.RenderTexture.create({
        width: ctx.rtBlurMapCombined.width,
        height: ctx.rtBlurMapCombined.height,
    });

    // Update copy sprite size and texture
    ctx.copySprite.texture = ctx.rtBlurMapCombined;
    ctx.copySprite.width = ctx.rtBlurMapCombined.width;
    ctx.copySprite.height = ctx.rtBlurMapCombined.height;
}

export function cleanupBlurMapPass(ctx: BlurMapPassContext): void {
    ctx.tempRT.destroy(true);
}
