import * as PIXI from 'pixi.js';

/**
 * HTML Overlay Manager
 * 
 * Manages a full-resolution HTML/CSS overlay positioned over the Pixi canvas.
 * This allows crisp text and UI elements while keeping the Pixi renderer at capped resolution for performance.
 */

export interface HtmlOverlayManagerContext {
    overlayElement: HTMLDivElement;
    app: PIXI.Application;
    resolutionScale: number; // Current resolution scale (e.g., 0.5 when capped from 2160 to 1080)
    pendingUpdates: Array<() => void>; // Queue of pending DOM updates to sync with Pixi render
}

/**
 * Creates the HTML overlay manager and DOM element.
 */
export function createHtmlOverlayManager(
    app: PIXI.Application,
    mountContainer: HTMLElement,
    resolutionScale: number
): HtmlOverlayManagerContext {
    // Create overlay div
    const overlayElement = document.createElement('div');
    overlayElement.id = 'pixi-html-overlay';
    overlayElement.style.position = 'absolute';
    overlayElement.style.top = '0';
    overlayElement.style.left = '0';
    overlayElement.style.width = '100%';
    overlayElement.style.height = '100%';
    overlayElement.style.pointerEvents = 'none'; // Let clicks pass through to Pixi
    overlayElement.style.zIndex = '10001'; // Above Pixi canvas
    overlayElement.style.overflow = 'hidden'; // Prevent scrollbars
    
    // Performance hints for smooth rendering
    overlayElement.style.willChange = 'transform'; // Hint browser for GPU compositing
    overlayElement.style.backfaceVisibility = 'hidden'; // Force hardware acceleration
    overlayElement.style.perspective = '1000px'; // Enable 3D rendering context
    
    // Append to mount container
    mountContainer.appendChild(overlayElement);
    
    console.log('🎭 HTML overlay created with z-index:', overlayElement.style.zIndex);
    
    return {
        overlayElement,
        app,
        resolutionScale,
        pendingUpdates: []
    };
}

/**
 * Converts Pixi coordinates (capped resolution) to viewport CSS coordinates (full resolution).
 * 
 * @param pixiX - X coordinate in Pixi space (0 to app.renderer.width)
 * @param pixiY - Y coordinate in Pixi space (0 to app.renderer.height)
 * @param ctx - HTML overlay manager context
 * @returns CSS coordinates in pixels for positioning overlay elements
 */
export function pixiToViewport(
    pixiX: number,
    pixiY: number,
    ctx: HtmlOverlayManagerContext
): { x: number; y: number } {
    // Convert from normalized Pixi space [0,1] to viewport pixels
    const normalizedX = pixiX / ctx.app.renderer.width;
    const normalizedY = pixiY / ctx.app.renderer.height;
    
    return {
        x: normalizedX * window.innerWidth,
        y: normalizedY * window.innerHeight
    };
}

/**
 * Converts viewport CSS coordinates to Pixi coordinates.
 * Useful for mouse input or reverse mapping.
 */
export function viewportToPixi(
    viewportX: number,
    viewportY: number,
    ctx: HtmlOverlayManagerContext
): { x: number; y: number } {
    const normalizedX = viewportX / window.innerWidth;
    const normalizedY = viewportY / window.innerHeight;
    
    return {
        x: normalizedX * ctx.app.renderer.width,
        y: normalizedY * ctx.app.renderer.height
    };
}

/**
 * Updates the resolution scale after window resize.
 */
export function updateHtmlOverlayScale(
    ctx: HtmlOverlayManagerContext,
    newResolutionScale: number
): void {
    ctx.resolutionScale = newResolutionScale;
}

/**
 * Helper to create an overlay element with automatic positioning.
 * Returns the element and an update function.
 */
export interface OverlayElementHandle {
    element: HTMLElement;
    updatePosition: (pixiX: number, pixiY: number) => void;
    destroy: () => void;
}

export function createOverlayElement(
    ctx: HtmlOverlayManagerContext,
    className: string,
    styles?: Partial<CSSStyleDeclaration>
): OverlayElementHandle {
    const element = document.createElement('div');
    element.className = className;
    element.style.position = 'absolute';
    element.style.pointerEvents = 'auto'; // Can be overridden by caller
    
    // Apply custom styles
    if (styles) {
        Object.assign(element.style, styles);
    }
    
    ctx.overlayElement.appendChild(element);
    
    return {
        element,
        updatePosition: (pixiX: number, pixiY: number) => {
            const viewportPos = pixiToViewport(pixiX, pixiY, ctx);
            element.style.left = `${viewportPos.x}px`;
            element.style.top = `${viewportPos.y}px`;
        },
        destroy: () => {
            element.remove();
        }
    };
}

/**
 * Helper to create an overlay text element.
 */
export function createOverlayText(
    ctx: HtmlOverlayManagerContext,
    text: string,
    options?: {
        className?: string;
        fontSize?: number;
        fontFamily?: string;
        color?: string;
        styles?: Partial<CSSStyleDeclaration>;
    }
): OverlayElementHandle {
    const className = options?.className || 'overlay-text';
    const fontSize = options?.fontSize || 16;
    const fontFamily = options?.fontFamily || 'IBMPlexMono-Regular-smallsubset, monospace';
    const color = options?.color || '#000000';
    
    const styles: Partial<CSSStyleDeclaration> = {
        fontSize: `${fontSize}px`,
        fontFamily: fontFamily,
        color: color,
        pointerEvents: 'none',
        whiteSpace: 'nowrap',
        ...options?.styles
    };
    
    const handle = createOverlayElement(ctx, className, styles);
    handle.element.textContent = text;
    
    return handle;
}

/**
 * Helper to create an overlay SVG element (for shapes like circles, lines).
 */
export function createOverlaySVG(
    ctx: HtmlOverlayManagerContext,
    width: number,
    height: number,
    className?: string
): { svg: SVGSVGElement; updatePosition: (pixiX: number, pixiY: number) => void; destroy: () => void } {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', width.toString());
    svg.setAttribute('height', height.toString());
    svg.style.position = 'absolute';
    svg.style.pointerEvents = 'none';
    svg.style.overflow = 'visible'; // Allow content to extend beyond viewBox
    
    if (className) {
        svg.setAttribute('class', className);
    }
    
    ctx.overlayElement.appendChild(svg);
    
    return {
        svg,
        updatePosition: (pixiX: number, pixiY: number) => {
            const viewportPos = pixiToViewport(pixiX, pixiY, ctx);
            svg.style.left = `${viewportPos.x}px`;
            svg.style.top = `${viewportPos.y}px`;
        },
        destroy: () => {
            svg.remove();
        }
    };
}

/**
 * Queues a DOM update to be applied in sync with Pixi rendering.
 * This ensures HTML overlays don't update ahead of Pixi content.
 */
export function queueOverlayUpdate(ctx: HtmlOverlayManagerContext, updateFn: () => void): void {
    ctx.pendingUpdates.push(updateFn);
}

/**
 * Applies all queued overlay updates. Should be called after Pixi renders.
 * This ensures HTML overlays stay in sync with Pixi content.
 */
export function flushOverlayUpdates(ctx: HtmlOverlayManagerContext): void {
    // Apply all queued updates
    for (const update of ctx.pendingUpdates) {
        update();
    }
    // Clear the queue
    ctx.pendingUpdates.length = 0;
}

/**
 * Cleans up the HTML overlay manager.
 */
export function cleanupHtmlOverlayManager(ctx: HtmlOverlayManagerContext): void {
    ctx.pendingUpdates.length = 0;
    ctx.overlayElement.remove();
    console.log('🎭 HTML overlay cleaned up');
}

