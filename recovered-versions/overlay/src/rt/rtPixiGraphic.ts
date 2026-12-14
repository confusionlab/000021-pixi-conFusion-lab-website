import * as PIXI from 'pixi.js';

declare const __DEV__: boolean;

export interface PixiGraphicContext {
    rtMainPixi: PIXI.RenderTexture;
    rtShadingPixi: PIXI.RenderTexture;
    rtBlurMapPixi: PIXI.RenderTexture;
    rtOverlayPixi: PIXI.RenderTexture;
    sceneContainer?: SceneContainer;
}

/**
 * Creates a Pixi graphic context for managing tagged scene content rendering.
 * This handles parsing tagged containers and rendering them to appropriate render textures.
 */
export function createPixiGraphicContext(app: PIXI.Application): PixiGraphicContext {
    // Create per-layer Pixi render textures (main, shading, blurMapPixi, overlay)
    const rtMainPixi = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height
    });
    const rtShadingPixi = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height
    });
    const rtBlurMapPixi = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height
    });
    const rtOverlayPixi = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height
    });

    return {
        rtMainPixi,
        rtShadingPixi,
        rtBlurMapPixi,
        rtOverlayPixi,
        sceneContainer: undefined,
    };
}

/**
 * Sets the scene container for the Pixi graphic context.
 * This container should contain tagged children that will be rendered to different layers.
 */
export function setSceneContainer(ctx: PixiGraphicContext, sceneContainer: SceneContainer): void {
    ctx.sceneContainer = sceneContainer;
    console.log('🎨 Scene container set with', sceneContainer.children.length, 'children');

    // Log tagged children for debugging
    sceneContainer.children.forEach((child, i) => {
        const name = (child as any).name || '';
        console.log(`🎨 Child ${i}: name="${name}", visible=${child.visible}`);
    });

    // Ensure zIndex sorting is enabled for all containers in the scene tree
    const enableSortableChildrenRecursive = (node: PIXI.DisplayObject): void => {
        const container = node as unknown as PIXI.Container & { sortableChildren?: boolean; children?: PIXI.DisplayObject[] };
        if ((container as any).children !== undefined) {
            container.sortableChildren = true;
            for (const child of (container.children as PIXI.DisplayObject[])) enableSortableChildrenRecursive(child);
        }
    };
    enableSortableChildrenRecursive(sceneContainer);
}

/**
 * Renders the scene container to appropriate render textures based on child tags.
 * Children with names 'main', 'shading', or 'blurMap' are rendered to their respective textures.
 */
export function renderSceneToTextures(app: PIXI.Application, ctx: PixiGraphicContext): void {
    if (!ctx.sceneContainer) {
        // Scene container check removed - only event-based logging remains
        return;
    }

    const renderSceneLayer = (tag: string, target: PIXI.RenderTexture) => {
        if (!ctx.sceneContainer) {
            // Scene container check removed - only event-based logging remains
            return;
        }

        const root = ctx.sceneContainer;

        const getName = (obj: any): string => {
            return typeof obj?.name === 'string' ? obj.name : '';
        };

        const isContainer = (obj: PIXI.DisplayObject): obj is PIXI.Container => {
            return (obj as any).children !== undefined;
        };

        // Suppress rendering of non-matching nodes' OWN draw while preserving hierarchy traversal
        const originalInternalRender = new Map<any, any>(); // _render overrides
        const originalPublicRender = new Map<any, any>();   // render overrides (fallback)
        const noop = function () { } as any;

        const patchNode = (node: PIXI.DisplayObject): void => {
            const anyNode = node as any;
            const nodeTag = getName(node);
            const selfMatches = nodeTag === tag;

            // If node's own tag doesn't match, disable its own drawing by overriding _render
            // Keep Container traversal intact so children can still draw
            if (!selfMatches) {
                if (typeof anyNode._render === 'function') {
                    if (!originalInternalRender.has(anyNode)) originalInternalRender.set(anyNode, anyNode._render);
                    anyNode._render = noop;
                } else if (typeof anyNode.render === 'function') {
                    // Fallback for objects without _render; avoid Containers which traverse children
                    if (!originalPublicRender.has(anyNode)) originalPublicRender.set(anyNode, anyNode.render);
                    anyNode.render = noop;
                }
            }

            if (isContainer(node)) {
                for (const child of node.children) patchNode(child);
            }
        };

        const restoreAll = (): void => {
            originalInternalRender.forEach((orig, anyNode) => {
                anyNode._render = orig;
            });
            originalPublicRender.forEach((orig, anyNode) => {
                anyNode.render = orig;
            });
            originalInternalRender.clear();
            originalPublicRender.clear();
        };

        // Sort by zIndex for all containers before rendering this layer
        const sortChildrenRecursive = (node: PIXI.DisplayObject): void => {
            const container = node as unknown as PIXI.Container & { sortChildren?: () => void; children?: PIXI.DisplayObject[] };
            if ((container as any).children !== undefined) {
                if (typeof container.sortChildren === 'function') container.sortChildren();
                for (const child of (container.children as PIXI.DisplayObject[])) sortChildrenRecursive(child);
            }
        };
        sortChildrenRecursive(root);

        patchNode(root);
        app.renderer.render(root, { renderTexture: target, clear: true });
        restoreAll();
    };

    // Render scene-provided layers
    renderSceneLayer('main', ctx.rtMainPixi);
    renderSceneLayer('shading', ctx.rtShadingPixi);
    renderSceneLayer('blurMap', ctx.rtBlurMapPixi);
    renderSceneLayer('overlay', ctx.rtOverlayPixi);
    
    // Debug: Log overlay rendering
    if (__DEV__) {
        const overlayChildren = ctx.sceneContainer?.children.filter(child => (child as any).name === 'overlay') || [];
        // if (overlayChildren.length > 0) {
        //     console.log('🎨 Rendering overlay layer with', overlayChildren.length, 'overlay children');
        // }
    }
}

/**
 * Resizes the Pixi graphic context to match new renderer dimensions.
 */
export function resizePixiGraphicContext(app: PIXI.Application, ctx: PixiGraphicContext): void {
    // Resize unified scene render targets
    ctx.rtMainPixi.destroy(true);
    ctx.rtMainPixi = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height
    });

    ctx.rtShadingPixi.destroy(true);
    ctx.rtShadingPixi = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height
    });

    ctx.rtBlurMapPixi.destroy(true);
    ctx.rtBlurMapPixi = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height
    });

    ctx.rtOverlayPixi.destroy(true);
    ctx.rtOverlayPixi = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height
    });
}

/**
 * Cleans up resources used by the Pixi graphic context.
 */
export function cleanupPixiGraphicContext(ctx: PixiGraphicContext): void {
    ctx.rtMainPixi.destroy(true);
    ctx.rtShadingPixi.destroy(true);
    ctx.rtBlurMapPixi.destroy(true);
    ctx.rtOverlayPixi.destroy(true);
    ctx.sceneContainer?.destroy({ children: true });
}

// Extend PIXI types to include the name property that exists at runtime
interface NamedPIXIObject {
    name: string;
}

/**
 * Standard interface for all scene containers.
 * All scenes should implement these methods for consistent engine integration.
 */
export interface SceneContainer extends PIXI.Container {
    /** Called by engine to update blur map positioning (optional) */
    updateBlurMapPosition?: () => void;

    /** Called by engine to update cursor position (optional) */
    updateCursorPosition?: () => void;

    /** Called by engine to update physics (optional) */
    updatePhysics?: () => void;

    /** Called by engine when animation stage changes (optional) */
    updateAnimationStage?: (stage: number) => void;

    /** Optional parameters object for debugging/tweaking */
    params?: Record<string, any>;
}

/**
 * Helper function to create a tagged container for scene content.
 * This can be used by scene files to organize their content by layer.
 */
export function createTaggedContainer(name: string): SceneContainer {
    const container = new PIXI.Container() as SceneContainer;
    (container as NamedPIXIObject).name = name;
    return container;
}

/**
 * Helper function to add a child to a container with a specific tag.
 * This makes it easier for scenes to organize their content.
 */
export function addToTaggedContainer(parent: PIXI.Container, child: PIXI.DisplayObject, tag: string): void {
    (child as NamedPIXIObject).name = tag;
    parent.addChild(child);
}

/**
 * Helper function to create a tagged graphics object.
 * This is a convenience function for scenes to create tagged graphics.
 */
export function createTaggedGraphics(tag: string): PIXI.Graphics {
    const graphics = new PIXI.Graphics();
    (graphics as NamedPIXIObject).name = tag;
    return graphics;
}

/**
 * Helper function to create a tagged sprite.
 * This is a convenience function for scenes to create tagged sprites.
 */
export function createTaggedSprite(tag: string, texture?: PIXI.Texture): PIXI.Sprite {
    const sprite = new PIXI.Sprite(texture);
    (sprite as NamedPIXIObject).name = tag;
    return sprite;
}

export function createTaggedBitmapText(tag: string, text: string, options: Partial<PIXI.IBitmapTextStyle> = {}): PIXI.BitmapText {
    const bitmapText = new PIXI.BitmapText(text, options);
    (bitmapText as NamedPIXIObject).name = tag;
    return bitmapText;
}
