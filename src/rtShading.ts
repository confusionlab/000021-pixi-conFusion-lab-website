import * as PIXI from 'pixi.js';

// Path to the grayscale watercolor texture used for soft-light overlay
const OVERLAY_IMAGE_PATH = '/watercolorTexture01bw.jpeg';

// Size in pixels for the overlay image tiling (both width and height)
const DEFAULT_TILE_SIZE_PX = 320.0;
const DEFAULT_OVERLAY_STRENGTH = 1.0; // 0..1
const DEFAULT_BASE_MID_LIFT = 0.35;   // 0..1 amount to lift base toward midtones before soft-light
const DEBUG_OVERLAY_ONLY = false; // Set to true to see just the overlay texture

export interface ShadingPassContext {
    rtShading: PIXI.RenderTexture;
    inputSprite: PIXI.Sprite;
    outputSprite: PIXI.Sprite;
    shadingFilter: PIXI.Filter;
    overlayTexture: PIXI.Texture;
    tileSizePx: number;
    overlayStrength: number;
    baseMidLift: number;
}

/**
 * Create a shading pass that applies a soft-light overlay of a tiled
 * grayscale watercolor texture over the grayscale input.
 */
export function createShadingPass(app: PIXI.Application, sourceTexture: PIXI.RenderTexture): ShadingPassContext {
    // Create or fetch the overlay texture with proper setup
    const overlayTexture = PIXI.Texture.from(OVERLAY_IMAGE_PATH);
    
    // Set up texture properties for proper tiling and sampling
    overlayTexture.baseTexture.wrapMode = PIXI.WRAP_MODES.REPEAT;
    overlayTexture.baseTexture.scaleMode = PIXI.SCALE_MODES.LINEAR;
    
    // Add error handling for texture loading
    overlayTexture.baseTexture.on('error', (error) => {
        console.error('Failed to load overlay texture:', error);
    });
    
    overlayTexture.baseTexture.on('loaded', () => {
        console.log('Overlay texture loaded successfully');
    });

    const frag = `
        precision highp float;
        varying vec2 vTextureCoord;
        uniform sampler2D uSampler;            // base input
        uniform sampler2D uOverlay;            // grayscale watercolor
        uniform float uTileSizePx;             // tiling size in pixels
        uniform float uOverlayStrength;        // 0..1
        uniform float uBaseMidLift;            // 0..1 lift factor toward 0.5 before soft-light
        uniform bool  uDebugOverlayOnly;       // debug flag
        uniform vec4  inputSize;               // (w, h, 1/w, 1/h)

        float softLight(float base, float overlay) {
            if (overlay <= 0.5) {
                return base - (1.0 - 2.0 * overlay) * base * (1.0 - base);
            } else {
                return base + (2.0 * overlay - 1.0) * (sqrt(base) - base);
            }
        }

        void main(){
            vec4 base = texture2D(uSampler, vTextureCoord);

            // Base luminance from RED channel only
            float baseLum = base.r;

            // Screen-space tiling (requires REPEAT wrap mode)
            vec2 tileUV = fract(vTextureCoord * inputSize.xy / max(uTileSizePx, 1.0));
            float ovGrey = texture2D(uOverlay, tileUV).r;

            if (uDebugOverlayOnly) {
                gl_FragColor = vec4(vec3(ovGrey), 1.0);
                return;
            }

            // Lift toward 0.5 so soft-light has visible effect even on dark inputs
            float lifted = mix(baseLum, 0.5, clamp(uBaseMidLift, 0.0, 1.0));
            float soft   = softLight(lifted, ovGrey);

            // Blend soft result back toward the original base by overlay strength
            float outLum = mix(baseLum, soft, clamp(uOverlayStrength, 0.0, 1.0));

            gl_FragColor = vec4(vec3(outLum), base.a);
        }
    `;

    const shadingFilter = new PIXI.Filter(undefined, frag, {
        uOverlay: overlayTexture,
        uTileSizePx: DEFAULT_TILE_SIZE_PX,
        uOverlayStrength: DEFAULT_OVERLAY_STRENGTH,
        uBaseMidLift: DEFAULT_BASE_MID_LIFT,
        uDebugOverlayOnly: DEBUG_OVERLAY_ONLY,
    });

    const inputSprite = new PIXI.Sprite(sourceTexture);
    inputSprite.filters = [shadingFilter];

    const rtShading = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    const outputSprite = new PIXI.Sprite(rtShading);
    outputSprite.x = 0;
    outputSprite.y = 0;

    return { rtShading, inputSprite, outputSprite, shadingFilter, overlayTexture, tileSizePx: DEFAULT_TILE_SIZE_PX, overlayStrength: DEFAULT_OVERLAY_STRENGTH, baseMidLift: DEFAULT_BASE_MID_LIFT };
}

export function renderShadingPass(app: PIXI.Application, ctx: ShadingPassContext, sourceTexture: PIXI.RenderTexture): void {
    if (ctx.inputSprite.texture !== sourceTexture) {
        ctx.inputSprite.texture = sourceTexture;
    }

    (ctx.shadingFilter.uniforms as any).uOverlay = ctx.overlayTexture;
    (ctx.shadingFilter.uniforms as any).uTileSizePx = ctx.tileSizePx;
    (ctx.shadingFilter.uniforms as any).uOverlayStrength = ctx.overlayStrength;
    (ctx.shadingFilter.uniforms as any).uBaseMidLift = ctx.baseMidLift;
    (ctx.shadingFilter.uniforms as any).uDebugOverlayOnly = DEBUG_OVERLAY_ONLY;

    app.renderer.render(ctx.inputSprite, { renderTexture: ctx.rtShading, clear: true });
}

export function resizeShadingPass(app: PIXI.Application, ctx: ShadingPassContext): void {
    ctx.outputSprite.texture = PIXI.Texture.EMPTY;
    ctx.rtShading.destroy(true);
    ctx.rtShading = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });
    ctx.outputSprite.texture = ctx.rtShading;
}

export function cleanupShadingPass(ctx: ShadingPassContext): void {
    ctx.rtShading.destroy(true);
}


