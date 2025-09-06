import * as PIXI from 'pixi.js';

const DEFAULT_ANTIALIASING_STRENGTH = 2.0; // Antialiasing strength multiplier (increased for more impact)
const DEFAULT_ANTIALIASING_QUALITY = 1.5;  // Quality level (1.0 = normal, 2.0+ = higher quality)
const DEFAULT_SHARPEN_STRENGTH = 0.3;      // Sharpen strength to counteract blur

export interface AntialiasingPassContext {
    rtAntialiasing: PIXI.RenderTexture;
    inputSprite: PIXI.Sprite;
    outputSprite: PIXI.Sprite;
    antialiasingFilter: PIXI.Filter;
    strength: number;
    quality: number;
    sharpenStrength: number;
}

export function createAntialiasingPass(app: PIXI.Application, sourceTexture: PIXI.RenderTexture, strength: number = DEFAULT_ANTIALIASING_STRENGTH, quality: number = DEFAULT_ANTIALIASING_QUALITY, sharpenStrength: number = DEFAULT_SHARPEN_STRENGTH): AntialiasingPassContext {
    const frag = `
        precision highp float;
        varying vec2 vTextureCoord;
        uniform sampler2D uSampler;
        uniform vec4 inputSize;    // (w, h, 1/w, 1/h)
        uniform float uStrength;   // Antialiasing strength
        uniform float uQuality;    // Quality level
        uniform float uSharpenStrength; // Sharpen strength to counteract blur

        // Enhanced antialiasing with edge detection and multi-pass smoothing
        void main(){
            vec2 texel = inputSize.zw;
            vec2 uv = vTextureCoord;
            
            // Sample center pixel
            vec4 center = texture2D(uSampler, uv);
            
            // Sample immediate neighbors
            vec4 top = texture2D(uSampler, uv + vec2(0.0, texel.y));
            vec4 bottom = texture2D(uSampler, uv + vec2(0.0, -texel.y));
            vec4 left = texture2D(uSampler, uv + vec2(-texel.x, 0.0));
            vec4 right = texture2D(uSampler, uv + vec2(texel.x, 0.0));
            
            // Sample diagonal neighbors
            vec4 topLeft = texture2D(uSampler, uv + vec2(-texel.x, texel.y));
            vec4 topRight = texture2D(uSampler, uv + vec2(texel.x, texel.y));
            vec4 bottomLeft = texture2D(uSampler, uv + vec2(-texel.x, -texel.y));
            vec4 bottomRight = texture2D(uSampler, uv + vec2(texel.x, -texel.y));
            
            // Sample extended neighbors for stronger smoothing
            vec4 top2 = texture2D(uSampler, uv + vec2(0.0, texel.y * 2.0));
            vec4 bottom2 = texture2D(uSampler, uv + vec2(0.0, -texel.y * 2.0));
            vec4 left2 = texture2D(uSampler, uv + vec2(-texel.x * 2.0, 0.0));
            vec4 right2 = texture2D(uSampler, uv + vec2(texel.x * 2.0, 0.0));
            
            // Calculate edge strength using luminance differences
            float centerLum = dot(center.rgb, vec3(0.299, 0.587, 0.114));
            float topLum = dot(top.rgb, vec3(0.299, 0.587, 0.114));
            float bottomLum = dot(bottom.rgb, vec3(0.299, 0.587, 0.114));
            float leftLum = dot(left.rgb, vec3(0.299, 0.587, 0.114));
            float rightLum = dot(right.rgb, vec3(0.299, 0.587, 0.114));
            
            // Calculate edge strength
            float edgeStrength = abs(centerLum - topLum) + abs(centerLum - bottomLum) + 
                                abs(centerLum - leftLum) + abs(centerLum - rightLum);
            edgeStrength = clamp(edgeStrength * 2.0, 0.0, 1.0);
            
            // Multi-level antialiasing based on edge strength
            vec4 result;
            
            if (edgeStrength > 0.3) {
                // Strong edges: use aggressive smoothing
                result = center * 1.0 + 
                        (top + bottom + left + right) * 1.5 + 
                        (topLeft + topRight + bottomLeft + bottomRight) * 1.0 +
                        (top2 + bottom2 + left2 + right2) * 0.5;
                result = result / 12.0;
            } else if (edgeStrength > 0.1) {
                // Medium edges: moderate smoothing
                result = center * 2.0 + 
                        (top + bottom + left + right) * 1.5 + 
                        (topLeft + topRight + bottomLeft + bottomRight) * 1.0;
                result = result / 10.0;
            } else {
                // Weak edges: light smoothing
                result = center * 4.0 + 
                        (top + bottom + left + right) * 2.0 + 
                        (topLeft + topRight + bottomLeft + bottomRight) * 1.0;
                result = result / 16.0;
            }
            
            // Apply quality-based enhancement
            float qualityFactor = uQuality;
            result = mix(center, result, qualityFactor);
            
            // Apply strength-based blending
            result = mix(center, result, uStrength);
            
            // Apply sharpen effect to counteract blur
            if (uSharpenStrength > 0.0) {
                // Unsharp mask: center * (1 + sharpen) - blurred * sharpen
                vec4 sharpenResult = result * (1.0 + uSharpenStrength) - center * uSharpenStrength;
                result = mix(result, sharpenResult, uSharpenStrength);
            }
            
            gl_FragColor = result;
        }
    `;

    const antialiasingFilter = new PIXI.Filter(undefined, frag, {
        uStrength: strength,
        uQuality: quality,
        uSharpenStrength: sharpenStrength,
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
        sharpenStrength,
    };
}

export function renderAntialiasingPass(app: PIXI.Application, ctx: AntialiasingPassContext, sourceTexture: PIXI.RenderTexture): void {
    if (ctx.inputSprite.texture !== sourceTexture) {
        ctx.inputSprite.texture = sourceTexture;
    }
    
    (ctx.antialiasingFilter.uniforms as any).uStrength = ctx.strength;
    (ctx.antialiasingFilter.uniforms as any).uQuality = ctx.quality;
    (ctx.antialiasingFilter.uniforms as any).uSharpenStrength = ctx.sharpenStrength;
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
