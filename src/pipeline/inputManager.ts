import * as PIXI from 'pixi.js';

export interface InputManagerContext {
    mouseX: number;
    mouseY: number;
    mouseUpdateScheduled: boolean;
    mousemoveHandler?: (e: MouseEvent) => void;
    canvasMainRive?: any; // Will be set by the engine
    canvasShadingRive?: any; // Will be set by the engine
    canvasBlurMapRive?: any; // Will be set by the engine
}

/**
 * Creates an input manager context for handling mouse tracking and events.
 */
export function createInputManager(): InputManagerContext {
    return {
        mouseX: 0,
        mouseY: 0,
        mouseUpdateScheduled: false,
        mousemoveHandler: undefined,
        canvasMainRive: undefined,
        canvasShadingRive: undefined,
        canvasBlurMapRive: undefined,
    };
}

/**
 * Initializes the input manager with mouse tracking.
 */
export function initializeInputManager(
    app: PIXI.Application,
    ctx: InputManagerContext,
    canvasMainRive: any,
    canvasShadingRive: any,
    canvasBlurMapRive: any
): void {
    // Store Rive canvas references
    ctx.canvasMainRive = canvasMainRive;
    ctx.canvasShadingRive = canvasShadingRive;
    ctx.canvasBlurMapRive = canvasBlurMapRive;

    // Initialize mouse position to center of screen
    ctx.mouseX = window.innerWidth / 2;
    ctx.mouseY = window.innerHeight / 2;

    // Create mouse move handler
    ctx.mousemoveHandler = (e: MouseEvent) => {
        ctx.mouseX = e.clientX;
        ctx.mouseY = e.clientY;

        if (!ctx.mouseUpdateScheduled) {
            ctx.mouseUpdateScheduled = true;
            requestAnimationFrame(() => {
                ctx.mouseUpdateScheduled = false;
                updateRiveMousePositions(ctx);
            });
        }
    };

    // Add event listener
    document.addEventListener('mousemove', ctx.mousemoveHandler);

    // Set initial mouse position in Rive canvases
    updateRiveMousePositions(ctx);

    console.log('🖱️ Input manager initialized with mouse tracking');
}

/**
 * Updates mouse positions in all Rive canvases.
 */
export function updateRiveMousePositions(ctx: InputManagerContext): void {
    if (!ctx.canvasMainRive || !ctx.canvasShadingRive || !ctx.canvasBlurMapRive) {
        return;
    }

    // Update mouse position in all Rive canvases via data binding
    // Use normalized coordinates (0-1 range) for better Rive animation control
    ctx.canvasMainRive.updateMousePosition(ctx.mouseX, ctx.mouseY, true);
    ctx.canvasShadingRive.updateMousePosition(ctx.mouseX, ctx.mouseY, true);
    ctx.canvasBlurMapRive.updateMousePosition(ctx.mouseX, ctx.mouseY, true);
}

/**
 * Converts CSS coordinates to renderer coordinates.
 */
export function cssToRenderer(
    app: PIXI.Application,
    cssX: number,
    cssY: number
): { x: number; y: number } {
    const canvas = app.view as HTMLCanvasElement;
    const rect = canvas.getBoundingClientRect();
    const scaleX = app.renderer.width / rect.width;
    const scaleY = app.renderer.height / rect.height;
    const x = (cssX - rect.left) * scaleX;
    const y = (cssY - rect.top) * scaleY;
    return { x, y };
}

/**
 * Gets the current mouse position.
 */
export function getMousePosition(ctx: InputManagerContext): { x: number; y: number } {
    return { x: ctx.mouseX, y: ctx.mouseY };
}

/**
 * Sets the mouse position (useful for programmatic updates).
 */
export function setMousePosition(
    ctx: InputManagerContext,
    x: number,
    y: number
): void {
    ctx.mouseX = x;
    ctx.mouseY = y;
    updateRiveMousePositions(ctx);
}

/**
 * Handles resize events for the input manager.
 */
export function handleInputResize(ctx: InputManagerContext): void {
    // Recalculate mouse remapping after all sizes/textures are updated
    updateRiveMousePositions(ctx);
}

/**
 * Adds a custom mouse event listener.
 */
export function addMouseEventListener(
    ctx: InputManagerContext,
    eventType: 'mousemove' | 'mousedown' | 'mouseup' | 'click',
    handler: (e: MouseEvent) => void
): void {
    document.addEventListener(eventType, handler);
}

/**
 * Removes a custom mouse event listener.
 */
export function removeMouseEventListener(
    ctx: InputManagerContext,
    eventType: 'mousemove' | 'mousedown' | 'mouseup' | 'click',
    handler: (e: MouseEvent) => void
): void {
    document.removeEventListener(eventType, handler);
}

/**
 * Checks if the mouse is within a specific area.
 */
export function isMouseInArea(
    ctx: InputManagerContext,
    x: number,
    y: number,
    width: number,
    height: number
): boolean {
    return (
        ctx.mouseX >= x &&
        ctx.mouseX <= x + width &&
        ctx.mouseY >= y &&
        ctx.mouseY <= y + height
    );
}

/**
 * Gets the distance from mouse to a point.
 */
export function getDistanceToMouse(
    ctx: InputManagerContext,
    x: number,
    y: number
): number {
    const dx = ctx.mouseX - x;
    const dy = ctx.mouseY - y;
    return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Gets the normalized mouse position (0-1 range).
 */
export function getNormalizedMousePosition(ctx: InputManagerContext): { x: number; y: number } {
    return {
        x: ctx.mouseX / window.innerWidth,
        y: ctx.mouseY / window.innerHeight,
    };
}

/**
 * Cleans up the input manager resources.
 */
export function cleanupInputManager(ctx: InputManagerContext): void {
    if (ctx.mousemoveHandler) {
        document.removeEventListener('mousemove', ctx.mousemoveHandler);
    }
    
    // Clear references
    ctx.canvasMainRive = undefined;
    ctx.canvasShadingRive = undefined;
    ctx.canvasBlurMapRive = undefined;
    ctx.mousemoveHandler = undefined;
}
