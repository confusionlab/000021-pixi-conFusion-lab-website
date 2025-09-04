import * as PIXI from 'pixi.js';

// Matte choker configuration
const MATTE_THRESHOLD = 0.5;  // 0..1
const MATTE_FEATHER = 0.03;    // 0..0.2

// Blur configuration
const BLUR_RADIUS = 50;        // Blur strength
const BLUR_QUALITY = 12;       // Blur quality (higher = better but slower)
// Render the blur at a lower internal resolution to improve GPU performance.
// A 0.5 resolution cuts the pixels processed to a quarter while the heavy blur
// keeps visual fidelity effectively the same.
const BLUR_RESOLUTION = 0.5;

export interface BlobPassContext {
    rtBlob: PIXI.RenderTexture;
    processingSprite: PIXI.Sprite;
    outputSprite: PIXI.Sprite;
    blurFilter: PIXI.BlurFilter;
    matteFilter: PIXI.Filter;
}

export function createBlobPass(app: PIXI.Application, sourceTexture: PIXI.RenderTexture): BlobPassContext {
    const blurFilter = new PIXI.BlurFilter();
    // Use configurable blur settings
    blurFilter.blur = BLUR_RADIUS;
    blurFilter.quality = BLUR_QUALITY;
    // Downsample the blur processing for a large speed boost without visible loss
    blurFilter.resolution = BLUR_RESOLUTION;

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
        uThreshold: MATTE_THRESHOLD,
        uFeather: MATTE_FEATHER,
    });

    const processingSprite = new PIXI.Sprite(sourceTexture);
    // Apply blur first, then matte choker
    processingSprite.filters = [blurFilter, matteFilter];

    const rtBlob = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    const outputSprite = new PIXI.Sprite(rtBlob);
    outputSprite.x = 0;
    outputSprite.y = 0;

    return { rtBlob, processingSprite, outputSprite, blurFilter, matteFilter };
}

export function renderBlobPass(app: PIXI.Application, ctx: BlobPassContext, sourceTexture: PIXI.RenderTexture): void {
    // Ensure processing sprite uses the latest source texture (in case it was recreated)
    if (ctx.processingSprite.texture !== sourceTexture) {
        // RenderTexture extends Texture, so we can assign it directly
        ctx.processingSprite.texture = sourceTexture;
    }

    app.renderer.render(ctx.processingSprite, { renderTexture: ctx.rtBlob, clear: true });
}

export function resizeBlobPass(app: PIXI.Application, ctx: BlobPassContext): void {
    // Recreate rtBlob to match new renderer size
    // Ensure any sprites using this texture are temporarily safe
    const previousTexture = ctx.outputSprite.texture;
    ctx.outputSprite.texture = PIXI.Texture.EMPTY;
    ctx.rtBlob.destroy(true);
    ctx.rtBlob = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });
    ctx.outputSprite.texture = ctx.rtBlob;
    // previousTexture is now destroyed; output sprite uses new safe texture
}

export function cleanupBlobPass(ctx: BlobPassContext): void {
    ctx.rtBlob.destroy(true);
}


