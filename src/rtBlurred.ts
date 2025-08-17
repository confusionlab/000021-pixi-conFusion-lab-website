import * as PIXI from 'pixi.js';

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
uniform vec2 uViewportSize;
uniform float uTime;

float rand(vec2 co){
  return fract(sin(dot(co.xy ,vec2(12.9898,78.233))) * 43758.5453);
}

vec3 blur(vec2 uv, sampler2D image, float blurAmount){
  vec3 blurredImage = vec3(0.);
  // Progressive blur: strongest at top/bottom, weakest at vertical center
  float d = abs(uv.y - 0.5);
  float gradient = smoothstep(0.20, 0.50, d);
  #define repeats 40.
  for (float i = 0.; i < repeats; i++) { 
    vec2 q = vec2(cos((i / repeats) * 6.2831), sin((i / repeats) * 6.2831)) * (rand(vec2(i, uv.x + uv.y)) + blurAmount); 
    vec2 uv2 = uv + (q * blurAmount * gradient);
    blurredImage += texture2D(image, uv2).rgb / 2.;
    q = vec2(cos((i / repeats) * 6.2831), sin((i / repeats) * 6.2831)) * (rand(vec2(i + 2., uv.x + uv.y + 24.)) + blurAmount); 
    uv2 = uv + (q * blurAmount * gradient);
    blurredImage += texture2D(image, uv2).rgb / 2.;
  }
  return blurredImage / repeats;
}

float blurAlpha(vec2 uv, sampler2D image, float blurAmount){
  float alphaAccum = 0.0;
  float d = abs(uv.y - 0.5);
  float gradient = smoothstep(0.20, 0.50, d);
  #define repeatsA 40.
  for (float i = 0.; i < repeatsA; i++) {
    vec2 q = vec2(cos((i / repeatsA) * 6.2831), sin((i / repeatsA) * 6.2831)) * (rand(vec2(i, uv.x + uv.y)) + blurAmount);
    vec2 uv2 = uv + (q * blurAmount * gradient);
    alphaAccum += texture2D(image, uv2).a / 2.0;
    q = vec2(cos((i / repeatsA) * 6.2831), sin((i / repeatsA) * 6.2831)) * (rand(vec2(i + 2., uv.x + uv.y + 24.)) + blurAmount);
    uv2 = uv + (q * blurAmount * gradient);
    alphaAccum += texture2D(image, uv2).a / 2.0;
  }
  return alphaAccum / repeatsA;
}

void main(void) {
  vec2 uv = vTextureCoord;
  vec3 col = blur(uv, uSampler, 0.08);
  float a = blurAlpha(uv, uSampler, 0.08);
  gl_FragColor = vec4(col, a);
}
`;

    const progressiveBlurFilter = new PIXI.Filter(undefined, blurFrag, {
        uViewportSize: [app.renderer.width, app.renderer.height],
        uTime: 0,
    });

    const inputSprite = new PIXI.Sprite(sourceTexture);
    inputSprite.filters = [progressiveBlurFilter];

    const rtBlurred = PIXI.RenderTexture.create({
        width: app.screen.width,
        height: app.screen.height,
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
export function renderBlurredPass(app: PIXI.Application, ctx: BlurredPassContext, sourceTexture: PIXI.RenderTexture): void {
    if (ctx.inputSprite.texture !== sourceTexture) {
        ctx.inputSprite.texture = sourceTexture;
    }

    // Animate uniforms and keep viewport in sync
    (ctx.progressiveBlurFilter.uniforms as any).uTime += 0.016;
    (ctx.progressiveBlurFilter.uniforms as any).uViewportSize = [app.renderer.width, app.renderer.height];

    app.renderer.render(ctx.inputSprite, { renderTexture: ctx.rtBlurred, clear: true });
}

export function resizeBlurredPass(app: PIXI.Application, ctx: BlurredPassContext): void {
    // Avoid rendering with a destroyed texture by temporarily clearing outputs
    ctx.outputSprite.texture = PIXI.Texture.EMPTY;
    ctx.rtBlurred.destroy(true);
    ctx.rtBlurred = PIXI.RenderTexture.create({
        width: app.screen.width,
        height: app.screen.height,
    });
    ctx.outputSprite.texture = ctx.rtBlurred;

    // Also refresh uniform for viewport size
    (ctx.progressiveBlurFilter.uniforms as any).uViewportSize = [app.renderer.width, app.renderer.height];
}

export function cleanupBlurredPass(ctx: BlurredPassContext): void {
    ctx.rtBlurred.destroy(true);
}


