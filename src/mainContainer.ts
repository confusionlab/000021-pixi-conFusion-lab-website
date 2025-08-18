import * as PIXI from 'pixi.js';

// Animation configuration
const amplitude = 50; // Horizontal oscillation range (doubled from 100)
const frequency = 1; // Oscillation speed
const circleRadius = 30; // Circle radius in pixels
const gridSpacing = 50; // Spacing between grid lines
const gridThickness = 6; // Thickness of grid lines in pixels
const gridCircleRadius = 50; // Radius of grid circles
const gridCircleSpacing = 300; // Spacing between grid circles

// Grid circle animation configuration
const gridCircleAmplitude = 400; // Maximum movement range for grid circles
const gridCircleSpeed = .2; // Speed of grid circle movement

export interface MainContainerContext {
    container: PIXI.Container;
    rtMain: PIXI.RenderTexture;
    sprite: PIXI.Sprite;
    animationId?: number;
    gridCirclePositions?: Array<{x: number, y: number, offsetX: number, offsetY: number}>;
}

// Wiggle function for smooth organic movement
function wiggle(time: number, offset: number, frequency: number = 1): number {
    // Combine multiple sine waves with different frequencies for organic movement
    const wiggle1 = Math.sin(time * frequency + offset) * 0.5;
    const wiggle2 = Math.sin(time * frequency * 1.7 + offset * 1.3) * 0.3;
    const wiggle3 = Math.sin(time * frequency * 0.7 + offset * 0.8) * 0.2;
    
    return wiggle1 + wiggle2 + wiggle3;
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

function createGridCirclesGraphic(app: PIXI.Application): {container: PIXI.Container, positions: Array<{x: number, y: number, offsetX: number, offsetY: number}>} {
    const gridContainer = new PIXI.Container();
    const positions: Array<{x: number, y: number, offsetX: number, offsetY: number}> = [];
    
    const width = app.screen.width;
    const height = app.screen.height;
    
    // Create circles at grid intersections
    for (let x = 0; x <= width; x += gridCircleSpacing) {
        for (let y = 0; y <= height; y += gridCircleSpacing) {
            const circle = new PIXI.Graphics();
            circle.beginFill(0x000000);
            circle.drawCircle(0, 0, gridCircleRadius);
            circle.endFill();
            circle.x = x;
            circle.y = y;
            gridContainer.addChild(circle);
            
            // Store initial position with random offsets for varied movement
            positions.push({
                x: x,
                y: y,
                offsetX: Math.random() * 1000, // Random offset for noise
                offsetY: Math.random() * 1000
            });
        }
    }
    
    return { container: gridContainer, positions };
}

export function createMainContainer(app: PIXI.Application, onFrameUpdate?: () => void): MainContainerContext {
    const container = new PIXI.Container();
    
    // Create grid circles
    const gridCirclesData = createGridCirclesGraphic(app);
    container.addChild(gridCirclesData.container);
    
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

    const ctx: MainContainerContext = { 
        container, 
        rtMain, 
        sprite, 
        gridCirclePositions: gridCirclesData.positions 
    };
    
    // Start the oscillation animation
    startOscillation(app, ctx, onFrameUpdate);

    return ctx;
}

function startOscillation(app: PIXI.Application, ctx: MainContainerContext, onFrameUpdate?: () => void): void {
    let time = 0;
    
    const animate = () => {
        time += 0.016; // Approximately 60 FPS
        
        // Animate grid circles with organic movement
        if (ctx.gridCirclePositions) {
            const gridCirclesContainer = ctx.container.children[0] as PIXI.Container;
            ctx.gridCirclePositions.forEach((pos, index) => {
                const circle = gridCirclesContainer.children[index] as PIXI.Graphics;
                if (circle) {
                    // Use wiggle for smooth organic movement in both X and Y directions
                    const wiggleX = wiggle(time * gridCircleSpeed, pos.offsetX, 1.0);
                    const wiggleY = wiggle(time * gridCircleSpeed, pos.offsetY, 1.2);
                    
                    circle.x = pos.x + wiggleX * gridCircleAmplitude;
                    circle.y = pos.y + wiggleY * gridCircleAmplitude;
                }
            });
        }
        
        // Grid circles are at index 0, main circles are at indices 1, 2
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
    // Clear and recreate the grid circles
    const gridCircles = ctx.container.children[0] as PIXI.Container | undefined;
    if (gridCircles) {
        gridCircles.removeChildren();
        
        const width = app.screen.width;
        const height = app.screen.height;
        
        // Recreate positions array
        const newPositions: Array<{x: number, y: number, offsetX: number, offsetY: number}> = [];
        
        // Create circles at grid intersections
        for (let x = 0; x <= width; x += gridCircleSpacing) {
            for (let y = 0; y <= height; y += gridCircleSpacing) {
                const circle = new PIXI.Graphics();
                circle.beginFill(0x000000);
                circle.drawCircle(0, 0, gridCircleRadius);
                circle.endFill();
                circle.x = x;
                circle.y = y;
                gridCircles.addChild(circle);
                
                // Store initial position with random offsets for varied movement
                newPositions.push({
                    x: x,
                    y: y,
                    offsetX: Math.random() * 1000, // Random offset for noise
                    offsetY: Math.random() * 1000
                });
            }
        }
        
        // Update the positions in the context
        ctx.gridCirclePositions = newPositions;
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


