import * as PIXI from 'pixi.js';

// Animation configuration
const amplitude = 50; // Horizontal oscillation range (doubled from 100)
const frequency = 1; // Oscillation speed
const circleRadius = 30; // Circle radius in pixels
const gridSpacing = 50; // Spacing between grid lines
const gridThickness = 6; // Thickness of grid lines in pixels
export interface MainContainerContext {
    container: PIXI.Container;
    rtMain: PIXI.RenderTexture;
    sprite: PIXI.Sprite;
    animationId?: number;
}

function createCircleGraphic(app: PIXI.Application, isSecond: boolean = false): PIXI.Graphics {
    const circle = new PIXI.Graphics();
    const radius = circleRadius;
    circle.beginFill(0x000000);
    circle.drawCircle(0, 0, radius);
    circle.endFill();
    circle.x = app.screen.width / 2;
    circle.y = app.screen.height / 2;
    
    return circle;
}

function createGridGraphic(app: PIXI.Application): PIXI.Graphics {
    const grid = new PIXI.Graphics();
    grid.lineStyle(gridThickness, 0x000000, 1.0); // Pitch black lines with 100% opacity
    
    const width = app.screen.width;
    const height = app.screen.height;
    
    // Draw vertical lines
    for (let x = 0; x <= width; x += gridSpacing) {
        grid.moveTo(x, 0);
        grid.lineTo(x, height);
    }
    
    // Draw horizontal lines
    for (let y = 0; y <= height; y += gridSpacing) {
        grid.moveTo(0, y);
        grid.lineTo(width, y);
    }
    
    return grid;
}

export function createMainContainer(app: PIXI.Application, onFrameUpdate?: () => void): MainContainerContext {
    const container = new PIXI.Container();
    
    // Create grid
    const grid = createGridGraphic(app);
    container.addChild(grid);
    
    // Create two circles
    const circle1 = createCircleGraphic(app, false);
    const circle2 = createCircleGraphic(app, true);
    
    container.addChild(circle1);
    container.addChild(circle2);

    const rtMain = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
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
    
    const animate = () => {
        time += 0.016; // Approximately 60 FPS
        
        // Grid is at index 0, circles are at indices 1, 2
        const circle1 = ctx.container.children[1] as PIXI.Graphics;
        const circle2 = ctx.container.children[2] as PIXI.Graphics;
        
        if (circle1 && circle2) {
            // First circle oscillates normally
            const oscillation1 = Math.sin(time * frequency) * amplitude;
            circle1.x = app.screen.width / 2 + oscillation1;
            
            // Second circle oscillates with half phase shift (π radians)
            const oscillation2 = Math.sin(time * frequency + Math.PI) * amplitude;
            circle2.x = app.screen.width / 2 + oscillation2;
            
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
    // Clear and recreate the grid
    const grid = ctx.container.children[0] as PIXI.Graphics | undefined;
    if (grid) {
        grid.clear();
        grid.lineStyle(gridThickness, 0x000000, 1.0);
        
        const width = app.screen.width;
        const height = app.screen.height;
        
        // Draw vertical lines
        for (let x = 0; x <= width; x += gridSpacing) {
            grid.moveTo(x, 0);
            grid.lineTo(x, height);
        }
        
        // Draw horizontal lines
        for (let y = 0; y <= height; y += gridSpacing) {
            grid.moveTo(0, y);
            grid.lineTo(width, y);
        }
    }
    
    // Reposition and resize the two circles
    const circle1 = ctx.container.children[1] as PIXI.Graphics | undefined;
    const circle2 = ctx.container.children[2] as PIXI.Graphics | undefined;
    
    if (circle1 && circle2) {
        const radius = circleRadius;
        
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
    }

    // Recreate the render texture to match the new size
    ctx.rtMain.destroy(true);
    ctx.rtMain = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    // Update the sprite to use the new texture
    ctx.sprite.texture = ctx.rtMain;
}

export function cleanupMainContainer(ctx: MainContainerContext): void {
    if (ctx.animationId) {
        cancelAnimationFrame(ctx.animationId);
    }
}


