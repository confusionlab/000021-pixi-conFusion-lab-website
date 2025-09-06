import * as PIXI from 'pixi.js';

export interface PixiGraphicContext {
    rtMainPixi: PIXI.RenderTexture;
    rtShadingPixi: PIXI.RenderTexture;
    rtBlurMapPixi: PIXI.RenderTexture;
    sceneContainer?: PIXI.Container;
}

/**
 * Creates a Pixi graphic context for managing tagged scene content rendering.
 * This handles parsing tagged containers and rendering them to appropriate render textures.
 */
export function createPixiGraphicContext(app: PIXI.Application): PixiGraphicContext {
    // Create per-layer Pixi render textures (main, shading, blurMapPixi)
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

    return {
        rtMainPixi,
        rtShadingPixi,
        rtBlurMapPixi,
        sceneContainer: undefined,
    };
}

/**
 * Sets the scene container for the Pixi graphic context.
 * This container should contain tagged children that will be rendered to different layers.
 */
export function setSceneContainer(ctx: PixiGraphicContext, sceneContainer: PIXI.Container): void {
    ctx.sceneContainer = sceneContainer;
    console.log('🎨 Scene container set with', sceneContainer.children.length, 'children');
    
    // Log tagged children for debugging
    sceneContainer.children.forEach((child, i) => {
        const name = (child as any).name || '';
        console.log(`🎨 Child ${i}: name="${name}", visible=${child.visible}`);
    });
}

/**
 * Renders the scene container to appropriate render textures based on child tags.
 * Children with names 'main', 'shading', or 'blurMap' are rendered to their respective textures.
 */
export function renderSceneToTextures(app: PIXI.Application, ctx: PixiGraphicContext): void {
    if (!ctx.sceneContainer) {
        console.log('🎨 No scene container to render');
        return;
    }
    
    console.log('🎨 Scene container has', ctx.sceneContainer.children.length, 'children');
    
    const renderSceneLayer = (tag: string, target: PIXI.RenderTexture) => {
        if (!ctx.sceneContainer) {
            console.log(`🎨 Cannot render ${tag}: no scene container`);
            return;
        }
        
        const children = ctx.sceneContainer.children as PIXI.DisplayObject[];
        const prev: boolean[] = [];
        let found = false;
        
        // Hide all children first, then show only the ones with matching tag
        for (let i = 0; i < children.length; i++) {
            const child = children[i] as any;
            prev[i] = child.visible !== false;
            const n: string = typeof child.name === 'string' ? child.name : '';
            console.log(`🎨 Child ${i}: name="${n}", tag="${tag}", match=${n === tag}`);
            if (n === tag) found = true;
            child.visible = (n === tag);
        }
        
        if (found) {
            app.renderer.render(ctx.sceneContainer, { renderTexture: target, clear: true });
            console.log(`🎨 Rendered ${tag} layer to texture (${target.width}x${target.height})`);
        } else {
            console.log(`🎨 No ${tag} layer found in scene container`);
        }
        
        // Restore original visibility
        for (let i = 0; i < children.length; i++) {
            const child = children[i] as any;
            child.visible = prev[i];
        }
    };
    
    // Render scene-provided layers
    renderSceneLayer('main', ctx.rtMainPixi);
    renderSceneLayer('shading', ctx.rtShadingPixi);
    renderSceneLayer('blurMap', ctx.rtBlurMapPixi);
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
}

/**
 * Cleans up resources used by the Pixi graphic context.
 */
export function cleanupPixiGraphicContext(ctx: PixiGraphicContext): void {
    ctx.rtMainPixi.destroy(true);
    ctx.rtShadingPixi.destroy(true);
    ctx.rtBlurMapPixi.destroy(true);
    ctx.sceneContainer?.destroy({ children: true });
}

/**
 * Helper function to create a tagged container for scene content.
 * This can be used by scene files to organize their content by layer.
 */
export function createTaggedContainer(name: string): PIXI.Container {
    const container = new PIXI.Container();
    (container as any).name = name;
    return container;
}

/**
 * Helper function to add a child to a container with a specific tag.
 * This makes it easier for scenes to organize their content.
 */
export function addToTaggedContainer(parent: PIXI.Container, child: PIXI.DisplayObject, tag: string): void {
    (child as any).name = tag;
    parent.addChild(child);
}

/**
 * Helper function to create a tagged graphics object.
 * This is a convenience function for scenes to create tagged graphics.
 */
export function createTaggedGraphics(tag: string): PIXI.Graphics {
    const graphics = new PIXI.Graphics();
    (graphics as any).name = tag;
    return graphics;
}

/**
 * Helper function to create a tagged sprite.
 * This is a convenience function for scenes to create tagged sprites.
 */
export function createTaggedSprite(tag: string, texture?: PIXI.Texture): PIXI.Sprite {
    const sprite = new PIXI.Sprite(texture);
    (sprite as any).name = tag;
    return sprite;
}
