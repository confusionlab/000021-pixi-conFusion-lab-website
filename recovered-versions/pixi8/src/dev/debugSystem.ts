import * as PIXI from 'pixi.js';

export interface DebugSystemContext {
    debugTextures: { name: string; texture: PIXI.Texture }[];
    debugIndex: number;
    debugSprite?: PIXI.Sprite;
    debugBackground?: PIXI.Graphics;
    keydownHandler?: (e: KeyboardEvent) => void;
}

/**
 * Creates a debug system context for managing debug functionality.
 */
export function createDebugSystem(): DebugSystemContext {
    return {
        debugTextures: [],
        debugIndex: 0,
        debugSprite: undefined,
        debugBackground: undefined,
        keydownHandler: undefined,
    };
}

/**
 * Initializes the debug system with a PIXI application and optional pipeline.
 */
export function initializeDebugSystem(
    app: PIXI.Application,
    ctx: DebugSystemContext,
    pipeline?: any,
    renderTextureMonitor?: any,
    additionalControls?: {
        onToggleRive?: () => void;
        onTogglePixi?: () => void;
        onToggleLayer?: () => void;
        onShowState?: () => void;
        onPerformanceReport?: () => void;
        onClearPerformance?: () => void;
        onTogglePerformanceMonitoring?: () => void;
        onTogglePerformanceOverlay?: () => void;
        onUpdateBlobParams?: (params: { blurRadius?: number; blurQuality?: number; matteThreshold?: number; matteFeather?: number }) => void;
        onUpdateShadingParams?: (params: { blurRadius?: number; backgroundColor?: number; blurQuality?: number }) => void;
        onUpdateBlurMapParams?: (params: { blurRadius?: number; blurQuality?: number }) => void;
        onIncrementAnimationStage?: () => void;
        onDecrementAnimationStage?: () => void;
    }
): void {
    if (!__DEV__) return;

    // Create debug background with custom class for better dev tools visibility
    class DebugBackground extends PIXI.Graphics {
        constructor() {
            super();
            (this as any).label = 'Debug Background';
            this.name = 'Debug Background';
        }
    }
    ctx.debugBackground = new DebugBackground();
    // Pixi 8 Graphics API
    (ctx.debugBackground as any).rect(0, 0, app.renderer.width, app.renderer.height);
    (ctx.debugBackground as any).fill(0x224f53);
    ctx.debugBackground.x = 0;
    ctx.debugBackground.y = 0;
    ctx.debugBackground.zIndex = 10000; // Very high z-index to sit above all scene content
    ctx.debugBackground.visible = false; // Hidden until debug textures are displayed
    app.stage.addChild(ctx.debugBackground);

    // Create debug sprite with custom class for better dev tools visibility
    class DebugSprite extends PIXI.Sprite {
        constructor() {
            super();
            (this as any).label = 'Debug Sprite';
            this.name = 'Debug Sprite';
        }
    }
    ctx.debugSprite = new DebugSprite();
    ctx.debugSprite.x = 0;
    ctx.debugSprite.y = 0;
    ctx.debugSprite.zIndex = 10001; // Above debug background
    ctx.debugSprite.eventMode = 'none';
    ctx.debugSprite.visible = false; // Hidden until debug textures are displayed
    app.stage.addChild(ctx.debugSprite);

    // Setup keyboard event handler
    ctx.keydownHandler = (e: KeyboardEvent) => {
        // Animation stage controls (work regardless of debug textures)
        if (e.key === 'ArrowUp' && additionalControls?.onIncrementAnimationStage) {
            additionalControls.onIncrementAnimationStage();
            return;
        } else if (e.key === 'ArrowDown' && additionalControls?.onDecrementAnimationStage) {
            additionalControls.onDecrementAnimationStage();
            return;
        }

        // Debug texture cycling (only works when debug textures are available)
        if (ctx.debugTextures.length === 0) return;

        if (e.key === 'ArrowRight') {
            ctx.debugIndex = (ctx.debugIndex + 1) % ctx.debugTextures.length;
            updateDebugDisplay(app, ctx);
            const selected = ctx.debugTextures[ctx.debugIndex];
            console.log(`🔍 Debug view: ${selected.name} (${ctx.debugIndex + 1}/${ctx.debugTextures.length})`, {
                textureSize: `${selected.texture.width}x${selected.texture.height}`,
                debugSpriteVisible: ctx.debugSprite?.visible,
                debugBackgroundVisible: ctx.debugBackground?.visible
            });
        } else if (e.key === 'ArrowLeft') {
            ctx.debugIndex = (ctx.debugIndex - 1 + ctx.debugTextures.length) % ctx.debugTextures.length;
            updateDebugDisplay(app, ctx);
            const selected = ctx.debugTextures[ctx.debugIndex];
            console.log(`🔍 Debug view: ${selected.name} (${ctx.debugIndex + 1}/${ctx.debugTextures.length})`, {
                textureSize: `${selected.texture.width}x${selected.texture.height}`,
                debugSpriteVisible: ctx.debugSprite?.visible,
                debugBackgroundVisible: ctx.debugBackground?.visible
            });
        }
        // Performance monitoring shortcuts (development only)
        else if (e.key === '1' && additionalControls?.onPerformanceReport) {
            additionalControls.onPerformanceReport();
        } else if (e.key === '2' && additionalControls?.onClearPerformance) {
            additionalControls.onClearPerformance();
        } else if (e.key === '3' && additionalControls?.onTogglePerformanceMonitoring) {
            additionalControls.onTogglePerformanceMonitoring();
        } else if (e.key === '4' && additionalControls?.onTogglePerformanceOverlay) {
            additionalControls.onTogglePerformanceOverlay();
        }
        // Additional controls for Rive/Pixi toggling
        else if (additionalControls) {
            if ((e.key === 'r' || e.key === 'R') && additionalControls.onToggleRive) {
                additionalControls.onToggleRive();
            } else if ((e.key === 'p' || e.key === 'P') && additionalControls.onTogglePixi) {
                additionalControls.onTogglePixi();
            } else if ((e.key === 't' || e.key === 'T') && additionalControls.onToggleLayer) {
                additionalControls.onToggleLayer();
            } else if ((e.key === 's' || e.key === 'S') && additionalControls.onShowState) {
                additionalControls.onShowState();
            }
        }
    };

    document.addEventListener('keydown', ctx.keydownHandler);
}

/**
 * Updates the debug display with the currently selected texture.
 */
function updateDebugDisplay(app: PIXI.Application, ctx: DebugSystemContext): void {
    if (!ctx.debugSprite) return;
    
    if (ctx.debugTextures.length === 0) {
        ctx.debugSprite.texture = PIXI.Texture.EMPTY;
        ctx.debugSprite.visible = false;
        if (ctx.debugBackground) {
            ctx.debugBackground.visible = false;
        }
        return;
    }

    const selected = ctx.debugTextures[ctx.debugIndex];
    const texture = selected?.texture;
    if (!selected || !texture) {
        ctx.debugSprite.texture = PIXI.Texture.EMPTY;
        ctx.debugSprite.visible = false;
        if (ctx.debugBackground) {
            ctx.debugBackground.visible = false;
        }
        return;
    }

    // Show debug background when displaying textures
    if (ctx.debugBackground) {
        ctx.debugBackground.visible = true;
    }

    // Get texture dimensions - Pixi 8 uses texture.source instead of _source
    const source = (texture as any).source ?? (texture as any)._source;
    const sourceWidth = source?.width ?? texture.width ?? app.renderer.width;
    const sourceHeight = source?.height ?? texture.height ?? app.renderer.height;
    
    // Set scale mode to linear for better quality
    if (source?.style) {
        source.style.scaleMode = 'linear';
    }

    ctx.debugSprite.texture = texture;
    const scaleX = sourceWidth ? app.renderer.width / sourceWidth : 1;
    const scaleY = sourceHeight ? app.renderer.height / sourceHeight : 1;
    ctx.debugSprite.scale.set(scaleX, scaleY);
    ctx.debugSprite.visible = true;
}

/**
 * Refreshes the debug textures list with new render textures.
 */
export function refreshDebugTextures(
    app: PIXI.Application,
    ctx: DebugSystemContext,
    pixiGraphic: any,
    mainCombine: any,
    shadingCombine: any,
    blurMapCombine: any,
    riveCanvasManager?: any,
    pipeline?: any
): void {
    if (!__DEV__) return;

    ctx.debugTextures = [];

    // Add combined textures (Pixi + Rive) for main, shading, and blurmap
    // These names reflect that they show the actual combined content from both sources
    ctx.debugTextures.push({ name: 'rtMain (Pixi+Rive)', texture: mainCombine.rtCombined });
    ctx.debugTextures.push({ name: 'rtShading (Pixi+Rive)', texture: shadingCombine.rtCombined });
    ctx.debugTextures.push({ name: 'rtBlurMap (Pixi+Rive)', texture: blurMapCombine.rtCombined });

    // Add individual post-processing render textures
    if (pipeline) {
        const fromPipeline = pipeline.getDebugTextures();
        // Keep stable ordering for post-processing RTs (rtAntialiasing may not exist if disabled)
        const order = ['rtBlob', 'rtWobble', 'rtAntialiasing', 'rtBlurred', 'rtComposite'];
        order.forEach((name) => {
            const found = fromPipeline.find((t: any) => t.name === name);
            if (found) ctx.debugTextures.push(found);
        });
    }

    console.log(`🎨 Debug textures refreshed: ${ctx.debugTextures.length} textures available`);
    ctx.debugTextures.forEach((dt, i) => {
        console.log(`  ${i}: ${dt.name} (${dt.texture.width}x${dt.texture.height})`);
    });

    if (!ctx.debugSprite) return;
    if (ctx.debugTextures.length === 0) return;

    ctx.debugIndex = ctx.debugTextures.length - 1;
    updateDebugDisplay(app, ctx);
    console.log(`🔍 Initial debug view set to: ${ctx.debugTextures[ctx.debugIndex].name} (Press Arrow Keys to cycle)`);
}

/**
 * Handles resize events for the debug system.
 */
export function handleDebugResize(
    app: PIXI.Application,
    ctx: DebugSystemContext,
    shouldRestoreVisibility: boolean
): void {
    if (!__DEV__) return;

    // Resize debug background to match new renderer dimensions
    if (ctx.debugBackground) {
        ctx.debugBackground.clear();
        // Pixi 8 Graphics API
        (ctx.debugBackground as any).rect(0, 0, app.renderer.width, app.renderer.height);
        (ctx.debugBackground as any).fill(0x224f53);
    }

    // Temporarily hide debug sprite to avoid rendering a destroyed texture during resize
    if (ctx.debugSprite) {
        ctx.debugSprite.visible = false;
    }

    // Refresh debug textures after resize
    const currentDebugIndex = ctx.debugIndex;
    // Note: refreshDebugTextures will be called by the engine after textures are resized

    // Restore the user's debug selection after refresh
    ctx.debugIndex = Math.min(currentDebugIndex, ctx.debugTextures.length - 1);
    if (ctx.debugTextures.length > 0) {
        updateDebugDisplay(app, ctx);
    }

    // Restore sprite visibility after textures are valid
    if (ctx.debugSprite && shouldRestoreVisibility) {
        ctx.debugSprite.visible = true;
    }
}

/**
 * Logs debug information about keyboard controls.
 */
export function logDebugControls(): void {
    if (!__DEV__) return;

    console.log('📊 Performance shortcuts:');
    console.log('  1 - Detailed performance report');
    console.log('  2 - Clear performance data');
    console.log('  3 - Toggle performance monitoring on/off');
    console.log('  4 - Toggle performance overlay visibility');
    console.log('  Arrow Up/Down - Increment/Decrement animation stage');
    console.log('  Arrow Left/Right - Cycle through debug textures');
    console.log('  R - Toggle Rive');
    console.log('  P - Toggle Pixi');
    console.log('  T - Toggle layer');
    console.log('  S - Show state');
    console.log('🎛️ Blur parameter controls:');
    console.log('  C - Toggle blur control panel');
    console.log('  Use sliders in the panel for real-time adjustments');
}

/**
 * Cleans up the debug system resources.
 */
export function cleanupDebugSystem(ctx: DebugSystemContext): void {
    if (ctx.keydownHandler) {
        document.removeEventListener('keydown', ctx.keydownHandler);
    }

    if (__DEV__ && ctx.debugSprite) {
        ctx.debugSprite.destroy();
    }
}

declare const __DEV__: boolean;
