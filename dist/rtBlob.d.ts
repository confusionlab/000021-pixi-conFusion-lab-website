import * as PIXI from 'pixi.js';
export interface BlobPassContext {
    rtBlob: PIXI.RenderTexture;
    processingSprite: PIXI.Sprite;
    outputSprite: PIXI.Sprite;
    blurFilter: PIXI.BlurFilter;
    matteFilter: PIXI.Filter;
}
export declare function createBlobPass(app: PIXI.Application, sourceTexture: PIXI.RenderTexture): BlobPassContext;
export declare function renderBlobPass(app: PIXI.Application, ctx: BlobPassContext, sourceTexture: PIXI.RenderTexture): void;
export declare function resizeBlobPass(app: PIXI.Application, ctx: BlobPassContext): void;
export declare function cleanupBlobPass(ctx: BlobPassContext): void;
