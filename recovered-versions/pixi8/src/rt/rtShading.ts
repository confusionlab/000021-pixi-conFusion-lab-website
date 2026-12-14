import * as PIXI from 'pixi.js';

// Note: Default values are now centralized in sceneConfig.ts

export interface ShadingPassContext {
    // === RENDER TARGETS ===
    rtShading: PIXI.RenderTexture;
    tempRT: PIXI.RenderTexture;
    sourceSprite: PIXI.Sprite;  // uses rtShading with ink-bleed filter
    copySprite: PIXI.Sprite;    // uses tempRT without filters to copy back

    // === FILTERS ===
    inkBleedFilter: PIXI.Filter; // now warp-only
    inkBleedUniforms: PIXI.UniformGroup;
    blurFilter: PIXI.BlurFilter; // Pixi's clean separable blur

    // === BLUR vs DISPLACEMENT ORDER ===
    blurBeforeWarp: boolean;     // if true, apply blur then warp; else warp then blur

    // === BLUR EFFECTS ===
    blurRadius: number;          // blur strength in pixels (renamed from blurStrength)
    blurQuality: number;         // quality multiplier for blur

    // === DISPLACEMENT EFFECTS ===
    displacementRadius: number;  // displacement radius in pixels (renamed from displaceRadius)
    displacementScale: number;          // noise frequency scale for displacement
    displacementFbmOctaves: number;          // integer 1..8 controlling turbulence complexity

    // === BACKGROUND ===
    useCloudBackground: boolean; // when true, ignore sampler and draw gradient cloud

    // === SOLID BACKGROUND ===
    solidBackgroundColor: number;      // flat background color (currently unused but preserved)

    // === CLOUD GRADIENT (when useCloudBackground is true) ===
    cloudColors: number[];       // array of hex colors (0xRRGGBB)
    cloudScale: number;          // frequency scale of cloud noise (larger = coarser)
    cloudContrast: number;       // contrast shaping power (>1 increases contrast)
    cloudWarpStrength: number;   // domain warp strength in UV units (0..0.25 typical)
    cloudOctaves: number;        // simplex fbm octaves (1..8)
    cloudSpeed: number;          // animation speed multiplier for cloud movement
    cloudOffsetX: number;       // cloud offset in pixels (X)
    cloudOffsetY: number;       // cloud offset in pixels (Y)
}

export function createShadingPass(
    app: PIXI.Application,
    shadingTexture: PIXI.RenderTexture,
    blurStrength: number,
    backgroundColor: number,
    blurQuality: number
): ShadingPassContext {
    // Ensure linear sampling and enable mipmaps on source texture for textureLod
    const source = (shadingTexture as any).source ?? (shadingTexture as any)._source ?? shadingTexture.baseTexture;
    if (source?.style) {
        source.style.scaleMode = 'linear'; // Ensure clean sampling for lookup
        source.style.mipmapFilter = source.style.mipmapFilter ?? 'linear';
    }
    if (typeof source?.autoGenerateMipmaps === 'boolean') {
        source.autoGenerateMipmaps = true;
    }

    const frag = `
precision highp float;
varying vec2 vTextureCoord;
uniform sampler2D uSampler;
uniform vec2 uViewportSize;
uniform float uDisplaceRadiusPx; // pixels (separate displacement control)
uniform float uFiberScale;      // noise frequency scale
uniform vec4  inputSize;        // (w, h, 1/w, 1/h)
uniform float uFbmOctaves;      // 1..8 number of fBm octaves

// Cloud gradient uniforms
uniform float uCloudEnabled;    // >0.5 to enable cloud background
uniform int   uCloudColorCount; // number of colors provided
// Limit max colors for WebGL1 uniform limits
const int MAX_COLORS = 16;
uniform vec3 uCloudColors[MAX_COLORS]; // RGB in 0..1
uniform float uCloudScale;       // frequency scale (pixels per feature)
uniform float uCloudContrast;    // contrast pow
uniform float uCloudWarpStrength;// UV warp amount (0..0.5 typical)
uniform float uCloudOctaves;     // 1..8
uniform float uCloudSpeed;       // animation speed multiplier
uniform float uTime;             // current time for animation
// Flat background color (used when cloud disabled)
uniform vec3 uFlatBackgroundColor; // RGB in 0..1
// Cloud offset in pixels (applied before scaling by uCloudScale)
uniform vec2 uCloudOffsetPx;     // pixel-space offset for cloud background

#ifdef GL_EXT_shader_texture_lod
#extension GL_EXT_shader_texture_lod : enable
#define HAS_TEX_LOD 1
#endif

// =============================================================
// Legacy value noise used for displacement (pre-cloud behavior)
// =============================================================
float hash(vec2 p){
    p = fract(p * vec2(123.34, 345.45));
    p += dot(p, p + 34.345);
    return fract(p.x * p.y);
}

float noise(vec2 p){
    vec2 i = floor(p);
    vec2 f = fract(p);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p){
    float v = 0.0;
    float a = 0.5;
    // Up to 8 octaves; controlled by uniform
    for(int i=0;i<8;i++){
        if (float(i) >= uFbmOctaves) break;
        v += a * noise(p);
        p *= 2.0;
        a *= 0.5;
    }
    return v;
}

// Simplex noise (2D) based on IQ's reference implementation
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }
float snoise(vec2 v){
    const vec4 C = vec4(0.211324865405187,  // (3.0-sqrt(3.0))/6.0
                        0.366025403784439,  // 0.5*(sqrt(3.0)-1.0)
                       -0.577350269189626,  // -1.0 + 2.0 * C.x
                        0.024390243902439); // 1.0 / 41.0
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute( i.y + vec3(0.0, i1.y, 1.0 ))
                                + i.x + vec3(0.0, i1.x, 1.0 ));
    vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
    m = m*m; m = m*m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
    vec3 g;
    g.x  = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
}

// 3D Simplex noise for proper temporal animation
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x*34.0)+1.0)*x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise3D(vec3 v) {
    const vec2 C = vec2(1.0/6.0, 1.0/3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

    // First corner
    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);

    // Other corners
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);

    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;

    // Permutations
    i = mod289(i);
    vec4 p = permute(permute(permute(
                i.z + vec4(0.0, i1.z, i2.z, 1.0))
              + i.y + vec4(0.0, i1.y, i2.y, 1.0))
              + i.x + vec4(0.0, i1.x, i2.x, 1.0));

    // Gradients
    float n_ = 0.142857142857;
    vec3  ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);

    vec4 x = x_ *ns.x + ns.yyyy;
    vec4 y = y_ *ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);

    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);

    vec4 s0 = floor(b0)*2.0 + 1.0;
    vec4 s1 = floor(b1)*2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));

    vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;

    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);

    // Normalise gradients
    vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
    p0 *= norm.x;
    p1 *= norm.y;
    p2 *= norm.z;
    p3 *= norm.w;

    // Mix final noise value
    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}

float fbm_simplex(vec2 p, float octaves){
    float v = 0.0;
    float a = 0.5;
    for(int i=0;i<8;i++){
        if (float(i) >= octaves) break;
        v += a * snoise(p);
        p *= 2.0;
        a *= 0.5;
    }
    return v;
}

// 3D version for temporal noise animation
float fbm_simplex3D(vec3 p, float octaves){
    float v = 0.0;
    float a = 0.5;
    for(int i=0;i<8;i++){
        if (float(i) >= octaves) break;
        v += a * snoise3D(p); // Use proper 3D noise
        p *= 2.0; // Scale all dimensions uniformly
        a *= 0.5;
    }
    return v;
}

vec3 sampleColorRamp(float x) {
    int count = uCloudColorCount;
    if (count <= 0) return vec3(0.0);
    if (count == 1) return uCloudColors[0];
    float t = clamp(x, 0.0, 1.0) * float(count - 1);
    int i = int(floor(t));
    int j = i + 1;
    if (j > count - 1) {
        j = count - 1;
    }
    float f = fract(t);
    // Smoothstep for nicer band transitions
    float sf = f * f * (3.0 - 2.0 * f);
    // WebGL1: dynamic indexing on uniform arrays is not allowed.
    // Use conditional selection for constant indices.
    vec3 ci = uCloudColors[0];
    if (i == 0) ci = uCloudColors[0];
    else if (i == 1) ci = uCloudColors[1];
    else if (i == 2) ci = uCloudColors[2];
    else if (i == 3) ci = uCloudColors[3];
    else if (i == 4) ci = uCloudColors[4];
    else if (i == 5) ci = uCloudColors[5];
    else if (i == 6) ci = uCloudColors[6];
    else if (i == 7) ci = uCloudColors[7];
    else if (i == 8) ci = uCloudColors[8];
    else if (i == 9) ci = uCloudColors[9];
    else if (i == 10) ci = uCloudColors[10];
    else if (i == 11) ci = uCloudColors[11];
    else if (i == 12) ci = uCloudColors[12];
    else if (i == 13) ci = uCloudColors[13];
    else if (i == 14) ci = uCloudColors[14];
    else ci = uCloudColors[15];

    vec3 cj = uCloudColors[0];
    if (j == 0) cj = uCloudColors[0];
    else if (j == 1) cj = uCloudColors[1];
    else if (j == 2) cj = uCloudColors[2];
    else if (j == 3) cj = uCloudColors[3];
    else if (j == 4) cj = uCloudColors[4];
    else if (j == 5) cj = uCloudColors[5];
    else if (j == 6) cj = uCloudColors[6];
    else if (j == 7) cj = uCloudColors[7];
    else if (j == 8) cj = uCloudColors[8];
    else if (j == 9) cj = uCloudColors[9];
    else if (j == 10) cj = uCloudColors[10];
    else if (j == 11) cj = uCloudColors[11];
    else if (j == 12) cj = uCloudColors[12];
    else if (j == 13) cj = uCloudColors[13];
    else if (j == 14) cj = uCloudColors[14];
    else cj = uCloudColors[15];

    return mix(ci, cj, sf);
}

vec4 sampleLod(sampler2D tex, vec2 uv, float lod){
#ifdef HAS_TEX_LOD
    return texture2DLodEXT(tex, uv, max(0.0, lod));
#else
    // Fallback: no LOD available, use base level
    return texture2D(tex, uv);
#endif
}

void main(){
    vec2 uv = vTextureCoord;
    // Domain warp the sampling coordinates using fBm so the SHAPE displaces with fibers
    // Build pixel-space position to keep fiberScale in pixels
    vec2 posPx = uv * uViewportSize;
    float freq = 1.0 / max(uFiberScale, 1e-3);
    vec2 p = posPx * freq;

    // 2-channel fBm for vector displacement (ALWAYS legacy value-noise for original look)
    float n1 = fbm(p + vec2(37.2, 17.9));
    float n2 = fbm(p + vec2(-11.5, 8.3));
    vec2 noiseVec = vec2(n1, n2) * 2.0 - 1.0; // ~-1..1

    // Displacement amplitude in pixels derived from radius and parameters
    float dispPx = uDisplaceRadiusPx; // independent displacement radius
    vec2 dispUV = noiseVec * dispPx * inputSize.zw; // convert px -> UV
    vec2 warpedUV = clamp(uv + dispUV, vec2(0.0), vec2(1.0));

    // Compute source color once
    vec4 srcCol = texture2D(uSampler, warpedUV);

    // If cloud background is enabled, flatten onto generated clouds with correct PMA compositing.
    // Otherwise, pass through the warped source color preserving its alpha for downstream blending.
    if (uCloudEnabled > 0.5) {
        // Base coordinates for clouds in pixel space so scale is resolution-independent
        float cloudFreq = 1.0 / max(uCloudScale, 1e-3);
        vec2 cloudP = ((uv * uViewportSize) + vec2(-uCloudOffsetPx.x, -uCloudOffsetPx.y)) * cloudFreq;

        // Time-based animation for pure morphing (no coordinate shifting)
        float timeOffset = uTime * uCloudSpeed;

        // Domain warp with simplex for more fluid look - also animate the warp
        vec2 warp = vec2(
            snoise(cloudP + vec2(12.3, 45.6) + timeOffset * 0.02),
            snoise(cloudP + vec2(-31.7, 9.8) + timeOffset * 0.03)
        );
        warp = (warp * 2.0 - 1.0) * uCloudWarpStrength;
        vec2 cw = cloudP + warp;

        // Pure 3D noise animation - no coordinate shifting, just morphing
        float time3D = timeOffset * 0.3; // Time component for noise evolution
        vec3 timeSpace = vec3(cw, time3D);
        float val = fbm_simplex3D(timeSpace, uCloudOctaves);

        // snoise/fbm ranges approximately [-1,1]; normalize to 0..1
        val = 0.5 * (val + 1.0);
        // Contrast shaping
        val = pow(clamp(val, 0.0, 1.0), max(uCloudContrast, 1e-3));
        vec3 bgCol = sampleColorRamp(val);

        // Premultiplied-alpha correct flatten: out.rgb = src.rgb + (1 - src.a) * bg
        vec3 outRgb = srcCol.rgb + (1.0 - srcCol.a) * bgCol;
        gl_FragColor = vec4(outRgb, 1.0);
    } else {
        // Flatten onto solid background color with PMA-correct compositing
        vec3 bgCol = uFlatBackgroundColor;
        vec3 outRgb = srcCol.rgb + (1.0 - srcCol.a) * bgCol;
        gl_FragColor = vec4(outRgb, 1.0);
    }
}
`;

    // Initialize flat background color uniform from provided backgroundColor
    const __bg__ = (backgroundColor >>> 0);
    const __bgR__ = ((__bg__ >> 16) & 0xFF) / 255;
    const __bgG__ = ((__bg__ >> 8) & 0xFF) / 255;
    const __bgB__ = (__bg__ & 0xFF) / 255;
    
    // Default vertex shader for filters
    const vert = `
        attribute vec2 aPosition;
        varying vec2 vTextureCoord;
        uniform vec4 inputSize;
        uniform vec4 outputFrame;
        void main() {
            vTextureCoord = aPosition;
            vec2 position = aPosition * max(outputFrame.zw, vec2(0.)) + outputFrame.xy;
            gl_Position = vec4((position / inputSize.xy) * 2.0 - 1.0, 0.0, 1.0);
        }
    `;
    
    const inkBleedUniforms = new PIXI.UniformGroup({
        uViewportSize: { type: 'vec2<f32>', value: new Float32Array([app.renderer.width, app.renderer.height]) },
        uDisplaceRadiusPx: { type: 'f32', value: blurStrength },
        uFiberScale: { type: 'f32', value: 6.0 },
        uFbmOctaves: { type: 'f32', value: 5.0 },
        // Cloud defaults
        uCloudEnabled: { type: 'f32', value: 0.0 },
        uCloudColorCount: { type: 'i32', value: 0 },
        uCloudColors: { type: 'vec3<f32>', size: 16, value: new Float32Array(16 * 3) },
        uCloudScale: { type: 'f32', value: 400.0 },
        uCloudContrast: { type: 'f32', value: 1.0 },
        uCloudWarpStrength: { type: 'f32', value: 0.05 },
        uCloudOctaves: { type: 'f32', value: 5.0 },
        uCloudSpeed: { type: 'f32', value: 1.0 },
        uTime: { type: 'f32', value: 0.0 },
        uCloudOffsetPx: { type: 'vec2<f32>', value: new Float32Array([0.0, 0.0]) },
        // Flat background color
        uFlatBackgroundColor: { type: 'vec3<f32>', value: new Float32Array([__bgR__, __bgG__, __bgB__]) },
    });

    const inkBleedFilter = PIXI.Filter.from({
        gl: {
            vertex: vert,
            fragment: frag,
        },
        resources: {
            inkBleedUniforms,
        },
    });

    const blurFilter = new PIXI.BlurFilter();
    blurFilter.strength = blurStrength;
    blurFilter.quality = blurQuality;

    const sourceSprite = new PIXI.Sprite(shadingTexture);
    sourceSprite.eventMode = 'none';
    // Default order: warp then blur (can be toggled at runtime)
    sourceSprite.filters = [inkBleedFilter, blurFilter];

    const tempRT = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });

    const copySprite = new PIXI.Sprite(tempRT);
    copySprite.eventMode = 'none';

    return {
        rtShading: shadingTexture,
        tempRT,
        sourceSprite,
        copySprite,
        inkBleedFilter,
        inkBleedUniforms,
        blurFilter,
        blurBeforeWarp: true, // Will be overridden by context values
        blurRadius: blurStrength,
        blurQuality,
        displacementRadius: blurStrength,
        displacementScale: 6.0, // Will be overridden by context values
        displacementFbmOctaves: 5,    // Will be overridden by context values
        useCloudBackground: false,
        solidBackgroundColor: backgroundColor,
        cloudColors: [],
        cloudScale: 400.0,
        cloudContrast: 1.0,
        cloudWarpStrength: 0.05,
        cloudOctaves: 5,
        cloudSpeed: 1.0,
        cloudOffsetX: 0.0,
        cloudOffsetY: 0.0,
    };
}

export function renderShadingPass(app: PIXI.Application, ctx: ShadingPassContext): void {
    // Ensure sprites use current textures
    if (ctx.sourceSprite.texture !== ctx.rtShading) {
        ctx.sourceSprite.texture = ctx.rtShading;
    }
    if (ctx.copySprite.texture !== ctx.tempRT) {
        ctx.copySprite.texture = ctx.tempRT;
    }

    // Update uniforms
    const uniforms = ctx.inkBleedUniforms.uniforms as Record<string, any>;
    const viewport = uniforms.uViewportSize as Float32Array;
    viewport[0] = app.renderer.width;
    viewport[1] = app.renderer.height;
    uniforms.uDisplaceRadiusPx = ctx.displacementRadius;
    uniforms.uFiberScale = ctx.displacementScale;
    uniforms.uFbmOctaves = Math.max(1, Math.min(8, ctx.displacementFbmOctaves || 5));
    // Cloud uniforms
    const cloudEnabled = !!ctx.useCloudBackground;
    uniforms.uCloudEnabled = cloudEnabled ? 1.0 : 0.0;
    uniforms.uCloudScale = typeof ctx.cloudScale === 'number' ? ctx.cloudScale : 400.0;
    uniforms.uCloudContrast = typeof ctx.cloudContrast === 'number' ? ctx.cloudContrast : 1.0;
    uniforms.uCloudWarpStrength = typeof ctx.cloudWarpStrength === 'number' ? ctx.cloudWarpStrength : 0.05;
    uniforms.uCloudOctaves = Math.max(1, Math.min(8, (ctx.cloudOctaves ?? 5)));
    uniforms.uCloudSpeed = typeof ctx.cloudSpeed === 'number' ? ctx.cloudSpeed : 1.0;
    // Cloud offset in pixels
    const cloudOffset = uniforms.uCloudOffsetPx as Float32Array;
    cloudOffset[0] = ctx.cloudOffsetX;
    cloudOffset[1] = ctx.cloudOffsetY;
    uniforms.uTime = performance.now() * 0.001; // Convert to seconds
    // Update color ramp if provided
    const maxColors = 16;
    const colorArray = new Float32Array(maxColors * 3);
    let count = 0;
    if (Array.isArray(ctx.cloudColors)) {
        const limit = Math.min(ctx.cloudColors.length, maxColors);
        for (let i = 0; i < limit; i++) {
            const hex = ctx.cloudColors[i] >>> 0;
            const r = ((hex >> 16) & 0xFF) / 255;
            const g = ((hex >> 8) & 0xFF) / 255;
            const b = (hex & 0xFF) / 255;
            colorArray[i * 3 + 0] = r;
            colorArray[i * 3 + 1] = g;
            colorArray[i * 3 + 2] = b;
        }
        count = limit;
    }
    uniforms.uCloudColorCount = count;
    const cloudColorValues = uniforms.uCloudColors as Float32Array;
    cloudColorValues.fill(0);
    if (count > 0) {
        cloudColorValues.set(colorArray.subarray(0, count * 3));
    }
    // Keep flat background color uniform in sync with context solidBackgroundColor
    const __bgc__ = (ctx.solidBackgroundColor >>> 0);
    const __r__ = ((__bgc__ >> 16) & 0xFF) / 255;
    const __g__ = ((__bgc__ >> 8) & 0xFF) / 255;
    const __b__ = (__bgc__ & 0xFF) / 255;
    const flatBg = uniforms.uFlatBackgroundColor as Float32Array;
    flatBg[0] = __r__;
    flatBg[1] = __g__;
    flatBg[2] = __b__;
    ctx.inkBleedUniforms.update();
    // Update Pixi blur filter params for clean blur
    ctx.blurFilter.strength = ctx.blurRadius;
    ctx.blurFilter.quality = ctx.blurQuality;

    // Ensure filter order matches desired pipeline
    const desiredOrderFirst = ctx.blurBeforeWarp ? ctx.blurFilter : ctx.inkBleedFilter;
    const desiredOrderSecond = ctx.blurBeforeWarp ? ctx.inkBleedFilter : ctx.blurFilter;
    const currentFilters = ctx.sourceSprite.filters || [];
    if (currentFilters.length !== 2 || currentFilters[0] !== desiredOrderFirst || currentFilters[1] !== desiredOrderSecond) {
        ctx.sourceSprite.filters = [desiredOrderFirst, desiredOrderSecond] as any;
    }

    // Pass 1: ink-bleed into tempRT
    app.renderer.render(ctx.sourceSprite, { target: ctx.tempRT as any, clear: true } as any);

    // Pass 2: copy tempRT back into rtShading (no filters)
    const previousFilters = ctx.copySprite.filters;
    ctx.copySprite.filters = null;
    app.renderer.render(ctx.copySprite, { target: ctx.rtShading as any, clear: true } as any);
    ctx.copySprite.filters = previousFilters as any || null;
}

export function resizeShadingPass(app: PIXI.Application, ctx: ShadingPassContext): void {
    // Recreate temp RT for new size
    ctx.copySprite.texture = PIXI.Texture.EMPTY;
    ctx.tempRT.destroy(true);
    ctx.tempRT = PIXI.RenderTexture.create({
        width: app.renderer.width,
        height: app.renderer.height,
    });
    ctx.copySprite.texture = ctx.tempRT;
    // Update viewport uniform
    const resizeViewport = ctx.inkBleedUniforms.uniforms.uViewportSize as Float32Array;
    resizeViewport[0] = app.renderer.width;
    resizeViewport[1] = app.renderer.height;
    ctx.inkBleedUniforms.update();
}

export function cleanupShadingPass(ctx: ShadingPassContext): void {
    ctx.tempRT.destroy(true);
}
