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
    backgroundSprite: PIXI.Sprite; // solid color background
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

    // Create background sprite with solid color
    const backgroundGraphics = new PIXI.Graphics();
    backgroundGraphics.beginFill(backgroundColor);
    backgroundGraphics.drawRect(0, 0, app.renderer.width, app.renderer.height);
    backgroundGraphics.endFill();
    const backgroundTexture = app.renderer.generateTexture(backgroundGraphics);
    const backgroundSprite = new PIXI.Sprite(backgroundTexture);

    return {
        rtShading: shadingTexture,
        tempRT,
        sourceSprite,
        copySprite,
        backgroundSprite,
        blurFilter,
        blurStrength,
        backgroundColor,
        blurQuality,
    };
}

export function renderShadingPass(app: PIXI.Application, ctx: ShadingPassContext): void {
    // Update blur strength if changed
    ctx.blurFilter.blur = ctx.blurStrength;
    ctx.blurFilter.quality = ctx.blurQuality;

    // Pass 1: render background + blurred shading into tempRT
    const tempContainer = new PIXI.Container();
    tempContainer.addChild(ctx.backgroundSprite);
    tempContainer.addChild(ctx.sourceSprite);
    app.renderer.render(tempContainer, { renderTexture: ctx.tempRT, clear: true });

    // Pass 2: copy tempRT back into rtShading (no filters)
    const previousFilters = ctx.copySprite.filters;
    ctx.copySprite.filters = null;
    app.renderer.render(ctx.copySprite, { renderTexture: ctx.rtShading, clear: true });
    ctx.copySprite.filters = previousFilters || null;
}

export function resizeShadingPass(app: PIXI.Application, ctx: ShadingPassContext): void {
    // Recreate temp RT for new size
    if (ctx.tempRT) {
        ctx.tempRT.destroy(true);
    }
    ctx.tempRT = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });
    ctx.copySprite.texture = ctx.tempRT;

    // Recreate background sprite for new size
    if (ctx.backgroundSprite.texture) {
        ctx.backgroundSprite.texture.destroy(true);
    }
    const backgroundGraphics = new PIXI.Graphics();
    backgroundGraphics.beginFill(ctx.backgroundColor);
    backgroundGraphics.drawRect(0, 0, app.renderer.width, app.renderer.height);
    backgroundGraphics.endFill();
    const backgroundTexture = app.renderer.generateTexture(backgroundGraphics);
    ctx.backgroundSprite.texture = backgroundTexture;
}

export function updateShadingTexture(ctx: ShadingPassContext, newTexture: PIXI.RenderTexture): void {
    ctx.rtShading = newTexture;
    ctx.sourceSprite.texture = newTexture;
}

export function cleanupShadingPass(ctx: ShadingPassContext): void {
    if (ctx.tempRT) {
        ctx.tempRT.destroy(true);
    }
    if (ctx.backgroundSprite.texture) {
        ctx.backgroundSprite.texture.destroy(true);
    }
    // Note: rtShading is managed by the pipeline, not destroyed here
}


