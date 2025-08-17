import * as PIXI from 'pixi.js';
export interface BlurMapContext {
    container: PIXI.Container;
    rtBlurMap: PIXI.RenderTexture;
    sprite: PIXI.Sprite;
    circle: PIXI.Graphics;
    background: PIXI.Graphics;
    blurFilter: PIXI.BlurFilter;
}
export declare function createBlurMapContainer(app: PIXI.Application): BlurMapContext;
export declare function renderBlurMap(app: PIXI.Application, ctx: BlurMapContext): void;
export declare function resizeBlurMapContainer(app: PIXI.Application, ctx: BlurMapContext): void;
export declare function cleanupBlurMapContainer(ctx: BlurMapContext): void;
