import * as PIXI from 'pixi.js';

// Default configuration
export const DEFAULT_SHADING_BLUR_STRENGTH = 50; // maps to bleedRadiusPx (pixels)
export const DEFAULT_SHADING_BACKGROUND_COLOR = 0xBBC7CF; // retained for compatibility
export const DEFAULT_SHADING_BLUR_QUALITY = 8; // quality multiplier (affects neighbor taps)

// Ink-bleed parameter defaults (slimmed)
const DEFAULT_FIBER_SCALE = 6.0;     // frequency scale of paper fibers
const DEFAULT_PRESERVE_ALPHA = false;

export interface ShadingPassContext {
    rtShading: PIXI.RenderTexture;
    tempRT: PIXI.RenderTexture;
    sourceSprite: PIXI.Sprite;  // uses rtShading with ink-bleed filter
    copySprite: PIXI.Sprite;    // uses tempRT without filters to copy back
    inkBleedFilter: PIXI.Filter; // now warp-only
    blurFilter: PIXI.BlurFilter; // Pixi's clean separable blur
    // Parameters (back-compat names kept)
    blurStrength: number;       // maps to bleedRadiusPx
    displaceRadius: number;     // displacement radius in pixels (separate from blur)
    backgroundColor: number;    // currently unused but preserved
    blurQuality: number;        // quality multiplier
    // Tunables
    fiberScale: number;
    preserveAlpha: boolean;
    blurGrainStrength: number;  // 0..1 randomness in blur sampling (0=smooth)
    fbmOctaves?: number;        // integer 1..8 controlling turbulence complexity
    blurBeforeWarp?: boolean;   // if true, apply blur then warp; else warp then blur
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
uniform float uDisplaceRadiusPx; // pixels (separate displacement control)
uniform float uFiberScale;      // noise frequency scale
uniform bool  uPreserveAlpha;   // if true, keep input alpha
uniform vec4  inputSize;        // (w, h, 1/w, 1/h)
uniform float uFbmOctaves;      // 1..8 number of fBm octaves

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
    // Up to 8 octaves; controlled by uniform
    for(int i=0;i<8;i++){
        if (float(i) >= uFbmOctaves) break;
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
    float dispPx = uDisplaceRadiusPx; // independent displacement radius
    vec2 dispUV = noiseVec * dispPx * inputSize.zw; // convert px -> UV
    vec2 warpedUV = clamp(uv + dispUV, vec2(0.0), vec2(1.0));

    // Output only the warped source; downstream Pixi BlurFilter will apply clean separable blur
    vec4 base = texture2D(uSampler, warpedUV);
    if (uPreserveAlpha) {
        float aOrig = texture2D(uSampler, uv).a;
        gl_FragColor = vec4(base.rgb, aOrig);
    } else {
        gl_FragColor = base;
    }
}
`;

    const inkBleedFilter = new PIXI.Filter(undefined, frag, {
        uViewportSize: [app.renderer.width, app.renderer.height],
        uDisplaceRadiusPx: blurStrength,
        uFiberScale: DEFAULT_FIBER_SCALE,
        uPreserveAlpha: DEFAULT_PRESERVE_ALPHA,
        uFbmOctaves: 5.0,
    });

    const blurFilter = new PIXI.BlurFilter();
    blurFilter.blur = blurStrength;
    blurFilter.quality = blurQuality;

    const sourceSprite = new PIXI.Sprite(shadingTexture);
    // Default order: warp then blur (can be toggled at runtime)
    sourceSprite.filters = [inkBleedFilter, blurFilter];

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
        blurFilter,
        blurStrength,
        displaceRadius: blurStrength,
        backgroundColor,
        blurQuality,
        fiberScale: DEFAULT_FIBER_SCALE,
        preserveAlpha: DEFAULT_PRESERVE_ALPHA,
        blurGrainStrength: 1.0,
        fbmOctaves: 5,
        blurBeforeWarp: false,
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
    (ctx.inkBleedFilter.uniforms as any).uDisplaceRadiusPx = ctx.displaceRadius;
    (ctx.inkBleedFilter.uniforms as any).uFiberScale = ctx.fiberScale;
    (ctx.inkBleedFilter.uniforms as any).uPreserveAlpha = ctx.preserveAlpha;
    (ctx.inkBleedFilter.uniforms as any).uFbmOctaves = Math.max(1, Math.min(8, ctx.fbmOctaves || 5));
    // Update Pixi blur filter params for clean blur
    ctx.blurFilter.blur = ctx.blurStrength;
    ctx.blurFilter.quality = ctx.blurQuality;

    // Ensure filter order matches desired pipeline
    const desiredOrderFirst = ctx.blurBeforeWarp ? ctx.blurFilter : ctx.inkBleedFilter;
    const desiredOrderSecond = ctx.blurBeforeWarp ? ctx.inkBleedFilter : ctx.blurFilter;
    const currentFilters = ctx.sourceSprite.filters || [];
    if (currentFilters.length !== 2 || currentFilters[0] !== desiredOrderFirst || currentFilters[1] !== desiredOrderSecond) {
        ctx.sourceSprite.filters = [desiredOrderFirst, desiredOrderSecond];
    }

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


