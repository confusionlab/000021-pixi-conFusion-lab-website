import * as PIXI from 'pixi.js';

// Progressive blur tuning
const BLUR_STRENGTH = 0.03; // sampling radius scalar
const BLUR_QUALITY = 40.0;  // 1..40 effective iterations (higher = smoother & slower)
// Controls how much random dithering/jitter is used in the blur sampling (0 = none, 1 = full)
const BLUR_GRAIN = 0.0;

export interface BlurredPassContext {
    rtBlurred: PIXI.RenderTexture;
    inputSprite: PIXI.Sprite;
    outputSprite: PIXI.Sprite;
    progressiveBlurFilter: PIXI.Filter;
}

/**
 * Create a post-process pass that applies a custom progressive blur to an input render texture (e.g., rtBlob)
 */
export function createBlurredPass(app: PIXI.Application, sourceTexture: PIXI.RenderTexture): BlurredPassContext {
    const blurFrag = `
precision highp float;

varying vec2 vTextureCoord;
uniform sampler2D uSampler;
uniform sampler2D uBlurMap;
uniform vec2 uViewportSize;
uniform float uTime;
uniform float uBlurStrength;
uniform float uBlurQuality;
uniform float uNoiseGrain;
uniform vec4 filterArea; // provided by Pixi to describe the filter frame in pixels (xy = top-left, zw = size)
uniform vec4 inputSize;  // (width, height, 1/width, 1/height) for the input texture

// Golden-angle spiral (no diagonal correlation)
float hash12(vec2 p){
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yxz + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

// Single pass RGB+A blur using golden-angle spiral sampling
vec4 blurRGBA(vec2 uv, sampler2D image, float blurAmount){
    vec3 accRgb = vec3(0.0);
    float accA = 0.0;
    float iters = clamp(uBlurQuality, 1.0, 100.0);
    float phiRand = hash12(gl_FragCoord.xy);
    float phi = mix(0.0, 6.2831853 * phiRand, clamp(uNoiseGrain, 0.0, 1.0)); // noise-controlled phase
    // Sample blur map in the same UV space as the input to avoid mismatches
    float d = texture2D(uBlurMap, vTextureCoord).r; // 0 = no blur, 1 = full blur
    // Early out: no blur needed here
    float blur = blurAmount * d;
    if (blur <= 1e-5) {
        return texture2D(image, uv);
    }
    // Use inputSize to compute texel size and aspect ratio for isotropic sampling in pixels
    vec2 texel = inputSize.zw;
    vec2 aspect = vec2(inputSize.y / inputSize.x, 1.0);

    for (float i = 0.0; i < 100.0; i++){
        if (i >= iters) break;
        float n = (i + 0.5) / iters;                // radius stratification
        float theta = n * 2.39996323 + phi;         // golden angle
        vec2 dir = vec2(cos(theta), sin(theta)) * aspect;
        vec2 uv2 = clamp(uv + dir * (n * blur), 0.0, 1.0);
        vec4 s = texture2D(image, uv2);
        accRgb += s.rgb;
        accA += s.a;
    }
    return vec4(accRgb / iters, accA / iters);
}

void main(void) {
    vec2 uv = vTextureCoord;
    gl_FragColor = blurRGBA(uv, uSampler, uBlurStrength);
}
`;

    const progressiveBlurFilter = new PIXI.Filter(undefined, blurFrag, {
        uViewportSize: [app.renderer.width, app.renderer.height],
        uTime: 0,
        uBlurStrength: BLUR_STRENGTH,
        uBlurQuality: BLUR_QUALITY,
        uNoiseGrain: BLUR_GRAIN,
        uBlurMap: PIXI.Texture.WHITE,
    });

    const inputSprite = new PIXI.Sprite(sourceTexture);
    inputSprite.filters = [progressiveBlurFilter];

    const rtBlurred = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    const outputSprite = new PIXI.Sprite(rtBlurred);
    outputSprite.x = 0;
    outputSprite.y = 0;

    return { rtBlurred, inputSprite, outputSprite, progressiveBlurFilter };
}

/**
 * Render the blurred pass from the current source texture into rtBlurred.
 * Call this each frame after the source texture (e.g., rtBlob) has been updated.
 */
export function renderBlurredPass(app: PIXI.Application, ctx: BlurredPassContext, sourceTexture: PIXI.RenderTexture, blurMapTexture: PIXI.RenderTexture): void {
    if (ctx.inputSprite.texture !== sourceTexture) {
        ctx.inputSprite.texture = sourceTexture;
    }

    // Animate uniforms and keep viewport in sync
    (ctx.progressiveBlurFilter.uniforms as any).uTime += 0.016;
    (ctx.progressiveBlurFilter.uniforms as any).uViewportSize = [app.renderer.width, app.renderer.height];
    (ctx.progressiveBlurFilter.uniforms as any).uBlurStrength = BLUR_STRENGTH;
    (ctx.progressiveBlurFilter.uniforms as any).uBlurQuality = BLUR_QUALITY;
    (ctx.progressiveBlurFilter.uniforms as any).uNoiseGrain = BLUR_GRAIN;
    (ctx.progressiveBlurFilter.uniforms as any).uBlurMap = blurMapTexture;

    app.renderer.render(ctx.inputSprite, { renderTexture: ctx.rtBlurred, clear: true });
}

export function resizeBlurredPass(app: PIXI.Application, ctx: BlurredPassContext): void {
    // Avoid rendering with a destroyed texture by temporarily clearing outputs
    ctx.outputSprite.texture = PIXI.Texture.EMPTY;
    ctx.rtBlurred.destroy(true);
    ctx.rtBlurred = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });
    ctx.outputSprite.texture = ctx.rtBlurred;

    // Also refresh uniform for viewport size
    (ctx.progressiveBlurFilter.uniforms as any).uViewportSize = [app.renderer.width, app.renderer.height];
}

export function cleanupBlurredPass(ctx: BlurredPassContext): void {
    ctx.rtBlurred.destroy(true);
}


