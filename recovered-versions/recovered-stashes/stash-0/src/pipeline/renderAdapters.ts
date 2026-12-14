import * as PIXI from 'pixi.js';

import { createBlobPass, renderBlobPass, resizeBlobPass, cleanupBlobPass, BlobPassContext, DEFAULT_BLOB_DOWNSCALE } from '../rt/rtBlob';
import { createBlurredPass, renderBlurredPass, resizeBlurredPass, cleanupBlurredPass, BlurredPassContext, DEFAULT_BLURRED_DOWNSCALE } from '../rt/rtBlurred';
import { createShadingPass, renderShadingPass, resizeShadingPass, cleanupShadingPass, ShadingPassContext } from '../rt/rtShading';
import { createCompositePass, renderCompositePass, resizeCompositePass, cleanupCompositePass, CompositePassContext } from '../rt/rtComposite';
import { createWobblePass, renderWobblePass, resizeWobblePass, cleanupWobblePass, WobblePassContext } from '../rt/rtWobble';
import { createAntialiasingPass, renderAntialiasingPass, resizeAntialiasingPass, cleanupAntialiasingPass, AntialiasingPassContext } from '../rt/rtAntialiasing';
import { createBlurMapPass, renderBlurMapPass, resizeBlurMapPass, cleanupBlurMapPass, BlurMapPassContext } from '../rt/rtBlurMap';

export type ResourceMap = Map<string, PIXI.RenderTexture>;

export interface PassHandle<TCtx> {
    name: string;
    ctx: TCtx;
    inputs: string[];
    outputs: string[];
    create: (app: PIXI.Application, resources: ResourceMap) => void;
    render: (app: PIXI.Application, resources: ResourceMap) => void;
    resize: (app: PIXI.Application, resources: ResourceMap) => void;
    cleanup: () => void;
}

export class RenderPipeline {
    private app: PIXI.Application;
    private resources: ResourceMap = new Map();
    private passes: Array<PassHandle<any>> = [];

    constructor(app: PIXI.Application, initialResources?: ResourceMap) {
        this.app = app;
        if (initialResources) {
            initialResources.forEach((tex, key) => this.resources.set(key, tex));
        }
    }

    public registerResource(key: string, texture: PIXI.RenderTexture): void {
        this.resources.set(key, texture);
    }

    public getResource(key: string): PIXI.RenderTexture | undefined {
        return this.resources.get(key);
    }

    public addPass<TCtx>(pass: PassHandle<TCtx>): void {
        this.passes.push(pass);
    }

    public createAll(): void {
        for (const p of this.passes) {
            p.create(this.app, this.resources);
        }
    }

    public renderAll(): void {
        for (const p of this.passes) {
            p.render(this.app, this.resources);
        }
    }

    public resizeAll(): void {
        for (const p of this.passes) {
            p.resize(this.app, this.resources);
        }
    }

    public cleanupAll(): void {
        for (const p of this.passes) {
            p.cleanup();
        }
    }


    public getDebugTextures(): { name: string; texture: PIXI.RenderTexture }[] {
        const items: { name: string; texture: PIXI.RenderTexture }[] = [];
        this.resources.forEach((tex, name) => items.push({ name, texture: tex }));
        return items;
    }

    public getPassContext<TCtx>(name: string): TCtx | undefined {
        const p = this.passes.find(x => x.name === name);
        return p ? (p.ctx as TCtx) : undefined;
    }

    public getPassHandle<TCtx>(name: string): PassHandle<TCtx> | undefined {
        const p = this.passes.find(x => x.name === name);
        return p as PassHandle<TCtx> | undefined;
    }
}

// Pass Adapters

export function createBlobAdapter(name: string, inputKey: string, outputKey: string, downscale: number = DEFAULT_BLOB_DOWNSCALE, opts?: { blurRadius?: number; blurQuality?: number; matteThreshold?: number; matteFeather?: number; }): PassHandle<BlobPassContext> & { setParams: (p: { blurRadius?: number; blurQuality?: number; matteThreshold?: number; matteFeather?: number; }) => void; getParams: () => { blurRadius?: number; blurQuality?: number; matteThreshold?: number; matteFeather?: number; } } {
    let ctxRef: BlobPassContext | undefined;
    const handle: PassHandle<BlobPassContext> & { setParams: (p: { blurRadius?: number; blurQuality?: number; matteThreshold?: number; matteFeather?: number; }) => void; getParams: () => { blurRadius?: number; blurQuality?: number; matteThreshold?: number; matteFeather?: number; } } = {
        name,
        ctx: undefined as any,
        inputs: [inputKey],
        outputs: [outputKey],
        create: (app: PIXI.Application, resources: ResourceMap) => {
            const src = resources.get(inputKey);
            if (!src) throw new Error(`BlobAdapter: missing resource ${inputKey}`);
            const ctx = createBlobPass(app, src, downscale, opts);
            ctxRef = ctx;
            (handle as any).ctx = ctx;
            resources.set(outputKey, ctx.rtBlob);
        },
        render: (app: PIXI.Application, resources: ResourceMap) => {
            if (!ctxRef) return;
            const src = resources.get(inputKey);
            if (!src) return;
            renderBlobPass(app, ctxRef, src);
        },
        resize: (app: PIXI.Application, resources: ResourceMap) => {
            if (!ctxRef) return;
            resizeBlobPass(app, ctxRef);
            // Re-register the new texture in the resource map
            resources.set(outputKey, ctxRef.rtBlob);
        },
        cleanup: () => {
            if (!ctxRef) return;
            cleanupBlobPass(ctxRef);
        },
        setParams: (p: { blurRadius?: number; blurQuality?: number; matteThreshold?: number; matteFeather?: number; }) => {
            if (!ctxRef) return;
            if (typeof p.blurRadius === 'number') ctxRef.blurRadius = p.blurRadius;
            if (typeof p.blurQuality === 'number') ctxRef.blurQuality = p.blurQuality;
            if (typeof p.matteThreshold === 'number') ctxRef.matteThreshold = p.matteThreshold;
            if (typeof p.matteFeather === 'number') ctxRef.matteFeather = p.matteFeather;
        },
        getParams: () => {
            if (!ctxRef) return {};
            return {
                blurRadius: ctxRef.blurRadius,
                blurQuality: ctxRef.blurQuality,
                matteThreshold: ctxRef.matteThreshold,
                matteFeather: ctxRef.matteFeather
            };
        }
    };
    return handle;
}


export function createBlurredAdapter(name: string, inputKey: string, blurMapKey: string, outputKey: string, downscale: number = DEFAULT_BLURRED_DOWNSCALE, opts?: { blurStrength?: number; blurQuality?: number; noiseGrain?: number; grainSize?: number; grainFPS?: number; }): PassHandle<BlurredPassContext> & { setParams: (p: { blurStrength?: number; blurQuality?: number; noiseGrain?: number; grainSize?: number; grainFPS?: number; }) => void; getParams: () => { blurStrength?: number; blurQuality?: number; noiseGrain?: number; grainSize?: number; grainFPS?: number; } } {
    let ctxRef: BlurredPassContext | undefined;
    const handle: PassHandle<BlurredPassContext> & { setParams: (p: { blurStrength?: number; blurQuality?: number; noiseGrain?: number; grainSize?: number; grainFPS?: number; }) => void; getParams: () => { blurStrength?: number; blurQuality?: number; noiseGrain?: number; grainSize?: number; grainFPS?: number; } } = {
        name,
        ctx: undefined as any,
        inputs: [inputKey, blurMapKey],
        outputs: [outputKey],
        create: (app, resources) => {
            const src = resources.get(inputKey);
            if (!src) throw new Error(`BlurredAdapter: missing resource ${inputKey}`);
            const ctx = createBlurredPass(app, src, downscale, opts);
            ctxRef = ctx;
            handle.ctx = ctx;
            resources.set(outputKey, ctx.rtBlurred);
        },
        render: (app, resources) => {
            if (!ctxRef) return;
            const src = resources.get(inputKey);
            const blurMap = resources.get(blurMapKey);
            if (!src || !blurMap) return;
            renderBlurredPass(app, ctxRef, src, blurMap);
        },
        resize: (app, resources) => {
            if (!ctxRef) return;
            resizeBlurredPass(app, ctxRef);
            // Re-register the new texture in the resource map
            resources.set(outputKey, ctxRef.rtBlurred);
        },
        cleanup: () => {
            if (!ctxRef) return;
            cleanupBlurredPass(ctxRef);
        },
        setParams: (p: { blurStrength?: number; blurQuality?: number; noiseGrain?: number; grainSize?: number; grainFPS?: number; }) => {
            if (!ctxRef) return;
            if (typeof p.blurStrength === 'number') ctxRef.blurStrength = p.blurStrength;
            if (typeof p.blurQuality === 'number') ctxRef.blurQuality = p.blurQuality;
            if (typeof p.noiseGrain === 'number') ctxRef.noiseGrain = p.noiseGrain;
            if (typeof p.grainSize === 'number') ctxRef.grainSize = p.grainSize;
            if (typeof p.grainFPS === 'number') ctxRef.grainFPS = p.grainFPS;
        },
        getParams: () => {
            if (!ctxRef) return {};
            return {
                blurStrength: ctxRef.blurStrength,
                blurQuality: ctxRef.blurQuality,
                noiseGrain: ctxRef.noiseGrain,
                grainSize: ctxRef.grainSize,
                grainFPS: ctxRef.grainFPS
            };
        }
    };
    return handle;
}

export function createWobbleAdapter(name: string, inputKey: string, outputKey: string, opts?: { strengthPx?: number; scale?: number; fps?: number; }): PassHandle<WobblePassContext> & { setParams: (p: { strengthPx?: number; scale?: number; fps?: number; }) => void; getParams: () => { strengthPx?: number; scale?: number; fps?: number; } } {
    let ctxRef: WobblePassContext | undefined;
    const handle = {
        name,
        ctx: undefined as any,
        inputs: [inputKey],
        outputs: [outputKey],
        create: (app: PIXI.Application, resources: ResourceMap) => {
            const src = resources.get(inputKey);
            if (!src) throw new Error(`WobbleAdapter: missing resource ${inputKey}`);
            const ctx = createWobblePass(app, src, opts?.strengthPx ?? 3, opts?.scale ?? 0.035, opts?.fps ?? 3);
            ctxRef = ctx;
            (handle as any).ctx = ctx;
            resources.set(outputKey, ctx.rtWobble);
        },
        render: (app: PIXI.Application, resources: ResourceMap) => {
            if (!ctxRef) return;
            const src = resources.get(inputKey);
            if (!src) return;
            renderWobblePass(app, ctxRef, src);
        },
        resize: (app: PIXI.Application, resources) => {
            if (!ctxRef) return;
            resizeWobblePass(app, ctxRef);
            // Re-register the new texture in the resource map
            resources.set(outputKey, ctxRef.rtWobble);
        },
        cleanup: () => {
            if (!ctxRef) return;
            cleanupWobblePass(ctxRef);
        },
        setParams: (p: { strengthPx?: number; scale?: number; fps?: number; }) => {
            if (!ctxRef) return;
            if (typeof p.strengthPx === 'number') ctxRef.strengthPx = p.strengthPx;
            if (typeof p.scale === 'number') ctxRef.scale = p.scale;
            if (typeof p.fps === 'number') ctxRef.fps = p.fps;
        },
        getParams: () => {
            if (!ctxRef) return {};
            return {
                strengthPx: ctxRef.strengthPx,
                scale: ctxRef.scale,
                fps: ctxRef.fps
            };
        }
    } as PassHandle<WobblePassContext> & { setParams: (p: { strengthPx?: number; scale?: number; fps?: number; }) => void; getParams: () => { strengthPx?: number; scale?: number; fps?: number; } };
    return handle;
}

export function createAntialiasingAdapter(name: string, inputKey: string, outputKey: string, opts?: { strength?: number; quality?: number; sharpenStrength?: number; }): PassHandle<AntialiasingPassContext> & { setParams: (p: { strength?: number; quality?: number; sharpenStrength?: number; }) => void; getParams: () => { strength?: number; quality?: number; sharpenStrength?: number; } } {
    let ctxRef: AntialiasingPassContext | undefined;
    const handle = {
        name,
        ctx: undefined as any,
        inputs: [inputKey],
        outputs: [outputKey],
        create: (app: PIXI.Application, resources: ResourceMap) => {
            const src = resources.get(inputKey);
            if (!src) throw new Error(`AntialiasingAdapter: missing resource ${inputKey}`);
            const ctx = createAntialiasingPass(app, src, opts?.strength ?? 2.0, opts?.quality ?? 1.5, opts?.sharpenStrength ?? 0.3);
            ctxRef = ctx;
            (handle as any).ctx = ctx;
            resources.set(outputKey, ctx.rtAntialiasing);
        },
        render: (app: PIXI.Application, resources: ResourceMap) => {
            if (!ctxRef) return;
            const src = resources.get(inputKey);
            if (!src) return;
            renderAntialiasingPass(app, ctxRef, src);
        },
        resize: (app: PIXI.Application, resources) => {
            if (!ctxRef) return;
            resizeAntialiasingPass(app, ctxRef);
            // Re-register the new texture in the resource map
            resources.set(outputKey, ctxRef.rtAntialiasing);
        },
        cleanup: () => {
            if (!ctxRef) return;
            cleanupAntialiasingPass(ctxRef);
        },
        setParams: (p: { strength?: number; quality?: number; sharpenStrength?: number; }) => {
            if (!ctxRef) return;
            if (typeof p.strength === 'number') ctxRef.strength = p.strength;
            if (typeof p.quality === 'number') ctxRef.quality = p.quality;
            if (typeof p.sharpenStrength === 'number') ctxRef.sharpenStrength = p.sharpenStrength;
        },
        getParams: () => {
            if (!ctxRef) return {};
            return {
                strength: ctxRef.strength,
                quality: ctxRef.quality,
                sharpenStrength: ctxRef.sharpenStrength
            };
        }
    } as PassHandle<AntialiasingPassContext> & { setParams: (p: { strength?: number; quality?: number; sharpenStrength?: number; }) => void; getParams: () => { strength?: number; quality?: number; sharpenStrength?: number; } };
    return handle;
}

export function createShadingPostAdapter(name: string, shadingKey: string, opts?: { blurRadius?: number; backgroundColor?: number; blurQuality?: number; displacementScale?: number; displacementRadius?: number; displacementFbmOctaves?: number; blurBeforeWarp?: boolean; useCloudBackground?: boolean; cloudColors?: number[]; cloudScale?: number; cloudContrast?: number; cloudWarpStrength?: number; cloudOctaves?: number; cloudSpeed?: number; cloudOffsetX?: number; cloudOffsetY?: number; }): PassHandle<ShadingPassContext> & { setParams: (p: { blurRadius?: number; backgroundColor?: number; blurQuality?: number; displacementScale?: number; displacementRadius?: number; displacementFbmOctaves?: number; blurBeforeWarp?: boolean; useCloudBackground?: boolean; cloudColors?: number[]; cloudScale?: number; cloudContrast?: number; cloudWarpStrength?: number; cloudOctaves?: number; cloudSpeed?: number; cloudOffsetX?: number; cloudOffsetY?: number; }) => void; getParams: () => { blurRadius?: number; backgroundColor?: number; blurQuality?: number; displacementScale?: number; displacementRadius?: number; displacementFbmOctaves?: number; blurBeforeWarp?: boolean; useCloudBackground?: boolean; cloudColors?: number[]; cloudScale?: number; cloudContrast?: number; cloudWarpStrength?: number; cloudOctaves?: number; cloudSpeed?: number; cloudOffsetX?: number; cloudOffsetY?: number; } } {
    let ctxRef: ShadingPassContext | undefined;
    const handle: PassHandle<ShadingPassContext> & { setParams: (p: { blurRadius?: number; backgroundColor?: number; blurQuality?: number; displacementScale?: number; displacementRadius?: number; displacementFbmOctaves?: number; blurBeforeWarp?: boolean; useCloudBackground?: boolean; cloudColors?: number[]; cloudScale?: number; cloudContrast?: number; cloudWarpStrength?: number; cloudOctaves?: number; cloudSpeed?: number; }) => void; getParams: () => { blurRadius?: number; backgroundColor?: number; blurQuality?: number; displacementScale?: number; displacementRadius?: number; displacementFbmOctaves?: number; blurBeforeWarp?: boolean; useCloudBackground?: boolean; cloudColors?: number[]; cloudScale?: number; cloudContrast?: number; cloudWarpStrength?: number; cloudOctaves?: number; cloudSpeed?: number; } } = {
        name,
        ctx: undefined as any,
        inputs: [shadingKey],
        outputs: [shadingKey],
        create: (app: PIXI.Application, resources: ResourceMap) => {
            const shading = resources.get(shadingKey);
            if (!shading) throw new Error(`ShadingPostAdapter: missing resource ${shadingKey}`);
            const strength = typeof opts?.blurRadius === 'number' ? opts.blurRadius : 60;
            const quality = typeof opts?.blurQuality === 'number' ? opts.blurQuality : 8;
            const bg = typeof opts?.backgroundColor === 'number' ? opts.backgroundColor : undefined;
            const ctx = createShadingPass(app, shading, strength, bg as any, quality);
            ctxRef = ctx;
            (handle as any).ctx = ctx;
            // Apply optional params if provided
            if (typeof opts?.displacementScale === 'number') ctxRef.displacementScale = opts.displacementScale;
            if (typeof opts?.displacementRadius === 'number') ctxRef.displacementRadius = opts.displacementRadius;
            if (typeof opts?.displacementFbmOctaves === 'number') ctxRef.displacementFbmOctaves = opts.displacementFbmOctaves;
            if (typeof opts?.blurBeforeWarp === 'boolean') ctxRef.blurBeforeWarp = opts.blurBeforeWarp;
            if (typeof opts?.useCloudBackground === 'boolean') ctxRef.useCloudBackground = opts.useCloudBackground;
            if (Array.isArray(opts?.cloudColors)) ctxRef.cloudColors = opts?.cloudColors;
            if (typeof opts?.cloudScale === 'number') ctxRef.cloudScale = opts.cloudScale;
            if (typeof opts?.cloudContrast === 'number') ctxRef.cloudContrast = opts.cloudContrast;
            if (typeof opts?.cloudWarpStrength === 'number') ctxRef.cloudWarpStrength = opts.cloudWarpStrength;
            if (typeof opts?.cloudOctaves === 'number') ctxRef.cloudOctaves = opts.cloudOctaves;
            if (typeof opts?.cloudSpeed === 'number') ctxRef.cloudSpeed = opts.cloudSpeed;
            if (typeof opts?.cloudOffsetX === 'number') ctxRef.cloudOffsetX = opts.cloudOffsetX;
            if (typeof opts?.cloudOffsetY === 'number') ctxRef.cloudOffsetY = opts.cloudOffsetY;
        },
        render: (app: PIXI.Application) => {
            if (!ctxRef) return;
            renderShadingPass(app, ctxRef);
        },
        resize: (app: PIXI.Application) => {
            if (!ctxRef) return;
            resizeShadingPass(app, ctxRef);
        },
        cleanup: () => {
            if (!ctxRef) return;
            cleanupShadingPass(ctxRef);
        },
        setParams: (p: { blurRadius?: number; backgroundColor?: number; blurQuality?: number; displacementScale?: number; displacementRadius?: number; displacementFbmOctaves?: number; blurBeforeWarp?: boolean; useCloudBackground?: boolean; cloudColors?: number[]; cloudScale?: number; cloudContrast?: number; cloudWarpStrength?: number; cloudOctaves?: number; cloudSpeed?: number; cloudOffsetX?: number; cloudOffsetY?: number; }) => {
            if (!ctxRef) return;
            if (typeof p.blurRadius === 'number') ctxRef.blurRadius = p.blurRadius;
            if (typeof p.backgroundColor === 'number') ctxRef.solidBackgroundColor = p.backgroundColor;
            if (typeof p.blurQuality === 'number') ctxRef.blurQuality = p.blurQuality;
            if (typeof p.displacementScale === 'number') ctxRef.displacementScale = p.displacementScale;
            if (typeof p.displacementRadius === 'number') ctxRef.displacementRadius = p.displacementRadius;
            if (typeof p.displacementFbmOctaves === 'number') ctxRef.displacementFbmOctaves = p.displacementFbmOctaves;
            if (typeof p.blurBeforeWarp === 'boolean') ctxRef.blurBeforeWarp = p.blurBeforeWarp;
            if (typeof p.useCloudBackground === 'boolean') ctxRef.useCloudBackground = p.useCloudBackground;
            if (Array.isArray(p.cloudColors)) ctxRef.cloudColors = p.cloudColors;
            if (typeof p.cloudScale === 'number') ctxRef.cloudScale = p.cloudScale;
            if (typeof p.cloudContrast === 'number') ctxRef.cloudContrast = p.cloudContrast;
            if (typeof p.cloudWarpStrength === 'number') ctxRef.cloudWarpStrength = p.cloudWarpStrength;
            if (typeof p.cloudOctaves === 'number') ctxRef.cloudOctaves = p.cloudOctaves;
            if (typeof p.cloudSpeed === 'number') ctxRef.cloudSpeed = p.cloudSpeed;
            if (typeof p.cloudOffsetX === 'number') ctxRef.cloudOffsetX = p.cloudOffsetX;
            if (typeof p.cloudOffsetY === 'number') ctxRef.cloudOffsetY = p.cloudOffsetY;
        },
        getParams: () => {
            if (!ctxRef) return {};
            return {
                blurRadius: ctxRef.blurRadius,
                backgroundColor: ctxRef.solidBackgroundColor,
                blurQuality: ctxRef.blurQuality,
                displacementScale: ctxRef.displacementScale,
                displacementRadius: ctxRef.displacementRadius,
                displacementFbmOctaves: ctxRef.displacementFbmOctaves,
                blurBeforeWarp: ctxRef.blurBeforeWarp,
                useCloudBackground: ctxRef.useCloudBackground,
                cloudColors: ctxRef.cloudColors,
                cloudScale: ctxRef.cloudScale,
                cloudContrast: ctxRef.cloudContrast,
                cloudWarpStrength: ctxRef.cloudWarpStrength,
                cloudOctaves: ctxRef.cloudOctaves,
                cloudSpeed: ctxRef.cloudSpeed,
                cloudOffsetX: ctxRef.cloudOffsetX,
                cloudOffsetY: ctxRef.cloudOffsetY
            };
        }
    };
    return handle;
}

export function createCompositeAdapter(name: string, shadingKey: string, alphaKey: string, outputKey: string, overlayImageUrl?: string, opts?: { tileSizePx?: number; overlayStrength?: number; baseMidLift?: number; backgroundColor?: number; debugOverlayOnly?: boolean; FPS?: number; }): PassHandle<CompositePassContext> & { setParams: (p: { tileSizePx?: number; overlayStrength?: number; baseMidLift?: number; backgroundColor?: number; debugOverlayOnly?: boolean; FPS?: number; }) => void; getParams: () => { tileSizePx?: number; overlayStrength?: number; baseMidLift?: number; backgroundColor?: number; debugOverlayOnly?: boolean; FPS?: number; } } {
    let ctxRef: CompositePassContext | undefined;
    const handle: PassHandle<CompositePassContext> & { setParams: (p: { tileSizePx?: number; overlayStrength?: number; baseMidLift?: number; backgroundColor?: number; debugOverlayOnly?: boolean; FPS?: number; }) => void; getParams: () => { tileSizePx?: number; overlayStrength?: number; baseMidLift?: number; backgroundColor?: number; debugOverlayOnly?: boolean; FPS?: number; } } = {
        name,
        ctx: undefined as any,
        inputs: [shadingKey, alphaKey],
        outputs: [outputKey],
        create: (app, resources) => {
            const shade = resources.get(shadingKey);
            const alpha = resources.get(alphaKey);
            if (!shade || !alpha) throw new Error(`CompositeAdapter: missing resource(s)`);
            const ctx = createCompositePass(app, shade, alpha, overlayImageUrl, opts);
            ctxRef = ctx;
            handle.ctx = ctx;
            resources.set(outputKey, ctx.rtComposite);
        },
        render: (app, resources) => {
            if (!ctxRef) return;
            const shade = resources.get(shadingKey);
            const alpha = resources.get(alphaKey);
            if (!shade || !alpha) return;
            renderCompositePass(app, ctxRef, shade, alpha);
        },
        resize: (app, resources) => {
            if (!ctxRef) return;
            // Resize composite to match current capped pipeline size (use shading texture dims if available)
            const shade = resources.get(shadingKey);
            const targetW = shade ? shade.width : undefined;
            const targetH = shade ? shade.height : undefined;
            resizeCompositePass(app, ctxRef, targetW, targetH);
            // Re-register the new texture in the resource map
            resources.set(outputKey, ctxRef.rtComposite);
        },
        cleanup: () => {
            if (!ctxRef) return;
            cleanupCompositePass(ctxRef);
        },
        setParams: (p: { tileSizePx?: number; overlayStrength?: number; baseMidLift?: number; backgroundColor?: number; debugOverlayOnly?: boolean; FPS?: number; }) => {
            if (!ctxRef) return;
            if (typeof p.tileSizePx === 'number') ctxRef.tileSizePx = p.tileSizePx;
            if (typeof p.overlayStrength === 'number') ctxRef.overlayStrength = p.overlayStrength;
            if (typeof p.baseMidLift === 'number') ctxRef.baseMidLift = p.baseMidLift;
            if (typeof p.backgroundColor === 'number') ctxRef.backgroundColor = p.backgroundColor;
            if (typeof p.debugOverlayOnly === 'boolean') ctxRef.debugOverlayOnly = p.debugOverlayOnly;
            if (typeof p.FPS === 'number' && p.FPS > 0) {
                ctxRef.FPS = p.FPS;
                ctxRef.framesPerVariant = Math.max(1, Math.round(60.0 / ctxRef.FPS));
            }
        },
        getParams: () => {
            if (!ctxRef) return {};
            return {
                tileSizePx: ctxRef.tileSizePx,
                overlayStrength: ctxRef.overlayStrength,
                baseMidLift: ctxRef.baseMidLift,
                backgroundColor: ctxRef.backgroundColor,
                debugOverlayOnly: ctxRef.debugOverlayOnly,
                FPS: ctxRef.FPS
            };
        }
    };
    return handle;
}

export function createBlurMapPostAdapter(name: string, blurMapKey: string, opts?: { blurRadius?: number; blurQuality?: number }): PassHandle<BlurMapPassContext> & { setParams: (p: { blurRadius?: number; blurQuality?: number; }) => void; getParams: () => { blurRadius?: number; blurQuality?: number; } } {
    let ctxRef: BlurMapPassContext | undefined;
    const handle: PassHandle<BlurMapPassContext> & { setParams: (p: { blurRadius?: number; blurQuality?: number; }) => void; getParams: () => { blurRadius?: number; blurQuality?: number; } } = {
        name,
        ctx: undefined as any,
        inputs: [blurMapKey],
        outputs: [blurMapKey],
        create: (app: PIXI.Application, resources: ResourceMap) => {
            const blurMap = resources.get(blurMapKey);
            if (!blurMap) throw new Error(`BlurMapPostAdapter: missing resource ${blurMapKey}`);
            console.log(`BlurMapPostAdapter: Creating blur map pass with radius ${opts?.blurRadius}, quality ${opts?.blurQuality}`);
            const ctx = createBlurMapPass(app, blurMap, {
                blurRadius: opts?.blurRadius,
                blurQuality: opts?.blurQuality,
            });
            ctxRef = ctx;
            (handle as any).ctx = ctx;
        },
        render: (app: PIXI.Application, resources: ResourceMap) => {
            if (!ctxRef) return;
            // Update the texture reference from resources
            const blurMap = resources.get(blurMapKey);
            if (blurMap && ctxRef.rtBlurMapCombined !== blurMap) {
                ctxRef.rtBlurMapCombined = blurMap;
                ctxRef.sourceSprite.texture = blurMap;
            }
            renderBlurMapPass(app, ctxRef);
        },
        resize: (app: PIXI.Application, resources: ResourceMap) => {
            if (!ctxRef) return;
            // Update the texture reference from resources
            const blurMap = resources.get(blurMapKey);
            if (blurMap && ctxRef.rtBlurMapCombined !== blurMap) {
                ctxRef.rtBlurMapCombined = blurMap;
                ctxRef.sourceSprite.texture = blurMap;
            }
            resizeBlurMapPass(app, ctxRef);
        },
        cleanup: () => {
            if (!ctxRef) return;
            cleanupBlurMapPass(ctxRef);
        },
        setParams: (p: { blurRadius?: number; blurQuality?: number; }) => {
            if (!ctxRef) return;
            if (typeof p.blurRadius === 'number') ctxRef.blurRadius = p.blurRadius;
            if (typeof p.blurQuality === 'number') ctxRef.blurQuality = p.blurQuality;
        },
        getParams: () => {
            if (!ctxRef) return {};
            return {
                blurRadius: ctxRef.blurRadius,
                blurQuality: ctxRef.blurQuality
            };
        }
    };
    return handle;
}


