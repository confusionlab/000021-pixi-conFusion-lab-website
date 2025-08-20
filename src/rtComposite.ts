import * as PIXI from 'pixi.js';

// Path to the grayscale watercolor texture used for soft-light overlay
const OVERLAY_IMAGE_PATH = './watercolorTexture01bw.jpeg';

// Size in pixels for the overlay image tiling (both width and height)
const DEFAULT_TILE_SIZE_PX = 320.0;
const DEFAULT_OVERLAY_STRENGTH = 1.0; // 0..1
const DEFAULT_BASE_MID_LIFT = 0.35;   // 0..1 amount to lift base toward midtones before soft-light
const DEFAULT_BACKGROUND_COLOR = 0xffffff; // background color behind shading
const DEBUG_OVERLAY_ONLY = false; // Set to true to see just the overlay texture
const DEFAULT_FPS = 120.0; // frames per second for animation

export interface CompositePassContext {
    rtComposite: PIXI.RenderTexture;
    inputSprite: PIXI.Sprite;
    outputSprite: PIXI.Sprite;
    compositeFilter: PIXI.Filter;
    overlayTexture: PIXI.Texture;
    // Inputs
    shadingTexture?: PIXI.RenderTexture;
    alphaMapTexture?: PIXI.RenderTexture;
    tileSizePx: number;
    overlayStrength: number;
    baseMidLift: number;
    backgroundColor: number;
    // Hand-animated tiling variation
    frameCounter: number;
    framesPerVariant: number;
    variantIndex: number;
    variants: Array<{ angleRad: number; offset: [number, number] }>;
    fps: number;
}

/**
 * Create a composite pass that applies a soft-light overlay of a tiled
 * grayscale watercolor texture over the grayscale input.
 */
export function createCompositePass(app: PIXI.Application, shadingTexture: PIXI.RenderTexture, alphaMapTexture: PIXI.RenderTexture): CompositePassContext {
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
        // Inputs
        uniform sampler2D uShading;            // color shading circles
        uniform sampler2D uAlphaMap;           // alpha map (rtBlurred), use ALPHA channel
        uniform sampler2D uOverlay;            // grayscale watercolor
        // Params
        uniform float uTileSizePx;             // tiling size in pixels
        uniform float uOverlayStrength;        // 0..1
        uniform float uBaseMidLift;            // 0..1 lift factor toward 0.5 before soft-light
        uniform vec3  uBackgroundColor;        // 0..1 rgb
        uniform bool  uDebugOverlayOnly;       // debug flag
        uniform vec4  inputSize;               // (w, h, 1/w, 1/h)
        uniform vec2  uTileRot;                // (cos, sin) for rotation in radians
        uniform vec2  uTileOffset;             // offset in tile UV space (0..1)

        float softLight(float base, float overlay) {
            if (overlay <= 0.5) {
                return base - (1.0 - 2.0 * overlay) * base * (1.0 - base);
            } else {
                return base + (2.0 * overlay - 1.0) * (sqrt(base) - base);
            }
        }

        void main(){
            // Background
            vec3 base = uBackgroundColor;

            // Shading composited with alpha from ALPHA channel of uAlphaMap
            vec3 shading = texture2D(uShading, vTextureCoord).rgb;
            float a = texture2D(uAlphaMap, vTextureCoord).a;
            vec3 shaded = mix(base, shading, clamp(a, 0.0, 1.0));

            // Screen-space tiling for overlay texture
            vec2 tileUV = fract(vTextureCoord * inputSize.xy / max(uTileSizePx, 1.0));
            tileUV -= 0.5;
            vec2 r;
            r.x =  tileUV.x * uTileRot.x - tileUV.y * uTileRot.y;
            r.y =  tileUV.x * uTileRot.y + tileUV.y * uTileRot.x;
            tileUV = fract(r + 0.5 + uTileOffset);
            float ovGrey = texture2D(uOverlay, tileUV).r;

            if (uDebugOverlayOnly) {
                gl_FragColor = vec4(vec3(ovGrey), 1.0);
                return;
            }

            // Apply soft-light per channel after lifting toward midgrey
            float lift = clamp(uBaseMidLift, 0.0, 1.0);
            vec3 lifted = mix(shaded, vec3(0.5), lift);
            vec3 soft;
            soft.r = softLight(lifted.r, ovGrey);
            soft.g = softLight(lifted.g, ovGrey);
            soft.b = softLight(lifted.b, ovGrey);

            vec3 outRgb = mix(shaded, soft, clamp(uOverlayStrength, 0.0, 1.0));
            gl_FragColor = vec4(outRgb, 1.0);
        }
    `;

    const compositeFilter = new PIXI.Filter(undefined, frag, {
        uShading: shadingTexture,
        uAlphaMap: alphaMapTexture,
        uOverlay: overlayTexture,
        uTileSizePx: DEFAULT_TILE_SIZE_PX,
        uOverlayStrength: DEFAULT_OVERLAY_STRENGTH,
        uBaseMidLift: DEFAULT_BASE_MID_LIFT,
        uBackgroundColor: [
            ((DEFAULT_BACKGROUND_COLOR >> 16) & 0xff) / 255.0,
            ((DEFAULT_BACKGROUND_COLOR >> 8) & 0xff) / 255.0,
            (DEFAULT_BACKGROUND_COLOR & 0xff) / 255.0,
        ],
        uDebugOverlayOnly: DEBUG_OVERLAY_ONLY,
        uTileRot: [1.0, 0.0],
        uTileOffset: [0.0, 0.0],
    });

    const inputSprite = new PIXI.Sprite(shadingTexture);
    inputSprite.filters = [compositeFilter];

    const rtComposite = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    const outputSprite = new PIXI.Sprite(rtComposite);
    outputSprite.x = 0;
    outputSprite.y = 0;

    // Build all rotation/offset variants (rotate by 90° steps, offsets by half-tiles)
    const variants: Array<{ angleRad: number; offset: [number, number] }> = [];
    const degToRad = (d: number) => d * Math.PI / 180.0;
    const offsets: Array<[number, number]> = [
        [0.0, 0.0],
        [0.5, 0.0],
        [0.0, 0.5],
        [0.5, 0.5],
    ];
    for (let deg = 0; deg < 360; deg += 90) {
        for (const off of offsets) {
            variants.push({ angleRad: degToRad(deg), offset: off });
        }
    }

    const fps = DEFAULT_FPS;
    const framesPerVariant = Math.round(fps / 10); // change every 0.1 seconds

    return {
        rtComposite,
        inputSprite,
        outputSprite,
        compositeFilter,
        overlayTexture,
        shadingTexture,
        alphaMapTexture,
        tileSizePx: DEFAULT_TILE_SIZE_PX,
        overlayStrength: DEFAULT_OVERLAY_STRENGTH,
        baseMidLift: DEFAULT_BASE_MID_LIFT,
        backgroundColor: DEFAULT_BACKGROUND_COLOR,
        frameCounter: 0,
        framesPerVariant,
        variantIndex: 0,
        variants,
        fps,
    };
}

export function renderCompositePass(app: PIXI.Application, ctx: CompositePassContext, shadingTexture: PIXI.RenderTexture, alphaMapTexture: PIXI.RenderTexture): void {
    // Keep sprite texture synced for proper inputSize/filter frame
    if (ctx.inputSprite.texture !== shadingTexture) {
        ctx.inputSprite.texture = shadingTexture;
    }

    // Advance variant every N frames for a hand-animated feel
    ctx.frameCounter += 1;
    if (ctx.frameCounter >= ctx.framesPerVariant) {
        ctx.frameCounter = 0;
        ctx.variantIndex = (ctx.variantIndex + 1) % ctx.variants.length;
    }
    const variant = ctx.variants[ctx.variantIndex];
    const c = Math.cos(variant.angleRad);
    const s = Math.sin(variant.angleRad);

    (ctx.compositeFilter.uniforms as any).uShading = shadingTexture;
    (ctx.compositeFilter.uniforms as any).uAlphaMap = alphaMapTexture;
    (ctx.compositeFilter.uniforms as any).uOverlay = ctx.overlayTexture;
    (ctx.compositeFilter.uniforms as any).uTileSizePx = ctx.tileSizePx;
    (ctx.compositeFilter.uniforms as any).uOverlayStrength = ctx.overlayStrength;
    (ctx.compositeFilter.uniforms as any).uBaseMidLift = ctx.baseMidLift;
    (ctx.compositeFilter.uniforms as any).uBackgroundColor = [
        ((ctx.backgroundColor >> 16) & 0xff) / 255.0,
        ((ctx.backgroundColor >> 8) & 0xff) / 255.0,
        (ctx.backgroundColor & 0xff) / 255.0,
    ];
    (ctx.compositeFilter.uniforms as any).uDebugOverlayOnly = DEBUG_OVERLAY_ONLY;
    (ctx.compositeFilter.uniforms as any).uTileRot = [c, s];
    (ctx.compositeFilter.uniforms as any).uTileOffset = variant.offset;

    app.renderer.render(ctx.inputSprite, { renderTexture: ctx.rtComposite, clear: true });
}

export function resizeCompositePass(app: PIXI.Application, ctx: CompositePassContext): void {
    ctx.outputSprite.texture = PIXI.Texture.EMPTY;
    ctx.rtComposite.destroy(true);
    ctx.rtComposite = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });
    ctx.outputSprite.texture = ctx.rtComposite;
}

export function cleanupCompositePass(ctx: CompositePassContext): void {
    ctx.rtComposite.destroy(true);
}


