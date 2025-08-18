import * as PIXI from 'pixi.js';

// Blur configuration (tuned for a soft falloff)
const BLUR_RADIUS = 40;    // Strength of blur
const BLUR_QUALITY = 7;    // Quality vs performance
const circleRadius = 50;   // Circle radius in pixels

export interface BlurMapContext {
    container: PIXI.Container;
    rtBlurMap: PIXI.RenderTexture;
    sprite: PIXI.Sprite;
    circle: PIXI.Graphics;
    background: PIXI.Graphics;
    blurFilter: PIXI.BlurFilter;
}

function createCenteredWhiteCircle(app: PIXI.Application): PIXI.Graphics {
    const circle = new PIXI.Graphics();
    const radius = circleRadius;
    circle.beginFill(0xffffff); // white circle
    circle.drawCircle(0, 0, radius);
    circle.endFill();
    circle.x = app.screen.width / 2;
    circle.y = app.screen.height / 2;
    return circle;
}

function createBlackBackground(app: PIXI.Application): PIXI.Graphics {
    const bg = new PIXI.Graphics();
    bg.beginFill(0x000000); // black background
    bg.drawRect(0, 0, app.screen.width, app.screen.height);
    bg.endFill();
    return bg;
}

export function createBlurMapContainer(app: PIXI.Application): BlurMapContext {
    const container = new PIXI.Container();

    const background = createBlackBackground(app);
    const circle = createCenteredWhiteCircle(app);

    // Apply blur only to the circle to keep background strictly black
    const blurFilter = new PIXI.BlurFilter();
    blurFilter.blur = BLUR_RADIUS;
    blurFilter.quality = BLUR_QUALITY;
    circle.filters = [blurFilter];

    container.addChild(background);
    container.addChild(circle);

    const rtBlurMap = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    const sprite = new PIXI.Sprite(rtBlurMap);
    sprite.x = 0;
    sprite.y = 0;

    return { container, rtBlurMap, sprite, circle, background, blurFilter };
}

export function updateCirclePosition(app: PIXI.Application, ctx: BlurMapContext, mouseX: number, mouseY: number): void {
    // Update circle position to follow cursor
    ctx.circle.x = mouseX;
    ctx.circle.y = mouseY;
}

export function renderBlurMap(app: PIXI.Application, ctx: BlurMapContext): void {
    // Render to the blur map texture. The background graphic guarantees a black background regardless of app background color.
    app.renderer.render(ctx.container, { renderTexture: ctx.rtBlurMap, clear: true });
}

export function resizeBlurMapContainer(app: PIXI.Application, ctx: BlurMapContext): void {
    // Resize background to cover the full screen
    ctx.background.clear();
    ctx.background.beginFill(0x000000);
    ctx.background.drawRect(0, 0, app.screen.width, app.screen.height);
    ctx.background.endFill();

    // Resize and reposition the circle
    const radius = circleRadius;
    ctx.circle.clear();
    ctx.circle.beginFill(0xffffff);
    ctx.circle.drawCircle(0, 0, radius);
    ctx.circle.endFill();
    ctx.circle.x = app.screen.width / 2;
    ctx.circle.y = app.screen.height / 2;

    // Recreate the render texture to match new size
    ctx.rtBlurMap.destroy(true);
    ctx.rtBlurMap = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });
    ctx.sprite.texture = ctx.rtBlurMap;
}

export function cleanupBlurMapContainer(ctx: BlurMapContext): void {
    ctx.rtBlurMap.destroy(true);
}


