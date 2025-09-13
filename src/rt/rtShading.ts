import * as PIXI from 'pixi.js';

// Default configuration
export const DEFAULT_SHADING_BLUR_STRENGTH = 50; // maps to bleedRadiusPx (pixels)
export const DEFAULT_SHADING_BACKGROUND_COLOR = 0xBBC7CF; // retained for compatibility
export const DEFAULT_SHADING_BLUR_QUALITY = 8; // quality multiplier (affects neighbor taps)

// Ink-bleed parameter defaults
const DEFAULT_COLOR_BLEED = 1.0;     // 0..1
const DEFAULT_ALPHA_BLEED = 1.0;     // 0..1
const DEFAULT_SOAK = 1.0;            // 0..1 overall diffusion strength
const DEFAULT_FIBER_AMOUNT = 0.6;    // 0..1 modulation strength
const DEFAULT_FIBER_SCALE = 6.0;     // frequency scale of paper fibers
const DEFAULT_PRESERVE_ALPHA = false;

export interface ShadingPassContext {
    rtShading: PIXI.RenderTexture;
    tempRT: PIXI.RenderTexture;
    sourceSprite: PIXI.Sprite;  // uses rtShading with ink-bleed filter
    copySprite: PIXI.Sprite;    // uses tempRT without filters to copy back
    inkBleedFilter: PIXI.Filter;
    // Parameters (back-compat names kept)
    blurStrength: number;       // maps to bleedRadiusPx
    displaceRadius: number;     // displacement radius in pixels (separate from blur)
    backgroundColor: number;    // currently unused but preserved
    blurQuality: number;        // quality multiplier
    // New parameters
    colorBleed: number;
    alphaBleed: number;
    soak: number;
    fiberAmount: number;
    fiberScale: number;
    preserveAlpha: boolean;
}

export function createShadingPass(
    app: PIXI.Application,
    shadingTexture: PIXI.RenderTexture,
    blurStrength: number = DEFAULT_SHADING_BLUR_STRENGTH,
    backgroundColor: number = DEFAULT_SHADING_BACKGROUND_COLOR,
    blurQuality: number = DEFAULT_SHADING_BLUR_QUALITY
): ShadingPassContext {
    // Ensure linear sampling and enable mipmaps on source texture for textureLod
    (shadingTexture.baseTexture as any).scaleMode = PIXI.SCALE_MODES.LINEAR;
    (shadingTexture.baseTexture as any).mipmap = PIXI.MIPMAP_MODES.ON;

    const frag = `
precision highp float;
varying vec2 vTextureCoord;
uniform sampler2D uSampler;
uniform vec2 uViewportSize;
uniform float uBleedRadiusPx;   // pixels
uniform float uDisplaceRadiusPx; // pixels (separate displacement control)
uniform float uColorBleed;      // 0..1
uniform float uAlphaBleed;      // 0..1
uniform float uSoak;            // 0..1 overall strength
uniform float uFiberAmount;     // 0..1 noise modulation amount
uniform float uFiberScale;      // noise frequency scale
uniform bool  uPreserveAlpha;   // if true, keep input alpha
uniform float uQuality;         // quality multiplier (affects neighbor taps)
uniform vec4  inputSize;        // (w, h, 1/w, 1/h)

#ifdef GL_EXT_shader_texture_lod
#extension GL_EXT_shader_texture_lod : enable
#define HAS_TEX_LOD 1
#endif

// Hash and noise helpers
float hash(vec2 p){
    p = fract(p * vec2(123.34, 345.45));
    p += dot(p, p + 34.345);
    return fract(p.x * p.y);
}

float noise(vec2 p){
    vec2 i = floor(p);
    vec2 f = fract(p);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p){
    float v = 0.0;
    float a = 0.5;
    for(int i=0;i<5;i++){
        v += a * noise(p);
        p *= 2.0;
        a *= 0.5;
    }
    return v;
}

vec4 sampleLod(sampler2D tex, vec2 uv, float lod){
#ifdef HAS_TEX_LOD
    return texture2DLodEXT(tex, uv, max(0.0, lod));
#else
    // Fallback: no LOD available, use base level
    return texture2D(tex, uv);
#endif
}

void main(){
    vec2 uv = vTextureCoord;

    // Convert bleed radius in pixels to mip level. lod≈log2(radius).
    float radiusPx = max(0.0, uBleedRadiusPx);
    float lod = log2(max(1.0, radiusPx));

    // Domain warp the sampling coordinates using fBm so the SHAPE displaces with fibers
    // Build pixel-space position to keep fiberScale in pixels
    vec2 posPx = uv * uViewportSize;
    float freq = 1.0 / max(uFiberScale, 1e-3);
    vec2 p = posPx * freq;

    // 2-channel fBm for vector displacement
    float n1 = fbm(p + vec2(37.2, 17.9));
    float n2 = fbm(p + vec2(-11.5, 8.3));
    vec2 noiseVec = vec2(n1, n2) * 2.0 - 1.0; // ~-1..1

    // Displacement amplitude in pixels derived from radius and parameters
    float dispPx = uDisplaceRadiusPx * clamp(uFiberAmount * uSoak, 0.0, 1.0); // independent displacement radius
    vec2 dispUV = noiseVec * dispPx * inputSize.zw; // convert px -> UV
    vec2 warpedUV = clamp(uv + dispUV, vec2(0.0), vec2(1.0));

    // Primary blurred sample from mipmap at warped UV
    vec4 m0 = sampleLod(uSampler, warpedUV, lod);

    // Golden-angle spiral sampling around the pixel to improve quality without creating directional ghosts
    vec2 texel = inputSize.zw; // 1/width, 1/height
    const float PI = 3.14159265359;
    const float TWO_PI = 6.28318530718;
    const float GOLDEN_ANGLE = 2.39996323; // ~137.5 degrees

    // Iteration count scales with quality and radius, not the offset magnitude
    float baseSamples = 12.0;
    float samplesPerPx = 0.25; // add more taps for larger radius
    float iters = clamp(baseSamples + samplesPerPx * radiusPx * clamp(uQuality, 0.25, 8.0), 8.0, 72.0);

    // Small random phase based on uv to avoid banding without time dependency
    float phi = TWO_PI * hash(uv * inputSize.xy * 0.5);

    // Gaussian weighting relative to radius
    float sigma = max(1.0, 0.5 * radiusPx);
    float invTwoSigma2 = 1.0 / (2.0 * sigma * sigma);

    // Start with center mip sample
    vec4 acc = m0;
    float wsum = 1.0;

    for (int i = 0; i < 72; i++) {
        if (float(i) >= iters) break;
        float n = (float(i) + 0.5) / iters;     // 0..1
        float rPix = sqrt(n) * radiusPx;        // area-uniform radius in pixels
        float theta = n * GOLDEN_ANGLE + phi;   // golden-angle spiral
        vec2 dir = vec2(cos(theta), sin(theta));
        vec2 offset = dir * rPix * texel;       // convert pixel radius to UV
        float w = exp(-(rPix * rPix) * invTwoSigma2);
        vec4 s = sampleLod(uSampler, warpedUV + offset, lod);
        acc += s * w;
        wsum += w;
    }

    vec4 blurred = acc / max(wsum, 1e-6);

    // Paper fiber modulation via FBM (use un-warped position for stable intensity modulation)
    float fibers = fbm(uv * uViewportSize / max(uFiberScale, 1e-3));
    float modulation = 1.0 + (uFiberAmount * 2.0) * (fibers - 0.5); // ~0..2 range centered at 1

    float colorMixAmt = clamp(uColorBleed * uSoak * modulation, 0.0, 1.0);
    float alphaMixAmt = uPreserveAlpha ? 0.0 : clamp(uAlphaBleed * uSoak * modulation, 0.0, 1.0);

    // Sample base at warped UV so the shape is displaced by turbulence
    vec4 base = texture2D(uSampler, warpedUV);
    vec3 outRgb = mix(base.rgb, blurred.rgb, colorMixAmt);
    float outA = mix(base.a, blurred.a, alphaMixAmt);
    if (uPreserveAlpha) outA = base.a;

    gl_FragColor = vec4(outRgb, outA);
}
`;

    const inkBleedFilter = new PIXI.Filter(undefined, frag, {
        uViewportSize: [app.renderer.width, app.renderer.height],
        uBleedRadiusPx: blurStrength,
        uDisplaceRadiusPx: blurStrength,
        uColorBleed: DEFAULT_COLOR_BLEED,
        uAlphaBleed: DEFAULT_ALPHA_BLEED,
        uSoak: DEFAULT_SOAK,
        uFiberAmount: DEFAULT_FIBER_AMOUNT,
        uFiberScale: DEFAULT_FIBER_SCALE,
        uPreserveAlpha: DEFAULT_PRESERVE_ALPHA,
        uQuality: blurQuality,
    });

    const sourceSprite = new PIXI.Sprite(shadingTexture);
    sourceSprite.filters = [inkBleedFilter];

    const tempRT = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    const copySprite = new PIXI.Sprite(tempRT);

    return {
        rtShading: shadingTexture,
        tempRT,
        sourceSprite,
        copySprite,
        inkBleedFilter,
        blurStrength,
        displaceRadius: blurStrength,
        backgroundColor,
        blurQuality,
        colorBleed: DEFAULT_COLOR_BLEED,
        alphaBleed: DEFAULT_ALPHA_BLEED,
        soak: DEFAULT_SOAK,
        fiberAmount: DEFAULT_FIBER_AMOUNT,
        fiberScale: DEFAULT_FIBER_SCALE,
        preserveAlpha: DEFAULT_PRESERVE_ALPHA,
    };
}

export function renderShadingPass(app: PIXI.Application, ctx: ShadingPassContext): void {
    // Ensure sprites use current textures
    if (ctx.sourceSprite.texture !== ctx.rtShading) {
        ctx.sourceSprite.texture = ctx.rtShading;
    }
    if (ctx.copySprite.texture !== ctx.tempRT) {
        ctx.copySprite.texture = ctx.tempRT;
    }

    // Update uniforms
    (ctx.inkBleedFilter.uniforms as any).uViewportSize = [app.renderer.width, app.renderer.height];
    (ctx.inkBleedFilter.uniforms as any).uBleedRadiusPx = ctx.blurStrength;
    (ctx.inkBleedFilter.uniforms as any).uDisplaceRadiusPx = ctx.displaceRadius;
    (ctx.inkBleedFilter.uniforms as any).uColorBleed = ctx.colorBleed;
    (ctx.inkBleedFilter.uniforms as any).uAlphaBleed = ctx.alphaBleed;
    (ctx.inkBleedFilter.uniforms as any).uSoak = ctx.soak;
    (ctx.inkBleedFilter.uniforms as any).uFiberAmount = ctx.fiberAmount;
    (ctx.inkBleedFilter.uniforms as any).uFiberScale = ctx.fiberScale;
    (ctx.inkBleedFilter.uniforms as any).uPreserveAlpha = ctx.preserveAlpha;
    (ctx.inkBleedFilter.uniforms as any).uQuality = ctx.blurQuality;

    // Pass 1: ink-bleed into tempRT
    app.renderer.render(ctx.sourceSprite, { renderTexture: ctx.tempRT, clear: true });

    // Pass 2: copy tempRT back into rtShading (no filters)
    const previousFilters = ctx.copySprite.filters;
    ctx.copySprite.filters = null;
    app.renderer.render(ctx.copySprite, { renderTexture: ctx.rtShading, clear: true });
    ctx.copySprite.filters = previousFilters || null;
}

export function resizeShadingPass(app: PIXI.Application, ctx: ShadingPassContext): void {
    // Recreate temp RT for new size
    ctx.copySprite.texture = PIXI.Texture.EMPTY;
    ctx.tempRT.destroy(true);
    ctx.tempRT = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });
    ctx.copySprite.texture = ctx.tempRT;
    // Update viewport uniform
    (ctx.inkBleedFilter.uniforms as any).uViewportSize = [app.renderer.width, app.renderer.height];
}

export function cleanupShadingPass(ctx: ShadingPassContext): void {
    ctx.tempRT.destroy(true);
}


