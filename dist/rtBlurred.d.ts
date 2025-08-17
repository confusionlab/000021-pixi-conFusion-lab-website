import * as PIXI from 'pixi.js';
export interface BlurredPassContext {
    rtBlurred: PIXI.RenderTexture;
    inputSprite: PIXI.Sprite;
    outputSprite: PIXI.Sprite;
    progressiveBlurFilter: PIXI.Filter;
}
/**
 * Create a post-process pass that applies a custom progressive blur to an input render texture (e.g., rtBlob)
 */
export declare function createBlurredPass(app: PIXI.Application, sourceTexture: PIXI.RenderTexture): BlurredPassContext;
/**
 * Render the blurred pass from the current source texture into rtBlurred.
 * Call this each frame after the source texture (e.g., rtBlob) has been updated.
 */
export declare function renderBlurredPass(app: PIXI.Application, ctx: BlurredPassContext, sourceTexture: PIXI.RenderTexture): void;
export declare function resizeBlurredPass(app: PIXI.Application, ctx: BlurredPassContext): void;
export declare function cleanupBlurredPass(ctx: BlurredPassContext): void;
