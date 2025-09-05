import * as PIXI from 'pixi.js';

// Shading blur configuration
export const DEFAULT_SHADING_BLUR_STRENGTH = 50; // pixels
export const DEFAULT_SHADING_BACKGROUND_COLOR = 0xBBC7CF; // background color for shading pass
export const DEFAULT_SHADING_BLUR_QUALITY = 8; // moderate quality for performance

export interface ShadingPassContext {
    rtShading: PIXI.RenderTexture;
    tempRT: PIXI.RenderTexture;
    sourceSprite: PIXI.Sprite;  // uses rtShading with blur filter
    copySprite: PIXI.Sprite;    // uses tempRT without filters to copy back
    blurFilter: PIXI.BlurFilter;
    blurStrength: number;
    backgroundColor: number;
    blurQuality: number;
}

export function createShadingPass(app: PIXI.Application, shadingTexture: PIXI.RenderTexture, blurStrength: number = DEFAULT_SHADING_BLUR_STRENGTH, backgroundColor: number = DEFAULT_SHADING_BACKGROUND_COLOR, blurQuality: number = DEFAULT_SHADING_BLUR_QUALITY): ShadingPassContext {
    const blurFilter = new PIXI.BlurFilter();
    blurFilter.blur = blurStrength;
    blurFilter.quality = blurQuality; // configurable quality

    const sourceSprite = new PIXI.Sprite(shadingTexture);
    sourceSprite.filters = [blurFilter];

    const tempRT = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    const copySprite = new PIXI.Sprite(tempRT);

    return {
        rtShading: shadingTexture,
        tempRT,
        sourceSprite,
        copySprite,
        blurFilter,
        blurStrength,
        backgroundColor,
        blurQuality,
    };
}

export function renderShadingPass(app: PIXI.Application, ctx: ShadingPassContext): void {
    // Ensure sprites use current textures
    if (ctx.sourceSprite.texture !== ctx.rtShading) {
        ctx.sourceSprite.texture = ctx.rtShading;
    }
    if (ctx.copySprite.texture !== ctx.tempRT) {
        ctx.copySprite.texture = ctx.tempRT;
    }
    // Update blur strength if changed
    ctx.blurFilter.blur = ctx.blurStrength;
    ctx.blurFilter.quality = ctx.blurQuality;

    // Pass 1: blur shading into tempRT
    app.renderer.render(ctx.sourceSprite, { renderTexture: ctx.tempRT, clear: true });

    // Pass 2: copy tempRT back into rtShading (no filters)
    const previousFilters = ctx.copySprite.filters;
    ctx.copySprite.filters = null;
    app.renderer.render(ctx.copySprite, { renderTexture: ctx.rtShading, clear: true });
    ctx.copySprite.filters = previousFilters || null;
}

export function resizeShadingPass(app: PIXI.Application, ctx: ShadingPassContext): void {
    // Recreate temp RT for new size
    ctx.copySprite.texture = PIXI.Texture.EMPTY;
    ctx.tempRT.destroy(true);
    ctx.tempRT = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });
    ctx.copySprite.texture = ctx.tempRT;
}

export function cleanupShadingPass(ctx: ShadingPassContext): void {
    ctx.tempRT.destroy(true);
}


