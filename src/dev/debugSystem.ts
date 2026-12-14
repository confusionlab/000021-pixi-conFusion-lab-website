import * as PIXI from 'pixi.js';

export interface DebugSystemContext {
    debugTextures: { name: string; texture: PIXI.Texture }[];
    debugIndex: number;
    debugSprite?: PIXI.Sprite;
    debugBackground?: PIXI.Graphics;
    debugRowContainer?: PIXI.Container;
    debugRowEnabled: boolean;
    debugRowKeys: Array<{ label: string; candidates: string[] }>;
    debugInvertFilter?: PIXI.Filter;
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
        debugRowContainer: undefined,
        debugRowEnabled: false,
        debugRowKeys: [
            { label: 'base', candidates: ['rtMain'] },
            { label: 'blob', candidates: ['rtBlob'] },
            { label: 'blurred', candidates: ['rtBlurred'] },
            { label: 'texture', candidates: ['rtComposite'] },
        ],
        debugInvertFilter: undefined,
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
            this.name = 'Debug Background';
        }
    }
    ctx.debugBackground = new DebugBackground();
    ctx.debugBackground.beginFill(0xffffff);
    ctx.debugBackground.drawRect(0, 0, app.renderer.width, app.renderer.height);
    ctx.debugBackground.endFill();
    ctx.debugBackground.x = 0;
    ctx.debugBackground.y = 0;
    ctx.debugBackground.zIndex = -500; // Between scene container (-1000) and debug sprite (0)
    try {
        (ctx.debugBackground as any).eventMode = 'none';
        (ctx.debugBackground as any).interactiveChildren = false;
    } catch {}
    app.stage.addChild(ctx.debugBackground);

    // Create debug sprite with custom class for better dev tools visibility
    class DebugSprite extends PIXI.Sprite {
        constructor() {
            super();
            this.name = 'Debug Sprite';
        }
    }
    ctx.debugSprite = new DebugSprite();
    ctx.debugSprite.x = 0;
    ctx.debugSprite.y = 0;
    ctx.debugSprite.zIndex = 0; // Above debug background
    try {
        (ctx.debugSprite as any).eventMode = 'none';
        (ctx.debugSprite as any).interactiveChildren = false;
    } catch {}
    app.stage.addChild(ctx.debugSprite);

    ctx.debugRowContainer = new PIXI.Container();
    ctx.debugRowContainer.name = 'Debug Row Container';
    ctx.debugRowContainer.zIndex = 10;
    ctx.debugRowContainer.visible = false;
    try {
        (ctx.debugRowContainer as any).eventMode = 'none';
        (ctx.debugRowContainer as any).interactiveChildren = false;
    } catch {}
    app.stage.addChild(ctx.debugRowContainer);

    ctx.debugInvertFilter = new PIXI.Filter(
        undefined,
        `
        varying vec2 vTextureCoord;
        uniform sampler2D uSampler;
        void main(void) {
            vec4 c = texture2D(uSampler, vTextureCoord);
            // Un-premultiply -> invert -> premultiply again to avoid white fill artifacts.
            vec3 rgb = c.a > 0.0 ? (c.rgb / c.a) : vec3(0.0);
            vec3 inv = 1.0 - rgb;
            gl_FragColor = vec4(inv * c.a, c.a);
        }
        `
    );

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

        // Toggle row mode
        if (e.key === 'd' || e.key === 'D') {
            ctx.debugRowEnabled = !ctx.debugRowEnabled;
            updateDebugDisplay(app, ctx);
            console.log(`Debug row view: ${ctx.debugRowEnabled ? 'ON' : 'OFF'}`);
            return;
        }

        // Debug texture cycling (only works when debug textures are available)
        if (ctx.debugTextures.length === 0) return;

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

    if (ctx.debugRowEnabled) {
        renderDebugRow(app, ctx);
        ctx.debugSprite.visible = false;
        return;
    }

    if (ctx.debugRowContainer) {
        ctx.debugRowContainer.visible = false;
        ctx.debugRowContainer.removeChildren();
    }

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

function renderDebugRow(app: PIXI.Application, ctx: DebugSystemContext): void {
    if (!ctx.debugRowContainer) return;

    const entries = ctx.debugRowKeys.map((entry) => {
        const found = ctx.debugTextures.find((item) =>
            entry.candidates.some((key) => item.name.indexOf(key) >= 0)
        );
        return { label: entry.label, texture: found?.texture };
    });

    ctx.debugRowContainer.removeChildren();
    ctx.debugRowContainer.visible = true;

    const count = entries.length;
    if (count === 0) return;

    const gap = 8;
    const width = app.renderer.width;
    const height = app.renderer.height;
    const cellWidth = Math.max(1, (width - gap * (count + 1)) / count);
    const cellHeight = Math.max(1, height - gap * 2);

    entries.forEach((entry, index) => {
        const x = gap + index * (cellWidth + gap);
        const y = gap;

        const background = new PIXI.Graphics();
        background.beginFill(0xffffff, 1.0);
        background.drawRect(x, y, cellWidth, cellHeight);
        background.endFill();
        ctx.debugRowContainer!.addChild(background);

        const texture = entry.texture;
        const base = texture?.baseTexture;
        if (!texture || !base || !base.valid || base.width <= 0 || base.height <= 0) return;

        const sprite = new PIXI.Sprite(texture);
        if (entry.label === 'base' && ctx.debugInvertFilter) {
            sprite.filters = [ctx.debugInvertFilter];
        }
        base.scaleMode = PIXI.SCALE_MODES.LINEAR;
        const scale = Math.min(cellWidth / base.width, cellHeight / base.height);
        sprite.width = Math.max(1, base.width * scale);
        sprite.height = Math.max(1, base.height * scale);
        sprite.x = x + (cellWidth - sprite.width) * 0.5;
        sprite.y = y + (cellHeight - sprite.height) * 0.5;
        ctx.debugRowContainer!.addChild(sprite);

        const label = new PIXI.Text(entry.label, {
            fontFamily: 'monospace',
            fontSize: 14,
            fill: 0x000000,
        });
        label.x = x + 8;
        label.y = y + 6;
        ctx.debugRowContainer!.addChild(label);
    });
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

    // Add combined textures (Pixi + Rive) or Pixi-only textures depending on whether Rive is enabled
    if (mainCombine && shadingCombine && blurMapCombine) {
        // Rive is enabled - show combined textures
        ctx.debugTextures.push({ name: 'rtMain (Pixi+Rive)', texture: mainCombine.rtCombined });
        ctx.debugTextures.push({ name: 'rtShading (Pixi+Rive)', texture: shadingCombine.rtCombined });
        ctx.debugTextures.push({ name: 'rtBlurMap (Pixi+Rive)', texture: blurMapCombine.rtCombined });
    } else if (pixiGraphic) {
        // Rive is disabled - show Pixi textures directly
        ctx.debugTextures.push({ name: 'rtMain (Pixi only)', texture: pixiGraphic.rtMainPixi });
        ctx.debugTextures.push({ name: 'rtShading (Pixi only)', texture: pixiGraphic.rtShadingPixi });
        ctx.debugTextures.push({ name: 'rtBlurMap (Pixi only)', texture: pixiGraphic.rtBlurMapPixi });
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

    // Resize debug background to match new renderer dimensions
    if (ctx.debugBackground) {
        ctx.debugBackground.clear();
        ctx.debugBackground.beginFill(0x000000);
        ctx.debugBackground.drawRect(0, 0, app.renderer.width, app.renderer.height);
        ctx.debugBackground.endFill();
    }

    // Temporarily hide debug sprite to avoid rendering a destroyed texture during resize
    if (ctx.debugSprite) {
        ctx.debugSprite.visible = false;
    }
    if (ctx.debugRowContainer) {
        ctx.debugRowContainer.visible = false;
        ctx.debugRowContainer.removeChildren();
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
    console.log('  D - Toggle debug row view (base/blob/blurred/texture)');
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
    if (__DEV__ && ctx.debugRowContainer) {
        ctx.debugRowContainer.destroy({ children: true });
    }
    if (__DEV__ && ctx.debugInvertFilter) {
        ctx.debugInvertFilter.destroy();
    }
}

declare const __DEV__: boolean;
