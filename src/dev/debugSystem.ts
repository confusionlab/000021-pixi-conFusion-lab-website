import * as PIXI from 'pixi.js';

export interface DebugSystemContext {
    debugTextures: { name: string; texture: PIXI.Texture }[];
    debugIndex: number;
    debugSprite?: PIXI.Sprite;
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
        onUpdateShadingParams?: (params: { blurStrength?: number; backgroundColor?: number; blurQuality?: number }) => void;
        onUpdateBlurMapParams?: (params: { blurRadius?: number; blurQuality?: number }) => void;
    }
): void {
    if (!__DEV__) return;

    // Create debug sprite
    ctx.debugSprite = new PIXI.Sprite();
    ctx.debugSprite.x = 0;
    ctx.debugSprite.y = 0;
    app.stage.addChild(ctx.debugSprite);

    // Setup keyboard event handler
    ctx.keydownHandler = (e: KeyboardEvent) => {
        if (ctx.debugTextures.length === 0) return;
        
        // Debug texture cycling
        if (e.key === 'ArrowRight') {
            ctx.debugIndex = (ctx.debugIndex + 1) % ctx.debugTextures.length;
            updateDebugDisplay(app, ctx);
            console.log(`Debug view: ${ctx.debugTextures[ctx.debugIndex].name} (${ctx.debugIndex + 1}/${ctx.debugTextures.length})`);
        } else if (e.key === 'ArrowLeft') {
            ctx.debugIndex = (ctx.debugIndex - 1 + ctx.debugTextures.length) % ctx.debugTextures.length;
            updateDebugDisplay(app, ctx);
            console.log(`Debug view: ${ctx.debugTextures[ctx.debugIndex].name} (${ctx.debugIndex + 1}/${ctx.debugTextures.length})`);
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
    if (!ctx.debugSprite || ctx.debugTextures.length === 0) return;

    const selected = ctx.debugTextures[ctx.debugIndex];
    const base = selected && selected.texture ? selected.texture.baseTexture : null;
    
    if (selected && selected.texture && base && base.valid && base.width > 0 && base.height > 0) {
        ctx.debugSprite.texture = selected.texture;
        ctx.debugSprite.width = app.renderer.width;
        ctx.debugSprite.height = app.renderer.height;
        base.scaleMode = PIXI.SCALE_MODES.LINEAR;
        ctx.debugSprite.visible = true;
    } else {
        ctx.debugSprite.texture = PIXI.Texture.EMPTY;
        ctx.debugSprite.visible = false;
    }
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
    
    // Add individual Pixi render textures for debugging
    ctx.debugTextures.push({ name: 'rtMainPixi', texture: pixiGraphic.rtMainPixi });
    ctx.debugTextures.push({ name: 'rtShadingPixi', texture: pixiGraphic.rtShadingPixi });
    ctx.debugTextures.push({ name: 'rtBlurMapPixi', texture: pixiGraphic.rtBlurMapPixi });
    
    // Add combined textures (Pixi + Rive) for main, shading, and blurmap
    ctx.debugTextures.push({ name: 'rtMain (Combined)', texture: mainCombine.rtCombined });
    ctx.debugTextures.push({ name: 'rtShading (Combined)', texture: shadingCombine.rtCombined });
    ctx.debugTextures.push({ name: 'rtBlurMap (Combined)', texture: blurMapCombine.rtCombined });
    
    // Add individual Rive textures for debugging
    if (riveCanvasManager) {
        ctx.debugTextures.push({ name: 'rtMainRive', texture: riveCanvasManager.rtMainRive.getTexture() });
        ctx.debugTextures.push({ name: 'rtShadingRive', texture: riveCanvasManager.rtShadingRive.getTexture() });
        ctx.debugTextures.push({ name: 'rtBlurMapRive', texture: riveCanvasManager.rtBlurMapRive.getTexture() });
    }
    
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
    
    if (!ctx.debugSprite) return;
    if (ctx.debugTextures.length === 0) return;
    
    ctx.debugIndex = ctx.debugTextures.length - 1;
    updateDebugDisplay(app, ctx);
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
    console.log('  Arrow Keys - Cycle through debug textures');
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
