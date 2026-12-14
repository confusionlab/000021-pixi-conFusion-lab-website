import * as PIXI from 'pixi.js';

import { createBlobPass, renderBlobPass, resizeBlobPass, cleanupBlobPass, BlobPassContext, DEFAULT_BLOB_DOWNSCALE } from '../rt/rtBlob';
import { createBlurMapContainer, renderBlurMap, resizeBlurMapContainer, cleanupBlurMapContainer, BlurMapContext, updateCirclePosition } from '../blurMapContainer';
import { createBlurredPass, renderBlurredPass, resizeBlurredPass, cleanupBlurredPass, BlurredPassContext, DEFAULT_BLURRED_DOWNSCALE } from '../rt/rtBlurred';
import { createShadingPass, renderShadingPass, resizeShadingPass, cleanupShadingPass, ShadingPassContext, DEFAULT_SHADING_BLUR_STRENGTH, DEFAULT_SHADING_BLUR_QUALITY } from '../rt/rtShading';
import { createCompositePass, renderCompositePass, resizeCompositePass, cleanupCompositePass, CompositePassContext } from '../rt/rtComposite';
import { createWobblePass, renderWobblePass, resizeWobblePass, cleanupWobblePass, WobblePassContext } from '../rt/rtWobble';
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
}

// Pass Adapters

export function createBlobAdapter(name: string, inputKey: string, outputKey: string, downscale: number = DEFAULT_BLOB_DOWNSCALE, opts?: { blurRadius?: number; blurQuality?: number; matteThreshold?: number; matteFeather?: number; }): PassHandle<BlobPassContext> {
    let ctxRef: BlobPassContext | undefined;
    const handle: PassHandle<BlobPassContext> = {
        name,
        ctx: undefined as any,
        inputs: [inputKey],
        outputs: [outputKey],
        create: (app, resources) => {
            const src = resources.get(inputKey);
            if (!src) throw new Error(`BlobAdapter: missing resource ${inputKey}`);
            const ctx = createBlobPass(app, src, downscale, opts);
            ctxRef = ctx;
            handle.ctx = ctx;
            resources.set(outputKey, ctx.rtBlob);
        },
        render: (app, resources) => {
            if (!ctxRef) return;
            const src = resources.get(inputKey);
            if (!src) return;
            renderBlobPass(app, ctxRef, src);
        },
        resize: (app, resources) => {
            if (!ctxRef) return;
            resizeBlobPass(app, ctxRef);
            // Re-register the new texture in the resource map
            resources.set(outputKey, ctxRef.rtBlob);
        },
        cleanup: () => {
            if (!ctxRef) return;
            cleanupBlobPass(ctxRef);
        }
    };
    return handle;
}

export function createBlurMapAdapter(name: string, outputKey: string, renderScale: number = 1, opts?: { blurRadius?: number; blurQuality?: number; circleRadius?: number; orbitRadius?: number; rotationSpeed?: number; }): PassHandle<BlurMapContext> & { setPointer: (x: number, y: number) => void; } {
    let pointerX = 0;
    let pointerY = 0;
    let ctxRef: BlurMapContext | undefined;
    const handle = {
        name,
        ctx: undefined as any,
        inputs: [],
        outputs: [outputKey],
        create: (app: PIXI.Application, resources: ResourceMap) => {
            const ctx = createBlurMapContainer(app, renderScale, opts);
            ctxRef = ctx;
            (handle as any).ctx = ctx;
            resources.set(outputKey, ctx.rtBlurMap);
        },
        render: (app: PIXI.Application) => {
            if (!ctxRef) return;
            updateCirclePosition(app, ctxRef, pointerX, pointerY);
            renderBlurMap(app, ctxRef);
        },
        resize: (app: PIXI.Application, resources) => {
            if (!ctxRef) return;
            resizeBlurMapContainer(app, ctxRef);
            // Re-register the new texture in the resource map
            resources.set(outputKey, ctxRef.rtBlurMap);
        },
        cleanup: () => {
            if (!ctxRef) return;
            cleanupBlurMapContainer(ctxRef);
        },
        setPointer: (x: number, y: number) => {
            pointerX = x;
            pointerY = y;
        }
    } as PassHandle<BlurMapContext> & { setPointer: (x: number, y: number) => void; };
    return handle;
}

export function createBlurredAdapter(name: string, inputKey: string, blurMapKey: string, outputKey: string, downscale: number = DEFAULT_BLURRED_DOWNSCALE, opts?: { blurStrength?: number; blurQuality?: number; noiseGrain?: number; grainSize?: number; grainFPS?: number; }): PassHandle<BlurredPassContext> {
    let ctxRef: BlurredPassContext | undefined;
    const handle: PassHandle<BlurredPassContext> = {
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
        }
    };
    return handle;
}

export function createWobbleAdapter(name: string, inputKey: string, outputKey: string, opts?: { strengthPx?: number; scale?: number; speed?: number; }): PassHandle<WobblePassContext> & { setParams: (p: { strengthPx?: number; scale?: number; speed?: number; }) => void } {
    let ctxRef: WobblePassContext | undefined;
    const handle = {
        name,
        ctx: undefined as any,
        inputs: [inputKey],
        outputs: [outputKey],
        create: (app: PIXI.Application, resources: ResourceMap) => {
            const src = resources.get(inputKey);
            if (!src) throw new Error(`WobbleAdapter: missing resource ${inputKey}`);
            const ctx = createWobblePass(app, src, opts?.strengthPx, opts?.scale, opts?.speed);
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
        setParams: (p: { strengthPx?: number; scale?: number; speed?: number; }) => {
            if (!ctxRef) return;
            if (typeof p.strengthPx === 'number') ctxRef.strengthPx = p.strengthPx;
            if (typeof p.scale === 'number') ctxRef.scale = p.scale;
            if (typeof p.speed === 'number') ctxRef.speed = p.speed;
        }
    } as PassHandle<WobblePassContext> & { setParams: (p: { strengthPx?: number; scale?: number; speed?: number; }) => void };
    return handle;
}

export function createShadingPostAdapter(name: string, shadingKey: string, opts?: { blurStrength?: number; backgroundColor?: number; blurQuality?: number }): PassHandle<ShadingPassContext> {
    let ctxRef: ShadingPassContext | undefined;
    const handle: PassHandle<ShadingPassContext> = {
        name,
        ctx: undefined as any,
        inputs: [shadingKey],
        outputs: [shadingKey],
        create: (app, resources) => {
            const shading = resources.get(shadingKey);
            if (!shading) throw new Error(`ShadingPostAdapter: missing resource ${shadingKey}`);
            const strength = typeof opts?.blurStrength === 'number' ? opts.blurStrength : DEFAULT_SHADING_BLUR_STRENGTH;
            const quality = typeof opts?.blurQuality === 'number' ? opts.blurQuality : DEFAULT_SHADING_BLUR_QUALITY;
            const bg = typeof opts?.backgroundColor === 'number' ? opts.backgroundColor : undefined;
            const ctx = createShadingPass(app, shading, strength, bg as any, quality);
            ctxRef = ctx;
            handle.ctx = ctx;
        },
        render: (app) => {
            if (!ctxRef) return;
            renderShadingPass(app, ctxRef);
        },
        resize: (app) => {
            if (!ctxRef) return;
            resizeShadingPass(app, ctxRef);
        },
        cleanup: () => {
            if (!ctxRef) return;
            cleanupShadingPass(ctxRef);
        }
    };
    return handle;
}

export function createCompositeAdapter(name: string, shadingKey: string, alphaKey: string, outputKey: string, overlayImageUrl?: string, opts?: { tileSizePx?: number; overlayStrength?: number; baseMidLift?: number; backgroundColor?: number; debugOverlayOnly?: boolean; fps?: number; }): PassHandle<CompositePassContext> {
    let ctxRef: CompositePassContext | undefined;
    const handle: PassHandle<CompositePassContext> = {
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
            resizeCompositePass(app, ctxRef);
            // Re-register the new texture in the resource map
            resources.set(outputKey, ctxRef.rtComposite);
        },
        cleanup: () => {
            if (!ctxRef) return;
            cleanupCompositePass(ctxRef);
        }
    };
    return handle;
}

export function createBlurMapPostAdapter(name: string, blurMapKey: string, opts?: { blurRadius?: number; blurQuality?: number }): PassHandle<BlurMapPassContext> {
    let ctxRef: BlurMapPassContext | undefined;
    const handle: PassHandle<BlurMapPassContext> = {
        name,
        ctx: undefined as any,
        inputs: [blurMapKey],
        outputs: [blurMapKey],
        create: (app, resources) => {
            const blurMap = resources.get(blurMapKey);
            if (!blurMap) throw new Error(`BlurMapPostAdapter: missing resource ${blurMapKey}`);
            console.log(`BlurMapPostAdapter: Creating blur map pass with radius ${opts?.blurRadius}, quality ${opts?.blurQuality}`);
            const ctx = createBlurMapPass(app, blurMap, {
                blurRadius: opts?.blurRadius,
                blurQuality: opts?.blurQuality,
            });
            ctxRef = ctx;
            handle.ctx = ctx;
        },
        render: (app, resources) => {
            if (!ctxRef) return;
            // Update the texture reference from resources
            const blurMap = resources.get(blurMapKey);
            if (blurMap && ctxRef.rtBlurMapCombined !== blurMap) {
                ctxRef.rtBlurMapCombined = blurMap;
                ctxRef.sourceSprite.texture = blurMap;
            }
            renderBlurMapPass(app, ctxRef);
        },
        resize: (app, resources) => {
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
        }
    };
    return handle;
}


