import * as PIXI from 'pixi.js';

// Animation configuration
const amplitude = 50; // Horizontal oscillation range (doubled from 100)
const frequency = 1; // Oscillation speed

export interface MainContainerContext {
    container: PIXI.Container;
    rtMain: PIXI.RenderTexture;
    sprite: PIXI.Sprite;
    animationId?: number;
}

function createCircleGraphic(app: PIXI.Application, isSecond: boolean = false): PIXI.Graphics {
    const circle = new PIXI.Graphics();
    const radius = Math.floor(Math.min(app.screen.width, app.screen.height) * 0.03);
    circle.beginFill(0x000000);
    circle.drawCircle(0, 0, radius);
    circle.endFill();
    circle.x = app.screen.width / 2;
    circle.y = app.screen.height / 2;
    
    return circle;
}

export function createMainContainer(app: PIXI.Application, onFrameUpdate?: () => void): MainContainerContext {
    const container = new PIXI.Container();
    
    // Create three circles
    const circle1 = createCircleGraphic(app, false);
    const circle2 = createCircleGraphic(app, true);
    const circle3 = createCircleGraphic(app, false); // Third circle for cursor following
    
    container.addChild(circle1);
    container.addChild(circle2);
    container.addChild(circle3);

    const rtMain = PIXI.RenderTexture.create({
        width: app.screen.width,
        height: app.screen.height,
    });

    const sprite = new PIXI.Sprite(rtMain);
    sprite.x = 0;
    sprite.y = 0;

    const ctx: MainContainerContext = { container, rtMain, sprite };
    
    // Start the oscillation animation
    startOscillation(app, ctx, onFrameUpdate);

    return ctx;
}

function startOscillation(app: PIXI.Application, ctx: MainContainerContext, onFrameUpdate?: () => void): void {
    let time = 0;
    let cursorX = app.screen.width / 2;
    let cursorY = app.screen.height / 2;
    
    // Add cursor tracking
    const canvas = app.view as HTMLCanvasElement;
    canvas.addEventListener('mousemove', (event) => {
        const rect = canvas.getBoundingClientRect();
        cursorX = event.clientX - rect.left;
        cursorY = event.clientY - rect.top;
    });
    
    const animate = () => {
        time += 0.016; // Approximately 60 FPS
        
        const circle1 = ctx.container.children[0] as PIXI.Graphics;
        const circle2 = ctx.container.children[1] as PIXI.Graphics;
        const circle3 = ctx.container.children[2] as PIXI.Graphics;
        
        if (circle1 && circle2 && circle3) {
            // First circle oscillates normally
            const oscillation1 = Math.sin(time * frequency) * amplitude;
            circle1.x = app.screen.width / 2 + oscillation1;
            
            // Second circle oscillates with half phase shift (π radians)
            const oscillation2 = Math.sin(time * frequency + Math.PI) * amplitude;
            circle2.x = app.screen.width / 2 + oscillation2;
            
            // Third circle follows cursor position
            circle3.x = cursorX;
            circle3.y = cursorY;
            
            // Re-render to texture
            renderMainContainer(app, ctx);
            
            // Call the callback to update the blur pass
            if (onFrameUpdate) {
                onFrameUpdate();
            }
        }
        
        ctx.animationId = requestAnimationFrame(animate);
    };
    
    animate();
}

export function renderMainContainer(app: PIXI.Application, ctx: MainContainerContext): void {
    app.renderer.render(ctx.container, { renderTexture: ctx.rtMain, clear: true });
}

export function resizeMainContainer(app: PIXI.Application, ctx: MainContainerContext): void {
    // Reposition and resize all three circles
    const circle1 = ctx.container.children[0] as PIXI.Graphics | undefined;
    const circle2 = ctx.container.children[1] as PIXI.Graphics | undefined;
    const circle3 = ctx.container.children[2] as PIXI.Graphics | undefined;
    
    if (circle1 && circle2 && circle3) {
        const radius = Math.floor(Math.min(app.screen.width, app.screen.height) * 0.03);
        
        // Update first circle
        circle1.clear();
        circle1.beginFill(0x000000);
        circle1.drawCircle(0, 0, radius);
        circle1.endFill();
        circle1.x = app.screen.width / 2;
        circle1.y = app.screen.height / 2;
        
        // Update second circle
        circle2.clear();
        circle2.beginFill(0x000000);
        circle2.drawCircle(0, 0, radius);
        circle2.endFill();
        circle2.x = app.screen.width / 2;
        circle2.y = app.screen.height / 2;
        
        // Update third circle
        circle3.clear();
        circle3.beginFill(0x000000);
        circle3.drawCircle(0, 0, radius);
        circle3.endFill();
        circle3.x = app.screen.width / 2;
        circle3.y = app.screen.height / 2;
    }

    // Recreate the render texture to match the new size
    ctx.rtMain.destroy(true);
    ctx.rtMain = PIXI.RenderTexture.create({
        width: app.screen.width,
        height: app.screen.height,
    });

    // Update the sprite to use the new texture
    ctx.sprite.texture = ctx.rtMain;
}

export function cleanupMainContainer(ctx: MainContainerContext): void {
    if (ctx.animationId) {
        cancelAnimationFrame(ctx.animationId);
    }
}


