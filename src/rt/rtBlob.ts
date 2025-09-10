import * as PIXI from 'pixi.js';

// Matte choker configuration
const MATTE_THRESHOLD = 0.5;  // 0..1
const MATTE_FEATHER = 0.03;    // 0..0.2

// Blur configuration
const BLUR_RADIUS = 50;        // Blur strength
const BLUR_QUALITY = 12;       // Blur quality (higher = better but slower)

// Default downscale factor for the blur+matte processing RT
// e.g., 0.5 renders at half-resolution for a 4x pixel reduction.
export const DEFAULT_BLOB_DOWNSCALE = 0.5;

export interface BlobPassContext {
    rtBlob: PIXI.RenderTexture;
    rtBlobLow: PIXI.RenderTexture;
    processingSprite: PIXI.Sprite;
    outputSprite: PIXI.Sprite;
    blurFilter: PIXI.BlurFilter;
    matteFilter: PIXI.Filter;
    downscale: number;
    blurRadius: number;
    blurQuality: number;
    matteThreshold: number;
    matteFeather: number;
}

export interface BlobPassOptions {
    blurRadius?: number;
    blurQuality?: number;
    matteThreshold?: number;
    matteFeather?: number;
}

export function createBlobPass(app: PIXI.Application, sourceTexture: PIXI.RenderTexture, downscale: number = DEFAULT_BLOB_DOWNSCALE, opts?: BlobPassOptions): BlobPassContext {
    const blurFilter = new PIXI.BlurFilter();
    // Use configurable blur settings
    // Keep visual radius consistent when downscaling by applying strength in low-res pixels
    const effectiveBlurRadius = typeof opts?.blurRadius === 'number' ? opts.blurRadius : BLUR_RADIUS;
    const effectiveBlurQuality = typeof opts?.blurQuality === 'number' ? opts.blurQuality : BLUR_QUALITY;
    blurFilter.blur = effectiveBlurRadius * downscale;
    blurFilter.quality = effectiveBlurQuality;
    // Keep blur resolution at 1 since the RT is already downscaled
    blurFilter.resolution = 1;
    // Avoid extra padding work; assume edges allow minimal padding
    blurFilter.autoFit = false;
    blurFilter.padding = 0;

    // Matte choker filter (threshold alpha after blur)
    const matteChokerFragment = `
        precision mediump float;
        varying vec2 vTextureCoord;
        uniform sampler2D uSampler; // Input from previous filter stage
        uniform float uThreshold;    // 0..1
        uniform float uFeather;      // 0..0.2
        void main(void) {
            vec4 color = texture2D(uSampler, vTextureCoord);
            // Soft step instead of hard cutoff
            float alpha = smoothstep(uThreshold - uFeather,
                                   uThreshold + uFeather,
                                   color.a);
            // Make RGB black, keep alpha
            gl_FragColor = vec4(0.0, 0.0, 0.0, alpha);
        }
    `;
    const matteFilter = new PIXI.Filter(undefined, matteChokerFragment, {
        uThreshold: typeof opts?.matteThreshold === 'number' ? opts.matteThreshold : MATTE_THRESHOLD,
        uFeather: typeof opts?.matteFeather === 'number' ? opts.matteFeather : MATTE_FEATHER,
    });

    // Create processing sprite and scale down to match low-res RT
    const processingSprite = new PIXI.Sprite(sourceTexture);
    processingSprite.filters = [blurFilter, matteFilter];
    processingSprite.x = 0;
    processingSprite.y = 0;
    processingSprite.scale.set(downscale);

    // Low-resolution processing RT
    const rtBlobLow = PIXI.RenderTexture.create({
        width: Math.max(1, Math.round(app.renderer.width * downscale)),
        height: Math.max(1, Math.round(app.renderer.height * downscale)),
    });

    // Full-resolution output RT (exported)
    const rtBlob = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    // Sprite to upscale low-res result back to full size
    const outputSprite = new PIXI.Sprite(rtBlobLow);
    outputSprite.x = 0;
    outputSprite.y = 0;
    outputSprite.scale.set(1 / downscale);
    // Ensure smooth upscaling
    if (outputSprite.texture && outputSprite.texture.baseTexture) {
        outputSprite.texture.baseTexture.scaleMode = PIXI.SCALE_MODES.LINEAR;
    }

    return { 
        rtBlob, 
        rtBlobLow, 
        processingSprite, 
        outputSprite, 
        blurFilter, 
        matteFilter, 
        downscale,
        blurRadius: effectiveBlurRadius,
        blurQuality: effectiveBlurQuality,
        matteThreshold: typeof opts?.matteThreshold === 'number' ? opts.matteThreshold : MATTE_THRESHOLD,
        matteFeather: typeof opts?.matteFeather === 'number' ? opts.matteFeather : MATTE_FEATHER,
    };
}

export function renderBlobPass(app: PIXI.Application, ctx: BlobPassContext, sourceTexture: PIXI.RenderTexture): void {
    // Ensure processing sprite uses the latest source texture (in case it was recreated)
    if (ctx.processingSprite.texture !== sourceTexture) {
        // RenderTexture extends Texture, so we can assign it directly
        ctx.processingSprite.texture = sourceTexture;
    }
    
    // Update blur filter with current parameters
    ctx.blurFilter.blur = ctx.blurRadius * ctx.downscale;
    ctx.blurFilter.quality = ctx.blurQuality;
    
    // Update matte filter with current parameters
    (ctx.matteFilter.uniforms as any).uThreshold = ctx.matteThreshold;
    (ctx.matteFilter.uniforms as any).uFeather = ctx.matteFeather;
    
    // 1) Render blur+matte at low resolution
    app.renderer.render(ctx.processingSprite, { renderTexture: ctx.rtBlobLow, clear: true });
    // 2) Upscale the low-res result into the full-resolution output RT
    app.renderer.render(ctx.outputSprite, { renderTexture: ctx.rtBlob, clear: true });
}

export function resizeBlobPass(app: PIXI.Application, ctx: BlobPassContext): void {
    // Recreate rtBlob to match new renderer size
    // Ensure any sprites using this texture are temporarily safe
    ctx.outputSprite.texture = PIXI.Texture.EMPTY;

    // Destroy and recreate low-res processing RT
    if (ctx.rtBlobLow) ctx.rtBlobLow.destroy(true);
    ctx.rtBlobLow = PIXI.RenderTexture.create({
        width: Math.max(1, Math.round(app.renderer.width * ctx.downscale)),
        height: Math.max(1, Math.round(app.renderer.height * ctx.downscale)),
    });

    // Recreate full-res output RT
    ctx.rtBlob.destroy(true);
    ctx.rtBlob = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    // Rewire output sprite to use low-res input and ensure smooth scaling
    ctx.outputSprite.texture = ctx.rtBlobLow;
    if (ctx.outputSprite.texture && ctx.outputSprite.texture.baseTexture) {
        ctx.outputSprite.texture.baseTexture.scaleMode = PIXI.SCALE_MODES.LINEAR;
    }
    // Maintain transforms after resize
    ctx.processingSprite.scale.set(ctx.downscale);
    ctx.outputSprite.scale.set(1 / ctx.downscale);
}

export function cleanupBlobPass(ctx: BlobPassContext): void {
    if (ctx.rtBlobLow) ctx.rtBlobLow.destroy(true);
    ctx.rtBlob.destroy(true);
}

