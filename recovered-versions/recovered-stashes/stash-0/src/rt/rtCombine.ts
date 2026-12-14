import * as PIXI from 'pixi.js';

declare const __DEV__: boolean;

/**
 * Helper function to initialize or update the background graphics
 */
function updateBackgroundGraphics(ctx: CombineContext): void {
    if (ctx.backgroundColor !== undefined) {
        ctx.spriteBackground.clear();
        ctx.spriteBackground.beginFill(ctx.backgroundColor);
        ctx.spriteBackground.drawRect(0, 0, ctx.rtCombined.width, ctx.rtCombined.height);
        ctx.spriteBackground.endFill();
        ctx.spriteBackground.visible = true;
    } else {
        ctx.spriteBackground.visible = false;
    }
}

export interface CombineContext {
    container: PIXI.Container;
    spriteBackground: PIXI.Graphics;
    spritePixi: PIXI.Sprite;
    spriteRive: PIXI.Sprite;
    rtCombined: PIXI.RenderTexture;
    rtPixi?: PIXI.RenderTexture;
    rtRive: PIXI.Texture;
    backgroundColor?: number;
}

/**
 * Creates a combine pass that merges Pixi and Rive content into a single render texture.
 * This follows the same pattern as other render texture passes for consistency.
 */
export function createCombinePass(app: PIXI.Application, rtPixi?: PIXI.RenderTexture, rtRive?: PIXI.Texture, backgroundColor?: number): CombineContext {
    // Create container for combining content
    const container = new PIXI.Container();

    // Create background graphics (will be drawn first, at the bottom)
    const spriteBackground = new PIXI.Graphics();
    spriteBackground.interactive = false;

    // Create sprites for Pixi and Rive content
    const spritePixi = new PIXI.Sprite();
    const spriteRive = new PIXI.Sprite();

    // Disable interactivity for RT sprites
    spritePixi.interactive = false;
    spriteRive.interactive = false;

    // Add sprites to container in order: background (bottom), then pixi/rive (order managed by updateCombinedContent)
    container.addChild(spriteBackground, spritePixi, spriteRive);

    // Create combined render texture sized to the capped render target (rt) resolution.
    // Note: app.renderer now matches native screen; RTs are capped and scaled up when displayed.
    const rtCombined = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height
    });

    const context = {
        container,
        spriteBackground,
        spritePixi,
        spriteRive,
        rtCombined,
        rtPixi,
        rtRive: rtRive || PIXI.Texture.EMPTY,
        backgroundColor,
    };

    // Initialize the background graphics
    updateBackgroundGraphics(context);

    return context;
}

/**
 * Updates the combined content by modifying existing sprites instead of creating new ones.
 * This approach eliminates the performance overhead of per-frame object creation/destruction.
 * Performance benefits:
 * - No garbage collection pressure
 * - No per-frame memory allocation
 * - Single render pass to update the combined texture
 */
export function updateCombinedContent(
    app: PIXI.Application,
    ctx: CombineContext,
    usePixi: boolean,
    useRive: boolean,
    riveOnTop: boolean
): void {
    // Update Pixi sprite texture and visibility
    if (usePixi && ctx.rtPixi) {
        const tex = ctx.rtPixi;
        const base = tex ? tex.baseTexture : null;
        if (tex && base && base.valid && base.width > 0 && base.height > 0) {
            ctx.spritePixi.texture = tex;
            ctx.spritePixi.width = ctx.rtCombined.width;
            ctx.spritePixi.height = ctx.rtCombined.height;
            ctx.spritePixi.visible = true;
        } else {
            // Log warning for debugging when texture is invalid
            if (__DEV__ && usePixi && ctx.rtPixi) {
                console.warn('Pixi texture invalid in combine pass:', {
                    hasTexture: !!tex,
                    hasBaseTexture: !!base,
                    isValid: base?.valid,
                    width: base?.width,
                    height: base?.height
                });
            }
            ctx.spritePixi.texture = PIXI.Texture.EMPTY;
            ctx.spritePixi.visible = false;
        }
    } else {
        ctx.spritePixi.texture = PIXI.Texture.EMPTY;
        ctx.spritePixi.visible = false;
    }

    // Update Rive sprite texture and visibility
    if (useRive && ctx.rtRive) {
        const tex = ctx.rtRive;
        const base = tex ? tex.baseTexture : null;
        if (tex && base && base.valid && base.width > 0 && base.height > 0) {
            ctx.spriteRive.texture = tex;
            ctx.spriteRive.width = ctx.rtCombined.width;
            ctx.spriteRive.height = ctx.rtCombined.height;
            ctx.spriteRive.visible = true;
        } else {
            // Log warning for debugging when texture is invalid
            if (__DEV__ && useRive && ctx.rtRive) {
                console.warn('Rive texture invalid in combine pass:', {
                    hasTexture: !!tex,
                    hasBaseTexture: !!base,
                    isValid: base?.valid,
                    width: base?.width,
                    height: base?.height
                });
            }
            ctx.spriteRive.texture = PIXI.Texture.EMPTY;
            ctx.spriteRive.visible = false;
        }
    } else {
        ctx.spriteRive.texture = PIXI.Texture.EMPTY;
        ctx.spriteRive.visible = false;
    }

    // Set layer order based on riveOnTop flag
    // Background is always at index 0 (bottom layer)
    if (riveOnTop) {
        // Background (0), Pixi (1), Rive (2)
        ctx.container.setChildIndex(ctx.spritePixi, 1);
        ctx.container.setChildIndex(ctx.spriteRive, 2);
    } else {
        // Background (0), Rive (1), Pixi (2)
        ctx.container.setChildIndex(ctx.spriteRive, 1);
        ctx.container.setChildIndex(ctx.spritePixi, 2);
    }

    // Render the updated combined container to the render texture
    app.renderer.render(ctx.container, {
        renderTexture: ctx.rtCombined,
        clear: true
    });
}

/**
 * Resizes the combine pass to match new renderer dimensions.
 */
export function resizeCombinePass(app: PIXI.Application, ctx: CombineContext, targetWidth?: number, targetHeight?: number): void {
    // Resize the combined render texture to the capped target size
    ctx.rtCombined.destroy(true);
    ctx.rtCombined = PIXI.RenderTexture.create({
        width: targetWidth ?? app.renderer.width,
        height: targetHeight ?? app.renderer.height
    });

    // Update background graphics to match new size
    updateBackgroundGraphics(ctx);
}

/**
 * Cleans up resources used by the combine pass.
 */
export function cleanupCombinePass(ctx: CombineContext): void {
    ctx.container.destroy({ children: true });
    ctx.rtCombined.destroy(true);
}
