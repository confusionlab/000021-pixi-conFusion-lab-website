import * as PIXI from 'pixi.js';

// Note: Default values are now centralized in sceneConfig.ts
export const DEFAULT_BLOB_DOWNSCALE = 0.5; // Kept for backward compatibility

export interface BlobPassContext {
    rtBlob: PIXI.RenderTexture;
    rtBlobLow: PIXI.RenderTexture;
    processingSprite: PIXI.Sprite;
    outputSprite: PIXI.Sprite;
    blurFilter: PIXI.BlurFilter;
    matteFilter: PIXI.Filter;
    matteUniforms: PIXI.UniformGroup;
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
    const effectiveBlurRadius = typeof opts?.blurRadius === 'number' ? opts.blurRadius : 50; // Will be overridden by context values
    const effectiveBlurQuality = typeof opts?.blurQuality === 'number' ? opts.blurQuality : 12; // Will be overridden by context values
    blurFilter.strength = effectiveBlurRadius * downscale;
    blurFilter.quality = effectiveBlurQuality;
    // Keep blur resolution at 1 since the RT is already downscaled
    blurFilter.resolution = 1;
    // Avoid extra padding work; assume edges allow minimal padding
    // blurFilter.autoFit = false; // Removed in Pixi v8
    blurFilter.padding = 0;

    // Matte choker filter (threshold red channel after blur)
    const matteChokerFragment = `
        precision mediump float;
        varying vec2 vTextureCoord;
        uniform sampler2D uSampler; // Input from previous filter stage
        uniform float uThreshold;    // 0..1
        uniform float uFeather;      // 0..0.2
        void main(void) {
            vec4 color = texture2D(uSampler, vTextureCoord);
            // Use red channel directly (most performant)
            float redChannel = color.r;
            // Soft step instead of hard cutoff
            float alpha = smoothstep(uThreshold - uFeather,
                                   uThreshold + uFeather,
                                   redChannel);
            // Make RGB black, keep alpha
            gl_FragColor = vec4(0.0, 0.0, 0.0, alpha);
        }
    `;
    const vert = `attribute vec2 aPosition;varying vec2 vTextureCoord;uniform vec4 inputSize;uniform vec4 outputFrame;void main(){vTextureCoord=aPosition;vec2 position=aPosition*max(outputFrame.zw,vec2(0.))+outputFrame.xy;gl_Position=vec4((position/inputSize.xy)*2.0-1.0,0.0,1.0);}`;
    const matteUniforms = new PIXI.UniformGroup({
        uThreshold: { type: 'f32', value: typeof opts?.matteThreshold === 'number' ? opts.matteThreshold : 0.5 },
        uFeather: { type: 'f32', value: typeof opts?.matteFeather === 'number' ? opts.matteFeather : 0.03 },
    });

    const matteFilter = PIXI.Filter.from({
        gl: {
            vertex: vert,
            fragment: matteChokerFragment,
        },
        resources: {
            matteUniforms,
        },
    });

    // Create processing sprite and scale down to match low-res RT
    const processingSprite = new PIXI.Sprite(sourceTexture);
    processingSprite.eventMode = 'none';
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
    outputSprite.eventMode = 'none';
    outputSprite.x = 0;
    outputSprite.y = 0;
    outputSprite.scale.set(1 / downscale);
    // Ensure smooth upscaling
    const outputSource = (outputSprite.texture as any)?.source ?? (outputSprite.texture as any)?._source;
    if (outputSource?.style) {
        outputSource.style.scaleMode = 'linear';
    }

    return {
        rtBlob,
        rtBlobLow,
        processingSprite,
        outputSprite,
        blurFilter,
        matteFilter,
        matteUniforms,
        downscale,
        blurRadius: effectiveBlurRadius,
        blurQuality: effectiveBlurQuality,
        matteThreshold: typeof opts?.matteThreshold === 'number' ? opts.matteThreshold : 0.5, // Will be overridden by context values
        matteFeather: typeof opts?.matteFeather === 'number' ? opts.matteFeather : 0.03, // Will be overridden by context values
    };
}

export function renderBlobPass(app: PIXI.Application, ctx: BlobPassContext, sourceTexture: PIXI.RenderTexture): void {
    // Ensure processing sprite uses the latest source texture (in case it was recreated)
    if (ctx.processingSprite.texture !== sourceTexture) {
        // RenderTexture extends Texture, so we can assign it directly
        ctx.processingSprite.texture = sourceTexture;
    }

    // Update blur filter with current parameters
    ctx.blurFilter.strength = ctx.blurRadius * ctx.downscale;
    ctx.blurFilter.quality = ctx.blurQuality;

    // Update matte filter with current parameters
    const uniforms = ctx.matteUniforms.uniforms as Record<string, number>;
    uniforms.uThreshold = ctx.matteThreshold;
    uniforms.uFeather = ctx.matteFeather;
    ctx.matteUniforms.update();

    // 1) Render blur+matte at low resolution
    app.renderer.render(ctx.processingSprite, { target: ctx.rtBlobLow as any, clear: true } as any);
    // 2) Upscale the low-res result into the full-resolution output RT
    app.renderer.render(ctx.outputSprite, { target: ctx.rtBlob as any, clear: true } as any);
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
    const resizedOutputSource = (ctx.outputSprite.texture as any)?.source ?? (ctx.outputSprite.texture as any)?._source;
    if (resizedOutputSource?.style) {
        resizedOutputSource.style.scaleMode = 'linear';
    }
    // Maintain transforms after resize
    ctx.processingSprite.scale.set(ctx.downscale);
    ctx.outputSprite.scale.set(1 / ctx.downscale);
}

export function cleanupBlobPass(ctx: BlobPassContext): void {
    if (ctx.rtBlobLow) ctx.rtBlobLow.destroy(true);
    ctx.rtBlob.destroy(true);
}
