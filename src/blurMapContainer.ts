import * as PIXI from 'pixi.js';

// Blur configuration (tuned for a soft falloff)
const BLUR_RADIUS = 0;    // Strength of blur (reduced for performance)
const BLUR_QUALITY = 2;    // Quality vs performance (reduced for performance)
const DEFAULT_CIRCLE_RADIUS = 60;    // Circle radius in pixels (reduced since we have two circles)
const DEFAULT_ORBIT_RADIUS = 100;    // Distance from cursor center to circle centers
const DEFAULT_ROTATION_SPEED = 0.02; // Speed of rotation in radians per frame

export interface BlurMapContext {
    container: PIXI.Container;
    blurContainer: PIXI.Container;
    rtBlurMap: PIXI.RenderTexture;
    sprite: PIXI.Sprite;
    circle1: PIXI.Graphics;
    circle2: PIXI.Graphics;
    background: PIXI.Graphics;
    blurFilter: PIXI.BlurFilter;
    rotationAngle: number;
    renderScale: number;
    circleRadiusPx: number;
    orbitRadiusPx: number;
    rotationSpeed: number;
}

function createWhiteCircle(radius: number): PIXI.Graphics {
    const circle = new PIXI.Graphics();
    circle.beginFill(0xffffff); // white circle
    circle.drawCircle(0, 0, radius);
    circle.endFill();
    return circle;
}

function createBlackBackground(app: PIXI.Application): PIXI.Graphics {
    const bg = new PIXI.Graphics();
    bg.beginFill(0x000000); // black background
    bg.drawRect(0, 0, app.screen.width, app.screen.height);
    bg.endFill();
    return bg;
}

export interface BlurMapOptions {
    blurRadius?: number;
    blurQuality?: number;
    circleRadius?: number;
    orbitRadius?: number;
    rotationSpeed?: number;
}

export function createBlurMapContainer(app: PIXI.Application, renderScale: number = 1, opts?: BlurMapOptions): BlurMapContext {
    const container = new PIXI.Container();
    
    // Scale the container to render at lower resolution but maintain full size
    container.scale.set(renderScale);

    const background = createBlackBackground(app);
    
    // Create a separate container for blurrable elements (more extensible)
    const blurContainer = new PIXI.Container();
    const configuredRadius = typeof opts?.circleRadius === 'number' ? opts.circleRadius : DEFAULT_CIRCLE_RADIUS;
    const configuredOrbit = typeof opts?.orbitRadius === 'number' ? opts.orbitRadius : DEFAULT_ORBIT_RADIUS;
    const configuredRotationSpeed = typeof opts?.rotationSpeed === 'number' ? opts.rotationSpeed : DEFAULT_ROTATION_SPEED;
    const circle1 = createWhiteCircle(configuredRadius);
    const circle2 = createWhiteCircle(configuredRadius);

    // Apply blur to the blur container (more extensible for future elements)
    const blurFilter = new PIXI.BlurFilter();
    blurFilter.blur = typeof opts?.blurRadius === 'number' ? opts.blurRadius : BLUR_RADIUS;
    blurFilter.quality = typeof opts?.blurQuality === 'number' ? opts.blurQuality : BLUR_QUALITY;
    blurContainer.filters = [blurFilter];

    // Position circles initially at center
    circle1.x = app.screen.width / 2;
    circle1.y = app.screen.height / 2;
    circle2.x = app.screen.width / 2;
    circle2.y = app.screen.height / 2;

    // Add circles to blur container, background to main container
    blurContainer.addChild(circle1);
    blurContainer.addChild(circle2);
    container.addChild(background);
    container.addChild(blurContainer);

    const rtBlurMap = PIXI.RenderTexture.create({
        width: Math.max(1, Math.round(app.renderer.width * renderScale)),
        height: Math.max(1, Math.round(app.renderer.height * renderScale)),
    });

    const sprite = new PIXI.Sprite(rtBlurMap);
    sprite.x = 0;
    sprite.y = 0;
    // Upscale to full screen for display
    sprite.scale.set(1 / renderScale);

    return { 
        container, 
        blurContainer,
        rtBlurMap, 
        sprite, 
        circle1, 
        circle2, 
        background, 
        blurFilter,
        rotationAngle: 0,
        renderScale,
        circleRadiusPx: configuredRadius,
        orbitRadiusPx: configuredOrbit,
        rotationSpeed: configuredRotationSpeed,
    };
}

export function updateCirclePosition(app: PIXI.Application, ctx: BlurMapContext, mouseX: number, mouseY: number): void {
    // Update rotation angle
    ctx.rotationAngle += ctx.rotationSpeed;
    
    // Calculate positions for both circles orbiting around the cursor
    const angle1 = ctx.rotationAngle;
    const angle2 = ctx.rotationAngle + Math.PI; // Second circle opposite to first
    
    ctx.circle1.x = mouseX + Math.cos(angle1) * ctx.orbitRadiusPx;
    ctx.circle1.y = mouseY + Math.sin(angle1) * ctx.orbitRadiusPx;
    
    ctx.circle2.x = mouseX + Math.cos(angle2) * ctx.orbitRadiusPx;
    ctx.circle2.y = mouseY + Math.sin(angle2) * ctx.orbitRadiusPx;
}

export function renderBlurMap(app: PIXI.Application, ctx: BlurMapContext): void {
    // Render to the blur map texture. The background graphic guarantees a black background regardless of app background color.
    app.renderer.render(ctx.container, { renderTexture: ctx.rtBlurMap, clear: true });
}

export function resizeBlurMapContainer(app: PIXI.Application, ctx: BlurMapContext): void {
    // Update container scale
    ctx.container.scale.set(ctx.renderScale);
    
    // Resize background to cover the full screen
    ctx.background.clear();
    ctx.background.beginFill(0x000000);
    ctx.background.drawRect(0, 0, app.screen.width, app.screen.height);
    ctx.background.endFill();

    // Resize and reposition both circles
    const radius = ctx.circleRadiusPx;
    
    ctx.circle1.clear();
    ctx.circle1.beginFill(0xffffff);
    ctx.circle1.drawCircle(0, 0, radius);
    ctx.circle1.endFill();
    ctx.circle1.x = app.screen.width / 2;
    ctx.circle1.y = app.screen.height / 2;

    ctx.circle2.clear();
    ctx.circle2.beginFill(0xffffff);
    ctx.circle2.drawCircle(0, 0, radius);
    ctx.circle2.endFill();
    ctx.circle2.x = app.screen.width / 2;
    ctx.circle2.y = app.screen.height / 2;

    // Recreate the render texture to match new size
    ctx.rtBlurMap.destroy(true);
    ctx.rtBlurMap = PIXI.RenderTexture.create({
        width: Math.max(1, Math.round(app.renderer.width * ctx.renderScale)),
        height: Math.max(1, Math.round(app.renderer.height * ctx.renderScale)),
    });
    ctx.sprite.texture = ctx.rtBlurMap;
    ctx.sprite.scale.set(1 / ctx.renderScale);
}

export function cleanupBlurMapContainer(ctx: BlurMapContext): void {
    ctx.rtBlurMap.destroy(true);
}


