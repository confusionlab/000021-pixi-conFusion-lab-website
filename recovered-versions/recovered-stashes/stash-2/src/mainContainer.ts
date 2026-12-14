import * as PIXI from 'pixi.js';
import { DEFAULT_SHADING_BACKGROUND_COLOR } from './rt/rtShading';

// Animation configuration

const gridCircleRadius = 50; // Radius of grid circles
const gridCircleSpacing = 450; // Spacing between grid circles

// Shading child circle configuration
// Percentage by which the child circle is smaller than its parent (0..100)
const shadingChildSmallerPercent = 10; 
// Fill color for the child circle (HEX)
const shadingChildColorHex = 0x000000;
// Speed of child circle rotation around parent (radians per second)
const childRotationSpeed = 2.0;

// Grid circle animation configuration
const gridCircleAmplitude = 400; // Maximum movement range for grid circles
const gridCircleSpeed = .5; // Speed of grid circle movement

// Line connection configuration
const connectionDistanceLimit = 300; // Max distance to draw a line between circles (in pixels)
const connectionMaxThickness = 27; // Maximum line thickness (in pixels)
const connectionModulationRange = 92; // Percentage of distance limit where thickness reaches 100% (0-100)

function destroyAndRemoveChildren(container: PIXI.Container): void {
    // Remove and destroy all children to free GPU resources
    for (let i = container.children.length - 1; i >= 0; i--) {
        const child = container.removeChildAt(i);
        // @ts-ignore - DisplayObject has destroy in Pixi
        if (child && typeof (child as any).destroy === 'function') {
            // Destroy child and its descendants
            (child as any).destroy({ children: true });
        }
    }
}

export interface MainContainerContext {
    container: PIXI.Container;
    rtMain: PIXI.RenderTexture;
    rtShading: PIXI.RenderTexture;
    shadingContainer: PIXI.Container;
    sprite: PIXI.Sprite;
    animationId?: number;
    gridCirclePositions?: Array<{x: number, y: number, offsetX: number, offsetY: number}>;
    time: number;
}

// Wiggle function for smooth organic movement
function wiggle(time: number, offset: number, frequency: number = 1): number {
    // Combine multiple sine waves with different frequencies for organic movement
    const wiggle1 = Math.sin(time * frequency + offset) * 0.5;
    const wiggle2 = Math.sin(time * frequency * 1.7 + offset * 1.3) * 0.3;
    const wiggle3 = Math.sin(time * frequency * 0.7 + offset * 0.8) * 0.2;
    
    return wiggle1 + wiggle2 + wiggle3;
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
            circle.beginFill(0xffffff);
            circle.drawCircle(0, 0, gridCircleRadius);
            circle.endFill();
            circle.x = x;
            circle.y = y;

            // Create a child circle that is smaller and colored
            const child = new PIXI.Graphics();
            const scaleFactor = Math.max(0, Math.min(100, shadingChildSmallerPercent));
            const childRadius = gridCircleRadius * (1 - scaleFactor / 100);
            child.beginFill(shadingChildColorHex);
            child.drawCircle(0, 0, childRadius);
            child.endFill();
            // Ensure child is not drawn in rtMain
            child.visible = false;
            circle.addChild(child);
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
    
    // Lines layer (rendered beneath circles)
    const linesGraphics = new PIXI.Graphics();
    container.addChild(linesGraphics);

    // Create grid circles
    const gridCirclesData = createGridCirclesGraphic(app);
    container.addChild(gridCirclesData.container);

    const rtMain = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    const rtShading = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    const sprite = new PIXI.Sprite(rtMain);
    sprite.x = 0;
    sprite.y = 0;

    const shadingContainer = new PIXI.Container();

    const ctx: MainContainerContext = { 
        container, 
        rtMain,
        rtShading,
        shadingContainer,
        sprite, 
        gridCirclePositions: gridCirclesData.positions,
        time: 0
    };
    
    // Start the oscillation animation
    startOscillation(app, ctx, onFrameUpdate);

    return ctx;
}

function startOscillation(app: PIXI.Application, ctx: MainContainerContext, onFrameUpdate?: () => void): void {
    let time = 0;
    
    const animate = () => {
        ctx.time += 0.016; // Approximately 60 FPS
        const time = ctx.time;
        
        // Animate grid circles with organic movement
        if (ctx.gridCirclePositions) {
            const gridCirclesContainer = ctx.container.children[1] as PIXI.Container;
            ctx.gridCirclePositions.forEach((pos, index) => {
                const circle = gridCirclesContainer.children[index] as PIXI.Graphics;
                if (circle) {
                    // Use wiggle for smooth organic movement in both X and Y directions
                    const wiggleX = wiggle(time * gridCircleSpeed, pos.offsetX, 1.0);
                    const wiggleY = wiggle(time * gridCircleSpeed, pos.offsetY, 1.2);
                    
                    circle.x = pos.x + wiggleX * gridCircleAmplitude;
                    circle.y = pos.y + wiggleY * gridCircleAmplitude;
                    
                    // Animate child circle rotation around parent
                    const child = circle.children[0] as PIXI.Graphics;
                    if (child) {
                        const angle = time * childRotationSpeed + pos.offsetX * 0.01; // Add offset for varied timing
                        const childRadius = gridCircleRadius * (1 - shadingChildSmallerPercent / 100);
                        const orbitRadius = gridCircleRadius; // Distance from parent center to child center (at circumference)
                        
                        child.x = Math.cos(angle) * orbitRadius;
                        child.y = Math.sin(angle) * orbitRadius;
                    }
                }
            });
        }
        
        // Draw connections between circles based on distance
        {
            const lines = ctx.container.children[0] as PIXI.Graphics;
            lines.clear();
            const gridCirclesContainer = ctx.container.children[1] as PIXI.Container;
            const count = gridCirclesContainer.children.length;
            for (let i = 0; i < count; i++) {
                const ci = gridCirclesContainer.children[i] as PIXI.Graphics;
                const xi = ci.x;
                const yi = ci.y;
                for (let j = i + 1; j < count; j++) {
                    const cj = gridCirclesContainer.children[j] as PIXI.Graphics;
                    const xj = cj.x;
                    const yj = cj.y;
                    const dx = xj - xi;
                    const dy = yj - yi;
                    const dist = Math.hypot(dx, dy);
                    if (dist <= connectionDistanceLimit) {
                        const distancePercent = (dist / connectionDistanceLimit) * 100;
                        let thicknessRatio = 1.0; // Default to 100% thickness
                        
                        if (distancePercent > connectionModulationRange) {
                            // Linear interpolation from 100% to 0% thickness
                            const falloffRange = 100 - connectionModulationRange;
                            const falloffDistance = distancePercent - connectionModulationRange;
                            thicknessRatio = 1.0 - (falloffDistance / falloffRange);
                        }
                        
                        const thickness = connectionMaxThickness * thicknessRatio;
                        if (thickness > 0) {
                            lines.lineStyle(thickness, 0xffffff, 1);
                            lines.moveTo(xi, yi);
                            lines.lineTo(xj, yj);
                        }
                    }
                }
            }
        }
        
        // Re-render to texture
        renderMainContainer(app, ctx);
        
        // Call the callback to update the blur pass
        if (onFrameUpdate) {
            onFrameUpdate();
        }
        
        ctx.animationId = requestAnimationFrame(animate);
    };
    
    animate();
}

export function renderMainContainer(app: PIXI.Application, ctx: MainContainerContext): void {
    app.renderer.render(ctx.container, { renderTexture: ctx.rtMain, clear: true });
}

export function renderShadingContainer(app: PIXI.Application, ctx: MainContainerContext): void {
    const gridCirclesContainer = ctx.container.children[1] as PIXI.Container | undefined;
    if (!gridCirclesContainer) {
        app.renderer.render(ctx.shadingContainer, { renderTexture: ctx.rtShading, clear: true });
        return;
    }

    // Ensure shading container has background and one circle per grid circle
    const desiredCount = gridCirclesContainer.children.length;
    if (ctx.shadingContainer.children.length !== desiredCount + 1) { // +1 for background
        destroyAndRemoveChildren(ctx.shadingContainer);
        
        // Add background first (so it renders behind everything)
        const background = new PIXI.Graphics();
        background.beginFill(DEFAULT_SHADING_BACKGROUND_COLOR);
        background.drawRect(0, 0, app.screen.width, app.screen.height);
        background.endFill();
        ctx.shadingContainer.addChild(background);
        
        // Add shading circles
        for (let i = 0; i < desiredCount; i++) {
            const g = new PIXI.Graphics();
            const scaleFactor = Math.max(0, Math.min(100, shadingChildSmallerPercent));
            const childRadius = gridCircleRadius * (1 - scaleFactor / 100);
            g.beginFill(shadingChildColorHex);
            g.drawCircle(0, 0, childRadius);
            g.endFill();
            ctx.shadingContainer.addChild(g);
        }
    }

    // Copy positions from animated parents (skip background which is at index 0)
    for (let i = 0; i < desiredCount; i++) {
        const parentCircle = gridCirclesContainer.children[i] as PIXI.Graphics;
        const shadeCircle = ctx.shadingContainer.children[i + 1] as PIXI.Graphics; // +1 to skip background
        if (parentCircle && shadeCircle) {
            // Copy parent position
            shadeCircle.x = parentCircle.x;
            shadeCircle.y = parentCircle.y;
            
            // Apply the same rotation animation as the child circles
            const pos = ctx.gridCirclePositions?.[i];
            if (pos) {
                const angle = ctx.time * childRotationSpeed + pos.offsetX * 0.01; // Add offset for varied timing
                const childRadius = gridCircleRadius * (1 - shadingChildSmallerPercent / 100);
                const orbitRadius = gridCircleRadius; // Distance from parent center to child center (at circumference)
                
                shadeCircle.x += Math.cos(angle) * orbitRadius;
                shadeCircle.y += Math.sin(angle) * orbitRadius;
            }
        }
    }

    // Render only the shading container (no lines)
    app.renderer.render(ctx.shadingContainer, { renderTexture: ctx.rtShading, clear: true });
}

export function resizeMainContainer(app: PIXI.Application, ctx: MainContainerContext): void {
    // Clear and recreate the grid circles
    const gridCircles = ctx.container.children[1] as PIXI.Container | undefined;
    if (gridCircles) {
        destroyAndRemoveChildren(gridCircles);
        
        const width = app.screen.width;
        const height = app.screen.height;
        
        // Recreate positions array
        const newPositions: Array<{x: number, y: number, offsetX: number, offsetY: number}> = [];
        
        // Create circles at grid intersections
        for (let x = 0; x <= width; x += gridCircleSpacing) {
            for (let y = 0; y <= height; y += gridCircleSpacing) {
                const circle = new PIXI.Graphics();
                circle.beginFill(0xffffff);
                circle.drawCircle(0, 0, gridCircleRadius);
                circle.endFill();
                circle.x = x;
                circle.y = y;

                // Recreate child shading circle
                const child = new PIXI.Graphics();
                const scaleFactor = Math.max(0, Math.min(100, shadingChildSmallerPercent));
                const childRadius = gridCircleRadius * (1 - scaleFactor / 100);
                child.beginFill(shadingChildColorHex);
                child.drawCircle(0, 0, childRadius);
                child.endFill();
                child.visible = false;
                circle.addChild(child);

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

    // Recreate the render texture to match the new size
    ctx.rtMain.destroy(true);
    ctx.rtMain = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    // Update the sprite to use the new texture
    ctx.sprite.texture = ctx.rtMain;

    // Recreate rtShading to match the new size and clear shading container
    ctx.rtShading.destroy(true);
    ctx.rtShading = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });
    destroyAndRemoveChildren(ctx.shadingContainer);
}

export function cleanupMainContainer(ctx: MainContainerContext): void {
    if (ctx.animationId) {
        cancelAnimationFrame(ctx.animationId);
    }
}


