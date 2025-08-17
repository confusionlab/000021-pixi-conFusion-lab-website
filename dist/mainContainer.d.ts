import * as PIXI from 'pixi.js';
export interface MainContainerContext {
    container: PIXI.Container;
    rtMain: PIXI.RenderTexture;
    sprite: PIXI.Sprite;
    animationId?: number;
}
export declare function createMainContainer(app: PIXI.Application, onFrameUpdate?: () => void): MainContainerContext;
export declare function renderMainContainer(app: PIXI.Application, ctx: MainContainerContext): void;
export declare function resizeMainContainer(app: PIXI.Application, ctx: MainContainerContext): void;
export declare function cleanupMainContainer(ctx: MainContainerContext): void;
