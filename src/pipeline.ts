import * as PIXI from 'pixi.js';

import { createBlobPass, renderBlobPass, resizeBlobPass, cleanupBlobPass, BlobPassContext } from './rtBlob';
import { createBlurMapContainer, renderBlurMap, resizeBlurMapContainer, cleanupBlurMapContainer, BlurMapContext, updateCirclePosition } from './blurMapContainer';
import { createBlurredPass, renderBlurredPass, resizeBlurredPass, cleanupBlurredPass, BlurredPassContext } from './rtBlurred';
import { createShadingPass, renderShadingPass, resizeShadingPass, cleanupShadingPass, ShadingPassContext, DEFAULT_SHADING_BLUR_STRENGTH } from './rtShading';
import { createCompositePass, renderCompositePass, resizeCompositePass, cleanupCompositePass, CompositePassContext } from './rtComposite';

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

    public getResource(name: string): PIXI.RenderTexture | undefined {
        return this.resources.get(name);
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

export function createBlobAdapter(name: string, inputKey: string, outputKey: string): PassHandle<BlobPassContext> {
    let ctxRef: BlobPassContext | undefined;
    const handle: PassHandle<BlobPassContext> = {
        name,
        ctx: undefined as any,
        inputs: [inputKey],
        outputs: [outputKey],
        create: (app, resources) => {
            const src = resources.get(inputKey);
            if (!src) throw new Error(`BlobAdapter: missing resource ${inputKey}`);
            const ctx = createBlobPass(app, src);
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
        resize: (app) => {
            if (!ctxRef) return;
            resizeBlobPass(app, ctxRef);
        },
        cleanup: () => {
            if (!ctxRef) return;
            cleanupBlobPass(ctxRef);
        }
    };
    return handle;
}

export function createBlurMapAdapter(name: string, outputKey: string): PassHandle<BlurMapContext> & { setPointer: (x: number, y: number) => void; } {
    let pointerX = 0;
    let pointerY = 0;
    let ctxRef: BlurMapContext | undefined;
    const handle = {
        name,
        ctx: undefined as any,
        inputs: [],
        outputs: [outputKey],
        create: (app: PIXI.Application, resources: ResourceMap) => {
            const ctx = createBlurMapContainer(app);
            ctxRef = ctx;
            (handle as any).ctx = ctx;
            resources.set(outputKey, ctx.rtBlurMap);
        },
        render: (app: PIXI.Application) => {
            if (!ctxRef) return;
            updateCirclePosition(app, ctxRef, pointerX, pointerY);
            renderBlurMap(app, ctxRef);
        },
        resize: (app: PIXI.Application) => {
            if (!ctxRef) return;
            resizeBlurMapContainer(app, ctxRef);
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

export function createBlurredAdapter(name: string, inputKey: string, blurMapKey: string, outputKey: string): PassHandle<BlurredPassContext> {
    let ctxRef: BlurredPassContext | undefined;
    const handle: PassHandle<BlurredPassContext> = {
        name,
        ctx: undefined as any,
        inputs: [inputKey, blurMapKey],
        outputs: [outputKey],
        create: (app, resources) => {
            const src = resources.get(inputKey);
            if (!src) throw new Error(`BlurredAdapter: missing resource ${inputKey}`);
            const ctx = createBlurredPass(app, src);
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
        resize: (app) => {
            if (!ctxRef) return;
            resizeBlurredPass(app, ctxRef);
        },
        cleanup: () => {
            if (!ctxRef) return;
            cleanupBlurredPass(ctxRef);
        }
    };
    return handle;
}

export function createShadingPostAdapter(name: string, shadingKey: string): PassHandle<ShadingPassContext> {
    let ctxRef: ShadingPassContext | undefined;
    const handle: PassHandle<ShadingPassContext> = {
        name,
        ctx: undefined as any,
        inputs: [shadingKey],
        outputs: [shadingKey],
        create: (app, resources) => {
            const shading = resources.get(shadingKey);
            if (!shading) throw new Error(`ShadingPostAdapter: missing resource ${shadingKey}`);
            const ctx = createShadingPass(app, shading, DEFAULT_SHADING_BLUR_STRENGTH);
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

export function createCompositeAdapter(name: string, shadingKey: string, alphaKey: string, outputKey: string): PassHandle<CompositePassContext> {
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
            const ctx = createCompositePass(app, shade, alpha);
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
        resize: (app) => {
            if (!ctxRef) return;
            resizeCompositePass(app, ctxRef);
        },
        cleanup: () => {
            if (!ctxRef) return;
            cleanupCompositePass(ctxRef);
        }
    };
    return handle;
}


