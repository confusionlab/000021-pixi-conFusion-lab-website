import * as PIXI from 'pixi.js';

export interface BlobPassContext {
    rtBlob: PIXI.RenderTexture;
    processingSprite: PIXI.Sprite;
    outputSprite: PIXI.Sprite;
    blurFilter: PIXI.BlurFilter;
}

export function createBlobPass(app: PIXI.Application, sourceTexture: PIXI.RenderTexture): BlobPassContext {
    const blurFilter = new PIXI.BlurFilter();
    // Tweakable defaults
    blurFilter.blur = 8;
    blurFilter.quality = 4;

    const processingSprite = new PIXI.Sprite(sourceTexture);
    processingSprite.filters = [blurFilter];

    const rtBlob = PIXI.RenderTexture.create({
        width: app.screen.width,
        height: app.screen.height,
    });

    const outputSprite = new PIXI.Sprite(rtBlob);
    outputSprite.x = 0;
    outputSprite.y = 0;

    return { rtBlob, processingSprite, outputSprite, blurFilter };
}

export function renderBlobPass(app: PIXI.Application, ctx: BlobPassContext, sourceTexture: PIXI.RenderTexture): void {
    // Ensure processing sprite uses the latest source texture (in case it was recreated)
    if (ctx.processingSprite.texture !== sourceTexture) {
        // RenderTexture extends Texture, so we can assign it directly
        ctx.processingSprite.texture = sourceTexture;
    }

    app.renderer.render(ctx.processingSprite, { renderTexture: ctx.rtBlob, clear: true });
}

export function resizeBlobPass(app: PIXI.Application, ctx: BlobPassContext): void {
    // Recreate rtBlob to match new renderer size
    ctx.rtBlob.destroy(true);
    ctx.rtBlob = PIXI.RenderTexture.create({
        width: app.screen.width,
        height: app.screen.height,
    });
    ctx.outputSprite.texture = ctx.rtBlob;
}

export function cleanupBlobPass(ctx: BlobPassContext): void {
    ctx.rtBlob.destroy(true);
}


