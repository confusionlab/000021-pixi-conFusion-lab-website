import * as PIXI from 'pixi.js';

// Note: Default values are now centralized in sceneConfig.ts

export interface WobblePassContext {
    rtWobble: PIXI.RenderTexture;
    inputSprite: PIXI.Sprite;
    outputSprite: PIXI.Sprite;
    wobbleFilter: PIXI.Filter;
    strengthPx: number;
    scale: number;
    fps: number; // Kept for backwards compatibility but now controls animation speed
    time: number; // Continuous time value for smooth animation
    animationSpeed: number; // Speed multiplier for smooth animation
}

export function createWobblePass(app: PIXI.Application, sourceTexture: PIXI.RenderTexture, strengthPx: number, scale: number, fps: number): WobblePassContext {
    const frag = `
        precision highp float;
        varying vec2 vTextureCoord;
        uniform sampler2D uSampler;
        uniform vec4 inputSize;    // (w, h, 1/w, 1/h)
        uniform float uTime;       // continuous time value for smooth animation
        uniform float uStrengthPx; // pixel displacement amplitude
        uniform float uScale;      // cycles per pixel

        // Smooth continuous turbulent vector field using time-based sin/cos waves
        vec2 flow(vec2 uv, vec2 viewportPx, float time){
            // convert to pixel space for scale control
            vec2 p = uv * viewportPx * uScale;
            
            // Multiple layers of sin/cos waves with different frequencies and time offsets
            // for more organic, flowing distortion
            float a = sin(p.x + time) + cos(p.y * 1.13 - time * 1.21);
            float b = cos(p.y * 0.73 + time * 0.91) - sin(p.x * 1.07 - time * 0.77);
            
            // Add secondary layer for more complexity
            a += sin(p.x * 0.5 - time * 0.6) * 0.5;
            b += cos(p.y * 0.5 + time * 0.5) * 0.5;
            
            vec2 v = vec2(a, b);
            // avoid zero length; normalize then modulate by an S-curve for smoothness
            float len = max(length(v), 1e-4);
            vec2 dir = v / len;
            float mag = clamp(len / 3.0, 0.0, 1.0); // Divide by 3 due to added layers
            return dir * mag;
        }

        void main(){
            vec2 texel = inputSize.zw;
            vec2 viewportPx = inputSize.xy; // (w, h)
            vec2 f = flow(vTextureCoord, viewportPx, uTime);
            vec2 offset = f * (uStrengthPx) * texel;
            vec2 uv = vTextureCoord + offset;
            uv = clamp(uv, vec2(0.0), vec2(1.0));
            gl_FragColor = texture2D(uSampler, uv);
        }
    `;

    const wobbleFilter = new PIXI.Filter(undefined, frag, {
        uTime: 0,
        uStrengthPx: strengthPx,
        uScale: scale,
    });

    const inputSprite = new PIXI.Sprite(sourceTexture);
    inputSprite.interactive = false;
    inputSprite.filters = [wobbleFilter];

    const rtWobble = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    const outputSprite = new PIXI.Sprite(rtWobble);
    outputSprite.interactive = false;
    outputSprite.x = 0;
    outputSprite.y = 0;

    // Convert fps to animation speed (higher fps = faster animation)
    // If fps is 0, use default speed of 1.0
    const animationSpeed = fps > 0 ? fps / 60 : 1.0;

    return {
        rtWobble,
        inputSprite,
        outputSprite,
        wobbleFilter,
        strengthPx,
        scale,
        fps,
        time: 0,
        animationSpeed,
    };
}

export function renderWobblePass(app: PIXI.Application, ctx: WobblePassContext, sourceTexture: PIXI.RenderTexture): void {
    if (ctx.inputSprite.texture !== sourceTexture) {
        ctx.inputSprite.texture = sourceTexture;
    }

    // Smoothly increment time based on animation speed
    // Assuming 60 FPS, increment by (1/60) * animationSpeed per frame
    ctx.time += (1 / 60) * ctx.animationSpeed;

    // Update shader uniforms with smooth continuous time
    (ctx.wobbleFilter.uniforms as any).uTime = ctx.time;
    (ctx.wobbleFilter.uniforms as any).uStrengthPx = ctx.strengthPx;
    (ctx.wobbleFilter.uniforms as any).uScale = ctx.scale;
    app.renderer.render(ctx.inputSprite, { renderTexture: ctx.rtWobble, clear: true });
}

export function resizeWobblePass(app: PIXI.Application, ctx: WobblePassContext): void {
    ctx.outputSprite.texture = PIXI.Texture.EMPTY;
    ctx.rtWobble.destroy(true);
    ctx.rtWobble = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });
    ctx.outputSprite.texture = ctx.rtWobble;
}

export function cleanupWobblePass(ctx: WobblePassContext): void {
    ctx.rtWobble.destroy(true);
}


