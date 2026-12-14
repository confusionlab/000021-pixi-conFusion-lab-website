import * as PIXI from 'pixi.js';

declare const __DEV__: boolean;

// Paths to the grayscale watercolor texture used for soft-light overlay
const OVERLAY_IMAGE_PATH_WEBP = './Seamless_01_CompBW.webp';
const OVERLAY_IMAGE_PATH_JPEG = './Seamless_01_CompBW.jpeg';

// Note: Default values are now centralized in sceneConfig.ts

export interface CompositePassContext {
    rtComposite: PIXI.RenderTexture;
    inputSprite: PIXI.Sprite;
    outputSprite: PIXI.Sprite;
    compositeFilter: PIXI.Filter;
    compositeUniforms: PIXI.UniformGroup;
    overlayTexture: PIXI.Texture;
    // Inputs
    shadingTexture?: PIXI.RenderTexture;
    alphaMapTexture?: PIXI.RenderTexture;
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
export function createCompositePass(app: PIXI.Application, shadingTexture: PIXI.RenderTexture, alphaMapTexture: PIXI.RenderTexture, overlayImageUrl?: string, opts?: CompositePassOptions): CompositePassContext {
    // Use provided URL or fallback to default JPEG
    const overlayPath = overlayImageUrl || OVERLAY_IMAGE_PATH_WEBP;
    let overlayTexture = PIXI.Texture.from(overlayPath);
    if (!overlayTexture) {
        if (__DEV__) {
            console.warn(`createCompositePass: failed to load overlay texture from ${overlayPath}, using Texture.WHITE fallback`);
        }
        overlayTexture = PIXI.Texture.WHITE;
    }
    const overlaySource = overlayTexture.source as PIXI.RenderTexture['source'];
    if (overlaySource?.style) {
        overlaySource.style.addressMode = 'repeat';
        overlaySource.style.scaleMode = 'linear';
    }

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
        uniform float uDebugOverlayOnly;       // debug flag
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

            if (uDebugOverlayOnly > 0.5) {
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
            
            
            gl_FragColor = vec4(outRgb, 1.0);
        }
    `;

    const tileSizePx = typeof opts?.tileSizePx === 'number' ? opts.tileSizePx : 320.0; // Will be overridden by context values
    const overlayStrength = typeof opts?.overlayStrength === 'number' ? opts.overlayStrength : 1.0; // Will be overridden by context values
    const baseMidLift = typeof opts?.baseMidLift === 'number' ? opts.baseMidLift : 0.35; // Will be overridden by context values
    const backgroundColor = typeof opts?.backgroundColor === 'number' ? opts.backgroundColor : 0xffffff; // Will be overridden by context values
    const debugOverlayOnly = typeof opts?.debugOverlayOnly === 'boolean' ? opts.debugOverlayOnly : false; // Will be overridden by context values

    const vert = `attribute vec2 aPosition;varying vec2 vTextureCoord;uniform vec4 inputSize;uniform vec4 outputFrame;void main(){vTextureCoord=aPosition;vec2 position=aPosition*max(outputFrame.zw,vec2(0.))+outputFrame.xy;gl_Position=vec4((position/inputSize.xy)*2.0-1.0,0.0,1.0);}`;

    const backgroundColorVec = new Float32Array([
        ((backgroundColor >> 16) & 0xff) / 255.0,
        ((backgroundColor >> 8) & 0xff) / 255.0,
        (backgroundColor & 0xff) / 255.0,
    ]);

    const compositeUniforms = new PIXI.UniformGroup({
        uTileSizePx: { type: 'f32', value: tileSizePx },
        uOverlayStrength: { type: 'f32', value: overlayStrength },
        uBaseMidLift: { type: 'f32', value: baseMidLift },
        uBackgroundColor: { type: 'vec3<f32>', value: backgroundColorVec },
        uDebugOverlayOnly: { type: 'f32', value: debugOverlayOnly ? 1 : 0 },
        uTileRot: { type: 'vec2<f32>', value: new Float32Array([1.0, 0.0]) },
        uTileOffset: { type: 'vec2<f32>', value: new Float32Array([0.0, 0.0]) },
    });
    const compositeFilter = PIXI.Filter.from({
        gl: {
            vertex: vert,
            fragment: frag,
        },
        resources: {
            uShading: shadingTexture,
            uAlphaMap: alphaMapTexture,
            uOverlay: overlayTexture,
            compositeUniforms,
        },
    });

    const inputSprite = new PIXI.Sprite(shadingTexture);
    inputSprite.eventMode = 'none';
    inputSprite.filters = [compositeFilter];

    const rtComposite = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    const outputSprite = new PIXI.Sprite(rtComposite);
    outputSprite.eventMode = 'none';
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
        compositeUniforms,
        overlayTexture,
        shadingTexture,
        alphaMapTexture,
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

    ctx.compositeFilter.resources.uShading = shadingTexture;
    ctx.compositeFilter.resources.uAlphaMap = alphaMapTexture;
    ctx.compositeFilter.resources.uOverlay = ctx.overlayTexture;
    const uniforms = ctx.compositeUniforms.uniforms as Record<string, any>;
    uniforms.uTileSizePx = ctx.tileSizePx;
    uniforms.uOverlayStrength = ctx.overlayStrength;
    uniforms.uBaseMidLift = ctx.baseMidLift;
    const bg = uniforms.uBackgroundColor as Float32Array;
    bg[0] = ((ctx.backgroundColor >> 16) & 0xff) / 255.0;
    bg[1] = ((ctx.backgroundColor >> 8) & 0xff) / 255.0;
    bg[2] = (ctx.backgroundColor & 0xff) / 255.0;
    uniforms.uDebugOverlayOnly = ctx.debugOverlayOnly ? 1 : 0;
    const rot = uniforms.uTileRot as Float32Array;
    rot[0] = c;
    rot[1] = s;
    const offset = uniforms.uTileOffset as Float32Array;
    offset[0] = variant.offset[0];
    offset[1] = variant.offset[1];
    ctx.compositeUniforms.update();

    app.renderer.render(ctx.inputSprite, { target: ctx.rtComposite as any, clear: true } as any);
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
