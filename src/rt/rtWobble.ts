import * as PIXI from 'pixi.js';

const DEFAULT_WOBBLE_STRENGTH_PX = 3; // peak displacement in pixels
const DEFAULT_WOBBLE_SCALE = 0.035;      // cycles per pixel (lower = larger features)
const DEFAULT_WOBBLE_FPS = 3;             // frames per second for discrete phase shifts

export interface WobblePassContext {
    rtWobble: PIXI.RenderTexture;
    inputSprite: PIXI.Sprite;
    outputSprite: PIXI.Sprite;
    wobbleFilter: PIXI.Filter;
    frameCount: number;
    strengthPx: number;
    scale: number;
    fps: number;
    phaseShift: number;
    lastPhaseUpdateFrame: number;
}

export function createWobblePass(app: PIXI.Application, sourceTexture: PIXI.RenderTexture, strengthPx: number = DEFAULT_WOBBLE_STRENGTH_PX, scale: number = DEFAULT_WOBBLE_SCALE, fps: number = DEFAULT_WOBBLE_FPS): WobblePassContext {
    const frag = `
        precision highp float;
        varying vec2 vTextureCoord;
        uniform sampler2D uSampler;
        uniform vec4 inputSize;    // (w, h, 1/w, 1/h)
        uniform float uPhaseShift; // discrete random phase shift
        uniform float uStrengthPx; // pixel displacement amplitude
        uniform float uScale;      // cycles per pixel

        // Simple turbulent vector field using a blend of sin/cos waves with discrete phase shifts
        vec2 flow(vec2 uv, vec2 viewportPx){
            // convert to pixel space for scale control
            vec2 p = uv * viewportPx * uScale;
            float a = sin(p.x + uPhaseShift) + cos(p.y * 1.13 - uPhaseShift * 1.21);
            float b = cos(p.y * 0.73 + uPhaseShift * 0.91) - sin(p.x * 1.07 - uPhaseShift * 0.77);
            vec2 v = vec2(a, b);
            // avoid zero length; normalize then modulate by an S-curve for smoothness
            float len = max(length(v), 1e-4);
            vec2 dir = v / len;
            float mag = clamp(len / 2.0, 0.0, 1.0);
            return dir * mag;
        }

        void main(){
            vec2 texel = inputSize.zw;
            vec2 viewportPx = inputSize.xy; // (w, h)
            vec2 f = flow(vTextureCoord, viewportPx);
            vec2 offset = f * (uStrengthPx) * texel;
            vec2 uv = vTextureCoord + offset;
            uv = clamp(uv, vec2(0.0), vec2(1.0));
            gl_FragColor = texture2D(uSampler, uv);
        }
    `;

    const wobbleFilter = new PIXI.Filter(undefined, frag, {
        uPhaseShift: 0,
        uStrengthPx: strengthPx,
        uScale: scale,
    });

    const inputSprite = new PIXI.Sprite(sourceTexture);
    inputSprite.filters = [wobbleFilter];

    const rtWobble = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    const outputSprite = new PIXI.Sprite(rtWobble);
    outputSprite.x = 0;
    outputSprite.y = 0;

    return {
        rtWobble,
        inputSprite,
        outputSprite,
        wobbleFilter,
        frameCount: 0,
        strengthPx,
        scale,
        fps,
        phaseShift: 0,
        lastPhaseUpdateFrame: 0,
    };
}

export function renderWobblePass(app: PIXI.Application, ctx: WobblePassContext, sourceTexture: PIXI.RenderTexture): void {
    if (ctx.inputSprite.texture !== sourceTexture) {
        ctx.inputSprite.texture = sourceTexture;
    }
    
    ctx.frameCount++;
    
    // Calculate frames per phase shift (assuming 60 FPS)
    const framesPerPhaseShift = Math.max(1, Math.round(60 / ctx.fps));
    
    // Update phase shift every n frames
    if (ctx.frameCount - ctx.lastPhaseUpdateFrame >= framesPerPhaseShift) {
        ctx.phaseShift = Math.random() * Math.PI * 2; // Random phase shift 0-2π
        ctx.lastPhaseUpdateFrame = ctx.frameCount;
    }
    
    (ctx.wobbleFilter.uniforms as any).uPhaseShift = ctx.phaseShift;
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


