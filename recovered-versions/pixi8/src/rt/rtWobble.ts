import * as PIXI from 'pixi.js';

// Note: Default values are now centralized in sceneConfig.ts

export interface WobblePassContext {
    rtWobble: PIXI.RenderTexture;
    inputSprite: PIXI.Sprite;
    outputSprite: PIXI.Sprite;
    wobbleFilter: PIXI.Filter;
    wobbleUniforms: PIXI.UniformGroup;
    frameCount: number;
    strengthPx: number;
    scale: number;
    fps: number;
    phaseShift: number;
    lastPhaseUpdateFrame: number;
}

export function createWobblePass(app: PIXI.Application, sourceTexture: PIXI.RenderTexture, strengthPx: number, scale: number, fps: number): WobblePassContext {
    // Default vertex shader for filters
    const vert = `
        attribute vec2 aPosition;
        varying vec2 vTextureCoord;
        
        uniform vec4 inputSize;
        uniform vec4 outputFrame;
        uniform vec2 filterCoord;
        
        void main() {
            vTextureCoord = aPosition;
            vec2 position = aPosition * max(outputFrame.zw, vec2(0.)) + outputFrame.xy;
            gl_Position = vec4((position / inputSize.xy) * 2.0 - 1.0, 0.0, 1.0);
        }
    `;
    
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

    const wobbleUniforms = new PIXI.UniformGroup({
        uPhaseShift: { type: 'f32', value: 0 },
        uStrengthPx: { type: 'f32', value: strengthPx },
        uScale: { type: 'f32', value: scale },
    });

    const wobbleFilter = PIXI.Filter.from({
        gl: {
            vertex: vert,
            fragment: frag,
        },
        resources: {
            wobbleUniforms,
        },
    });

    const inputSprite = new PIXI.Sprite(sourceTexture);
    inputSprite.eventMode = 'none';
    inputSprite.filters = [wobbleFilter];

    const rtWobble = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    const outputSprite = new PIXI.Sprite(rtWobble);
    outputSprite.eventMode = 'none';
    outputSprite.x = 0;
    outputSprite.y = 0;

    return {
        rtWobble,
        inputSprite,
        outputSprite,
        wobbleFilter,
        wobbleUniforms,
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

    const uniforms = ctx.wobbleUniforms.uniforms as Record<string, number>;
    uniforms.uPhaseShift = ctx.phaseShift;
    uniforms.uStrengthPx = ctx.strengthPx;
    uniforms.uScale = ctx.scale;
    ctx.wobbleUniforms.update();
    app.renderer.render(ctx.inputSprite, { target: ctx.rtWobble as any, clear: true } as any);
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
