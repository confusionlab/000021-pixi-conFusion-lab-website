import * as PIXI from 'pixi.js';

const DEFAULT_ANTIALIASING_STRENGTH = 1.0; // Antialiasing strength multiplier
const DEFAULT_ANTIALIASING_QUALITY = 1.0;  // Quality level (1.0 = normal, 2.0+ = higher quality)

export interface AntialiasingPassContext {
    rtAntialiasing: PIXI.RenderTexture;
    inputSprite: PIXI.Sprite;
    outputSprite: PIXI.Sprite;
    antialiasingFilter: PIXI.Filter;
    strength: number;
    quality: number;
}

export function createAntialiasingPass(app: PIXI.Application, sourceTexture: PIXI.RenderTexture, strength: number = DEFAULT_ANTIALIASING_STRENGTH, quality: number = DEFAULT_ANTIALIASING_QUALITY): AntialiasingPassContext {
    const frag = `
        precision highp float;
        varying vec2 vTextureCoord;
        uniform sampler2D uSampler;
        uniform vec4 inputSize;    // (w, h, 1/w, 1/h)
        uniform float uStrength;   // Antialiasing strength
        uniform float uQuality;    // Quality level

        void main(){
            vec2 texel = inputSize.zw;
            vec2 uv = vTextureCoord;
            
            // Sample the center pixel
            vec4 center = texture2D(uSampler, uv);
            
            // Sample surrounding pixels for antialiasing
            vec4 top = texture2D(uSampler, uv + vec2(0.0, texel.y));
            vec4 bottom = texture2D(uSampler, uv + vec2(0.0, -texel.y));
            vec4 left = texture2D(uSampler, uv + vec2(-texel.x, 0.0));
            vec4 right = texture2D(uSampler, uv + vec2(texel.x, 0.0));
            
            // Sample diagonal pixels for better antialiasing
            vec4 topLeft = texture2D(uSampler, uv + vec2(-texel.x, texel.y));
            vec4 topRight = texture2D(uSampler, uv + vec2(texel.x, texel.y));
            vec4 bottomLeft = texture2D(uSampler, uv + vec2(-texel.x, -texel.y));
            vec4 bottomRight = texture2D(uSampler, uv + vec2(texel.x, -texel.y));
            
            // Calculate weighted average for antialiasing
            vec4 result = center * 4.0 + 
                         (top + bottom + left + right) * 2.0 + 
                         (topLeft + topRight + bottomLeft + bottomRight) * 1.0;
            
            // Normalize by total weight (4 + 2*4 + 1*4 = 16)
            result = result / 16.0;
            
            // Blend between original and antialiased based on strength
            result = mix(center, result, uStrength);
            
            gl_FragColor = result;
        }
    `;

    const antialiasingFilter = new PIXI.Filter(undefined, frag, {
        uStrength: strength,
        uQuality: quality,
    });

    const inputSprite = new PIXI.Sprite(sourceTexture);
    inputSprite.filters = [antialiasingFilter];

    const rtAntialiasing = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    const outputSprite = new PIXI.Sprite(rtAntialiasing);
    outputSprite.x = 0;
    outputSprite.y = 0;

    return {
        rtAntialiasing,
        inputSprite,
        outputSprite,
        antialiasingFilter,
        strength,
        quality,
    };
}

export function renderAntialiasingPass(app: PIXI.Application, ctx: AntialiasingPassContext, sourceTexture: PIXI.RenderTexture): void {
    if (ctx.inputSprite.texture !== sourceTexture) {
        ctx.inputSprite.texture = sourceTexture;
    }
    
    (ctx.antialiasingFilter.uniforms as any).uStrength = ctx.strength;
    (ctx.antialiasingFilter.uniforms as any).uQuality = ctx.quality;
    app.renderer.render(ctx.inputSprite, { renderTexture: ctx.rtAntialiasing, clear: true });
}

export function resizeAntialiasingPass(app: PIXI.Application, ctx: AntialiasingPassContext): void {
    ctx.outputSprite.texture = PIXI.Texture.EMPTY;
    ctx.rtAntialiasing.destroy(true);
    ctx.rtAntialiasing = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });
    ctx.outputSprite.texture = ctx.rtAntialiasing;
}

export function cleanupAntialiasingPass(ctx: AntialiasingPassContext): void {
    ctx.rtAntialiasing.destroy(true);
}
