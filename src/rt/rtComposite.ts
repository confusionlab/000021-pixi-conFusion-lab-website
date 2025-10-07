import * as PIXI from 'pixi.js';

// Paths to the grayscale watercolor texture used for soft-light overlay
const OVERLAY_IMAGE_PATH_WEBP = './Seamless_01_CompBW.webp';
const OVERLAY_IMAGE_PATH_JPEG = './Seamless_01_CompBW.jpeg';

// Note: Default values are now centralized in sceneConfig.ts

export interface CompositePassContext {
    rtComposite: PIXI.RenderTexture;
    inputSprite: PIXI.Sprite;
    outputSprite: PIXI.Sprite;
    compositeFilter: PIXI.Filter;
    overlayTexture: PIXI.Texture;
    // Inputs
    shadingTexture?: PIXI.RenderTexture;
    alphaMapTexture?: PIXI.RenderTexture;
    pixiOverlayTexture?: PIXI.RenderTexture;
    tileSizePx: number;
    overlayStrength: number;
    baseMidLift: number;
    backgroundColor: number;
    debugOverlayOnly: boolean;
    // Hand-animated tiling variation
    frameCounter: number;
    framesPerVariant: number;
    variantIndex: number;
    variants: Array<{ angleRad: number; offset: [number, number] }>;
    FPS: number;
}

export interface CompositePassOptions {
    tileSizePx?: number;
    overlayStrength?: number;
    baseMidLift?: number;
    backgroundColor?: number;
    debugOverlayOnly?: boolean;
    FPS?: number;
}

/**
 * Create a composite pass that applies a soft-light overlay of a tiled
 * grayscale watercolor texture over the grayscale input.
 */
export function createCompositePass(app: PIXI.Application, shadingTexture: PIXI.RenderTexture, alphaMapTexture: PIXI.RenderTexture, overlayImageUrl?: string, pixiOverlayTexture?: PIXI.RenderTexture, opts?: CompositePassOptions): CompositePassContext {
    // Use provided URL or fallback to default JPEG
    const overlayPath = overlayImageUrl || OVERLAY_IMAGE_PATH_WEBP;
    const overlayTexture: PIXI.Texture = PIXI.Texture.from(overlayPath);
    overlayTexture.baseTexture.wrapMode = PIXI.WRAP_MODES.REPEAT;
    overlayTexture.baseTexture.scaleMode = PIXI.SCALE_MODES.LINEAR;

    const frag = `
        precision highp float;
        varying vec2 vTextureCoord;
        // Inputs
        uniform sampler2D uShading;            // color shading circles
        uniform sampler2D uAlphaMap;           // alpha map (rtBlurred), use ALPHA channel
        uniform sampler2D uOverlay;            // grayscale watercolor
        uniform sampler2D uPixiOverlay;        // pixi overlay texture (optional)
        // Params
        uniform float uTileSizePx;             // tiling size in pixels
        uniform float uOverlayStrength;        // 0..1
        uniform float uBaseMidLift;            // 0..1 lift factor toward 0.5 before soft-light
        uniform vec3  uBackgroundColor;        // 0..1 rgb
        uniform bool  uDebugOverlayOnly;       // debug flag
        uniform vec4  inputSize;               // (w, h, 1/w, 1/h)
        uniform vec2  uTileRot;                // (cos, sin) for rotation in radians
        uniform vec2  uTileOffset;             // offset in tile UV space (0..1)

        float softLightBlend(float base, float overlay) {
            if (overlay < 0.5) {
                return 2.0 * base * overlay + base * base * (1.0 - 2.0 * overlay);
            } else {
                return 2.0 * base * (1.0 - overlay) + sqrt(base) * (2.0 * overlay - 1.0);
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

            // Apply soft light blend per channel, but only where alpha map allows
            vec3 softLight;
            softLight.r = softLightBlend(shaded.r, ovGrey);
            softLight.g = softLightBlend(shaded.g, ovGrey);
            softLight.b = softLightBlend(shaded.b, ovGrey);

            // Mask the watercolor effect by the alpha map
            vec3 outRgb = mix(shaded, softLight, clamp(uOverlayStrength * a, 0.0, 1.0));
            
            // Apply Pixi overlay if available (normal alpha blending)
            vec4 pixiOverlay = texture2D(uPixiOverlay, vTextureCoord);
            if (pixiOverlay.a > 0.0) {
                // Normal alpha blending: overlay.rgb * overlay.a + base.rgb * (1 - overlay.a)
                outRgb = pixiOverlay.rgb * pixiOverlay.a + outRgb * (1.0 - pixiOverlay.a);
            }
            
            // Debug: Show overlay areas in red (temporarily enabled for debugging)
            if (pixiOverlay.a > 0.0) {
                outRgb = vec3(1.0, 0.0, 0.0); // Red for overlay areas
            }
            
            gl_FragColor = vec4(outRgb, 1.0);
        }
    `;

    const tileSizePx = typeof opts?.tileSizePx === 'number' ? opts.tileSizePx : 320.0; // Will be overridden by context values
    const overlayStrength = typeof opts?.overlayStrength === 'number' ? opts.overlayStrength : 1.0; // Will be overridden by context values
    const baseMidLift = typeof opts?.baseMidLift === 'number' ? opts.baseMidLift : 0.35; // Will be overridden by context values
    const backgroundColor = typeof opts?.backgroundColor === 'number' ? opts.backgroundColor : 0xffffff; // Will be overridden by context values
    const debugOverlayOnly = typeof opts?.debugOverlayOnly === 'boolean' ? opts.debugOverlayOnly : false; // Will be overridden by context values

    const compositeFilter = new PIXI.Filter(undefined, frag, {
        uShading: shadingTexture,
        uAlphaMap: alphaMapTexture,
        uOverlay: overlayTexture,
        uPixiOverlay: pixiOverlayTexture || PIXI.Texture.EMPTY,
        uTileSizePx: tileSizePx,
        uOverlayStrength: overlayStrength,
        uBaseMidLift: baseMidLift,
        uBackgroundColor: [
            ((backgroundColor >> 16) & 0xff) / 255.0,
            ((backgroundColor >> 8) & 0xff) / 255.0,
            (backgroundColor & 0xff) / 255.0,
        ],
        uDebugOverlayOnly: debugOverlayOnly,
        uTileRot: [1.0, 0.0],
        uTileOffset: [0.0, 0.0],
    });

    const inputSprite = new PIXI.Sprite(shadingTexture);
    inputSprite.interactive = false;
    inputSprite.filters = [compositeFilter];

    const rtComposite = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    const outputSprite = new PIXI.Sprite(rtComposite);
    outputSprite.interactive = false;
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

    const FPS = typeof opts?.FPS === 'number' ? opts.FPS : 120.0; // Will be overridden by context values
    const framesPerVariant = Math.round(60.0 / FPS); // higher FPS = faster animation (fewer frames per variant)

    return {
        rtComposite,
        inputSprite,
        outputSprite,
        compositeFilter,
        overlayTexture,
        shadingTexture,
        alphaMapTexture,
        pixiOverlayTexture,
        tileSizePx: tileSizePx,
        overlayStrength: overlayStrength,
        baseMidLift: baseMidLift,
        backgroundColor: backgroundColor,
        debugOverlayOnly: debugOverlayOnly,
        frameCounter: 0,
        framesPerVariant,
        variantIndex: 0,
        variants,
        FPS,
    };
}

export function renderCompositePass(app: PIXI.Application, ctx: CompositePassContext, shadingTexture: PIXI.RenderTexture, alphaMapTexture: PIXI.RenderTexture, pixiOverlayTexture?: PIXI.RenderTexture): void {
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
    (ctx.compositeFilter.uniforms as any).uPixiOverlay = pixiOverlayTexture || PIXI.Texture.EMPTY;
    (ctx.compositeFilter.uniforms as any).uTileSizePx = ctx.tileSizePx;
    (ctx.compositeFilter.uniforms as any).uOverlayStrength = ctx.overlayStrength;
    (ctx.compositeFilter.uniforms as any).uBaseMidLift = ctx.baseMidLift;
    (ctx.compositeFilter.uniforms as any).uBackgroundColor = [
        ((ctx.backgroundColor >> 16) & 0xff) / 255.0,
        ((ctx.backgroundColor >> 8) & 0xff) / 255.0,
        (ctx.backgroundColor & 0xff) / 255.0,
    ];
    (ctx.compositeFilter.uniforms as any).uDebugOverlayOnly = ctx.debugOverlayOnly;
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


