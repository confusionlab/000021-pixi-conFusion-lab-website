import * as PIXI from 'pixi.js';

// Progressive blur tuning
const BLUR_STRENGTH = 70.0; // blur radius in screen pixels
const BLUR_QUALITY = 1.0;   // quality multiplier (1.0 = normal, 0.1 = low, 2.0+ = high)
// Controls how much random dithering/jitter is used in the blur sampling (0 = none, 1 = full)
const BLUR_GRAIN = 0.4;
// Controls the size of the noise grain in pixels (0.1 = very fine grain, 1.0 = fine grain, larger = coarser grain)
const BLUR_GRAIN_SIZE = 1.0;
// Controls the animation speed of the noise grain (0 = no animation, >0 = FPS)
const BLUR_GRAIN_FPS = 0.0;
// Default downscale factor for the blur render target to improve GPU performance
// Smaller values increase performance; 0.5 renders at half resolution.
export const DEFAULT_BLURRED_DOWNSCALE = 0.4;

export interface BlurredPassContext {
    rtBlurred: PIXI.RenderTexture;
    inputSprite: PIXI.Sprite;
    outputSprite: PIXI.Sprite;
    progressiveBlurFilter: PIXI.Filter;
    blurStrength: number;
    blurQuality: number;
    noiseGrain: number;
    grainSize: number;
    grainFPS: number;
}

/**
 * Create a post-process pass that applies a custom progressive blur to an input render texture (e.g., rtBlob)
 */
export interface BlurredPassOptions {
    blurStrength?: number;
    blurQuality?: number;
    noiseGrain?: number;
    grainSize?: number;
    grainFPS?: number;
}

export function createBlurredPass(app: PIXI.Application, sourceTexture: PIXI.RenderTexture, downscale: number = DEFAULT_BLURRED_DOWNSCALE, opts?: BlurredPassOptions): BlurredPassContext {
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
uniform float uGrainSize;
uniform float uGrainFPS;
uniform float uDownscale; // downscale factor applied to input sprite/RT
uniform vec2 uBlurMapSize; // actual pixel size of the blur map texture
uniform vec4 filterArea; // provided by Pixi to describe the filter frame in pixels (xy = top-left, zw = size)
uniform vec4 inputSize;  // (width, height, 1/width, 1/height) for the input texture

// Dynamic sampling configuration (reduced for performance)
const float BASE_SAMPLES = 12.0;
const float SAMPLES_PER_PX = 0.5;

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
    // Compute blur in pixels from blur map
    // Map from input texture pixels (downscaled) -> full-resolution pixels -> normalized UVs for uBlurMap
    vec2 fragPxDown = vTextureCoord * inputSize.xy;                  // pixels in the input texture frame
    vec2 fragPxFull = fragPxDown / max(uDownscale, 1e-6);            // convert to full-res pixels
    vec2 blurUV = fragPxFull / uBlurMapSize;                         // normalized against actual blur map size
    float d = texture2D(uBlurMap, blurUV).r;
    float blurPx = blurAmount * d; // pixels
    if (blurPx <= 1e-5) return texture2D(image, uv);

    // Dynamic iteration count based on blur radius in pixels and quality setting
    // uBlurQuality controls the quality multiplier (0.0 = low quality, 1.0+ = high quality)
    float qualityMultiplier = max(0.1, uBlurQuality); // Ensure minimum quality
    float iters = clamp(BASE_SAMPLES + SAMPLES_PER_PX * blurPx, 12.0, 112.0) * qualityMultiplier;

    // optional: tiny random phase if you want dithering (scaled continuously by uNoiseGrain 0..1)
    float grain = clamp(uNoiseGrain, 0.0, 1.0);
    float grainSize = max(0.1, uGrainSize); // minimum 0.1 to prevent extreme values
    float grainFPS = max(0.0, uGrainFPS); // 0 = no animation, >0 = animation speed
    
    // Add time-based animation to grain coordinates if FPS > 0
    vec2 grainCoords = gl_FragCoord.xy / grainSize;
    if (grainFPS > 0.0) {
        // Calculate frame-based animation: update every (60 / grainFPS) frames
        // Higher FPS = more frequent updates = faster animation
        float frameInterval = 60.0 / grainFPS;
        float currentFrame = floor(uTime * 60.0);
        float animationFrame = floor(currentFrame / frameInterval);
        float timeOffset = animationFrame;
        grainCoords += vec2(timeOffset, timeOffset * 0.7); // slight offset for more interesting animation
    }
    
    float phi = mix(0.0, 6.2831853 * hash12(grainCoords), grain);

    // Texel size in UV of the input texture
    vec2 texel = inputSize.zw;

    // choose sigma relative to blur radius
    float sigma = max(1.0, 0.5 * blurPx);
    float invTwoSigma2 = 1.0 / (2.0 * sigma * sigma);

    // center sample with Gaussian weight
    float w0 = exp(-0.0 * invTwoSigma2);
    vec4 center = texture2D(image, uv);
    float weightSum = w0;
    accRgb += center.rgb * w0;
    accA   += center.a   * w0;

    for (float i = 0.0; i < 112.0; i++){
        if (i >= iters) break;
        float n     = (i + 0.5) / iters;         // 0..1
        float rPix  = sqrt(n) * blurPx;          // area-uniform radius in pixels
        float theta = n * 2.39996323 + phi;      // golden angle
        vec2 dir    = vec2(cos(theta), sin(theta));

        vec2 offset = dir * rPix * texel;        // convert to UV
        float w = exp(-(rPix * rPix) * invTwoSigma2);

        // symmetric pair
        vec4 s1 = texture2D(image, uv + offset);
        vec4 s2 = texture2D(image, uv - offset);

        accRgb += (s1.rgb + s2.rgb) * w;
        accA   += (s1.a   + s2.a)   * w;
        weightSum += 2.0 * w;
    }
    return vec4(accRgb / weightSum, accA / weightSum);
}

void main(void) {
    vec2 uv = vTextureCoord;
    gl_FragColor = blurRGBA(uv, uSampler, uBlurStrength);
}
`;

    const effectiveStrength = typeof opts?.blurStrength === 'number' ? opts.blurStrength : BLUR_STRENGTH;
    const effectiveQuality = typeof opts?.blurQuality === 'number' ? opts.blurQuality : BLUR_QUALITY;
    const effectiveGrain = typeof opts?.noiseGrain === 'number' ? opts.noiseGrain : BLUR_GRAIN;
    const effectiveGrainSize = typeof opts?.grainSize === 'number' ? opts.grainSize : BLUR_GRAIN_SIZE;
    const effectiveGrainFPS = typeof opts?.grainFPS === 'number' ? opts.grainFPS : BLUR_GRAIN_FPS;

    const progressiveBlurFilter = new PIXI.Filter(undefined, blurFrag, {
        uViewportSize: [app.renderer.width, app.renderer.height],
        uTime: 0,
        // Strength is expressed in screen pixels; scale for downsampled buffer
        uBlurStrength: effectiveStrength * downscale,
        uBlurQuality: effectiveQuality,
        uNoiseGrain: effectiveGrain,
        uGrainSize: effectiveGrainSize,
        uGrainFPS: effectiveGrainFPS,
        uBlurMap: PIXI.Texture.WHITE,
        uDownscale: downscale,
        uBlurMapSize: [app.renderer.width, app.renderer.height],
    });

    const inputSprite = new PIXI.Sprite(sourceTexture);
    inputSprite.filters = [progressiveBlurFilter];
    // Scale down input sprite so the full-resolution source fits the smaller RT
    inputSprite.scale.set(downscale);

    const rtBlurred = PIXI.RenderTexture.create({
        width: app.renderer.width * downscale,
        height: app.renderer.height * downscale,
    });

    const outputSprite = new PIXI.Sprite(rtBlurred);
    outputSprite.x = 0;
    outputSprite.y = 0;
    // Upscale back to screen size when displaying/debugging the blurred texture
    outputSprite.scale.set(1 / downscale);

    return { rtBlurred, inputSprite, outputSprite, progressiveBlurFilter, blurStrength: effectiveStrength, blurQuality: effectiveQuality, noiseGrain: effectiveGrain, grainSize: effectiveGrainSize, grainFPS: effectiveGrainFPS };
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
    // Apply scaled blur strength so the final blur radius stays consistent
    const s = (ctx.inputSprite.scale?.x ?? 1);
    (ctx.progressiveBlurFilter.uniforms as any).uBlurStrength = ctx.blurStrength * s;
    (ctx.progressiveBlurFilter.uniforms as any).uBlurQuality = ctx.blurQuality;
    (ctx.progressiveBlurFilter.uniforms as any).uNoiseGrain = ctx.noiseGrain;
    (ctx.progressiveBlurFilter.uniforms as any).uGrainSize = ctx.grainSize;
    (ctx.progressiveBlurFilter.uniforms as any).uGrainFPS = ctx.grainFPS;
    (ctx.progressiveBlurFilter.uniforms as any).uDownscale = s;
    // Ensure linear sampling on blur map
    (blurMapTexture.baseTexture as any).scaleMode = PIXI.SCALE_MODES.LINEAR;
    (ctx.progressiveBlurFilter.uniforms as any).uBlurMap = blurMapTexture;
    (ctx.progressiveBlurFilter.uniforms as any).uBlurMapSize = [
        Math.max(1e-6, (blurMapTexture as any).width || blurMapTexture.baseTexture.width || app.renderer.width),
        Math.max(1e-6, (blurMapTexture as any).height || blurMapTexture.baseTexture.height || app.renderer.height)
    ];

    app.renderer.render(ctx.inputSprite, { renderTexture: ctx.rtBlurred, clear: true });
}

export function resizeBlurredPass(app: PIXI.Application, ctx: BlurredPassContext): void {
    // Avoid rendering with a destroyed texture by temporarily clearing outputs
    ctx.outputSprite.texture = PIXI.Texture.EMPTY;
    ctx.rtBlurred.destroy(true);
    const s = (ctx.inputSprite.scale?.x ?? 1);
    ctx.rtBlurred = PIXI.RenderTexture.create({
        width: app.renderer.width * s,
        height: app.renderer.height * s,
    });
    ctx.outputSprite.texture = ctx.rtBlurred;
    ctx.outputSprite.scale.set(1 / s);

    // Also refresh uniform for viewport size and scaled blur strength
    (ctx.progressiveBlurFilter.uniforms as any).uViewportSize = [app.renderer.width, app.renderer.height];
    (ctx.progressiveBlurFilter.uniforms as any).uBlurStrength = ctx.blurStrength * s;
}

export function cleanupBlurredPass(ctx: BlurredPassContext): void {
    ctx.rtBlurred.destroy(true);
}



