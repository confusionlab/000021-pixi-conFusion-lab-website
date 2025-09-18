import { mountPixiRive } from '../pipeline/engine';
import type { Engine } from '../pipeline/engine';
import type { SceneConfig } from '../pipeline/sceneConfig';
import { DEFAULT_SCENE_CONFIG } from '../pipeline/sceneConfig';
import { createTaggedContainer, type SceneContainer } from '../rt/rtPixiGraphic';
import type { InputManagerContext } from '../pipeline/inputManager';
import { getAssetUrl } from '../pipeline/assetUrl';
import * as PIXI from 'pixi.js';
import { initSliderControls } from '../dev/sliderControls';
import { LinkCircle, lineLinkCircles } from '../pixiGraphicComponents/linkCircle';

declare const __DEV__: boolean;

type Velocity = { vx: number; vy: number };

function createScene(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    console.log('🎬 Creating cellDivisionScene with renderer size:', app.renderer.width, 'x', app.renderer.height);
    const container = createTaggedContainer('scene');

    const circles: LinkCircle[] = [];
    const velocity = new Map<LinkCircle, Velocity>();

    const addCircle = (x: number, y: number, radius: number, color: number = 0xffffff) => {
        console.log('🎬 Adding circle at:', x, y, 'radius:', radius);
        const c = new LinkCircle(x, y, radius, color, 160);
        // No PIXI event listeners - we'll handle clicks manually
        container.addChild(c);
        circles.push(c);
        velocity.set(c, { vx: 0, vy: 0 });
        console.log('🎬 Circle added. Total circles:', circles.length);
        return c;
    };

    const duplicateCircle = (source: LinkCircle, clickX: number, clickY: number) => {
        console.log('🎬 Duplicating circle. Source at:', source.x, source.y, 'Click at:', clickX, clickY);
        // Spawn near the source with a slight offset and opposing impulse
        const angle = Math.atan2(clickY - source.y, clickX - source.x) || Math.random() * Math.PI * 2;
        const offset = source.radius * 0.8;
        const nx = Math.cos(angle);
        const ny = Math.sin(angle);
        const x1 = source.x + nx * offset;
        const y1 = source.y + ny * offset;
        const x2 = source.x - nx * offset;
        const y2 = source.y - ny * offset;

        console.log('🎬 New positions - Source:', x2, y2, 'Clone:', x1, y1);

        // Move source slightly and give it an impulse
        source.x = x2;
        source.y = y2;
        const vSrc = velocity.get(source) || { vx: 0, vy: 0 };
        vSrc.vx -= nx * 2.0;
        vSrc.vy -= ny * 2.0;
        velocity.set(source, vSrc);

        // New circle mirrors the source
        const clone = addCircle(x1, y1, source.radius, source.color);
        const vNew = velocity.get(clone) || { vx: 0, vy: 0 };
        vNew.vx += nx * 2.0;
        vNew.vy += ny * 2.0;
        velocity.set(clone, vNew);
        console.log('🎬 Duplication complete. Total circles:', circles.length);
    };

    // Manual click detection function
    const handleClick = (clickX: number, clickY: number) => {
        console.log('🎬 Manual click detected at:', clickX, clickY);

        // Find closest circle to click
        let closestCircle: LinkCircle | null = null;
        let closestDistance = Infinity;

        for (const circle of circles) {
            const dx = clickX - circle.x;
            const dy = clickY - circle.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            console.log(`🎬 Circle at (${circle.x}, ${circle.y}) distance: ${distance.toFixed(2)}, radius: ${circle.radius}`);

            if (distance < circle.radius && distance < closestDistance) {
                closestCircle = circle;
                closestDistance = distance;
            }
        }

        if (closestCircle) {
            console.log('🎬 Click hit circle, duplicating...');
            duplicateCircle(closestCircle, clickX, clickY);
        } else {
            console.log('🎬 Click missed all circles');
        }
    };

    // Add document-level event listeners
    const canvas = app.view as HTMLCanvasElement;

    // Add pointerdown event listener for debugging
    document.addEventListener('pointerdown', (e) => {
        console.log('🎬 POINTER DOWN detected! Event:', e);
        console.log('🎬 Pointer type:', e.pointerType);
        console.log('🎬 Button:', e.button);
        console.log('🎬 Client position:', e.clientX, e.clientY);
    });

    document.addEventListener('click', (e) => {
        console.log('🎬 Document clicked! Event:', e);
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        console.log('🎬 Canvas click position:', x, y);

        // Convert to renderer coordinates
        const scaleX = app.renderer.width / rect.width;
        const scaleY = app.renderer.height / rect.height;
        const rendererX = x * scaleX;
        const rendererY = y * scaleY;
        console.log('🎬 Renderer click position:', rendererX, rendererY);

        handleClick(rendererX, rendererY);
    });

    // Also add mousedown for additional debugging
    document.addEventListener('mousedown', (e) => {
        console.log('🎬 MOUSE DOWN detected! Event:', e);
        console.log('🎬 Mouse button:', e.button);
        console.log('🎬 Client position:', e.clientX, e.clientY);
    });

    // Add touch events for mobile debugging
    document.addEventListener('touchstart', (e) => {
        console.log('🎬 TOUCH START detected! Event:', e);
        console.log('🎬 Touch count:', e.touches.length);
        if (e.touches.length > 0) {
            console.log('🎬 First touch position:', e.touches[0].clientX, e.touches[0].clientY);
        }
    });

    // Seed with a single circle in the center
    const centerX = app.renderer.width / 2;
    const centerY = app.renderer.height / 2;
    const initialRadius = Math.min(centerX, centerY) * 0.12;
    console.log('🎬 Creating initial circle at center:', centerX, centerY, 'radius:', initialRadius);
    addCircle(centerX, centerY, initialRadius, 0xffffff);

    // Simple repulsion physics among circles
    const STEP = 1 / 60;
    const DAMPING = 0.98;
    const MAX_SPEED = 600; // px/s cap
    const BOUNDS_PADDING = 6; // keep inside

    const updatePhysics = () => {
        // Pairwise separation to resolve overlaps
        for (let i = 0; i < circles.length; i++) {
            const a = circles[i];
            for (let j = i + 1; j < circles.length; j++) {
                const b = circles[j];
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const dist = Math.sqrt(dx * dx + dy * dy) || 0.0001;
                const minDist = a.radius + b.radius;
                if (dist < minDist) {
                    const overlap = minDist - dist;
                    const nx = dx / dist;
                    const ny = dy / dist;
                    // Push apart equally
                    a.x -= nx * (overlap * 0.5);
                    a.y -= ny * (overlap * 0.5);
                    b.x += nx * (overlap * 0.5);
                    b.y += ny * (overlap * 0.5);
                    // Add small impulse to velocities
                    const ia = velocity.get(a)!;
                    const ib = velocity.get(b)!;
                    ia.vx -= nx * overlap * 2.0;
                    ia.vy -= ny * overlap * 2.0;
                    ib.vx += nx * overlap * 2.0;
                    ib.vy += ny * overlap * 2.0;
                }
            }
        }

        // Integrate velocity and apply damping and bounds
        const width = app.renderer.width;
        const height = app.renderer.height;
        for (const c of circles) {
            const v = velocity.get(c)!;
            // Clamp speed
            const speed = Math.sqrt(v.vx * v.vx + v.vy * v.vy);
            if (speed > MAX_SPEED) {
                const s = MAX_SPEED / speed;
                v.vx *= s;
                v.vy *= s;
            }
            c.x += v.vx * STEP;
            c.y += v.vy * STEP;
            v.vx *= DAMPING;
            v.vy *= DAMPING;

            // Bounds with bounce
            if (c.x - c.radius < BOUNDS_PADDING) {
                c.x = c.radius + BOUNDS_PADDING;
                v.vx = Math.abs(v.vx);
            } else if (c.x + c.radius > width - BOUNDS_PADDING) {
                c.x = width - BOUNDS_PADDING - c.radius;
                v.vx = -Math.abs(v.vx);
            }
            if (c.y - c.radius < BOUNDS_PADDING) {
                c.y = c.radius + BOUNDS_PADDING;
                v.vy = Math.abs(v.vy);
            } else if (c.y + c.radius > height - BOUNDS_PADDING) {
                c.y = height - BOUNDS_PADDING - c.radius;
                v.vy = -Math.abs(v.vy);
            }
        }
    };

    const updateFrame = () => {
        updatePhysics();
        // Draw links/waists without pulling bodies (pulledIntensity=0 disables visual pull)
        lineLinkCircles(container, {
            waistWidth: 28,
            fillColor: 0xffffff,
            straightLinePercentage: 0.2,
            unlinkAnimateSeconds: 0.35,
            pulledIntensity: 0,
            pullDamping: 0.8,
        });
    };

    container.updateBlurMapPosition = updateFrame;
    container.updateAnimationStage = (stage: number) => {
        console.log('🎬 Animation stage changed to:', stage);
    };

    updateFrame();
    console.log('🎬 CellDivisionScene container created with', container.children.length, 'children');
    console.log('🎬 Container children:', container.children.map((child, i) => ({
        index: i,
        name: (child as any).name,
        visible: child.visible,
        x: child.x,
        y: child.y,
        type: child.constructor.name
    })));
    return container;
}

const SCENE_CONFIG: SceneConfig = {
    riveFileUrl: getAssetUrl('rive/blank.riv'),
    overlayImageUrl: getAssetUrl('Seamless_01_CompBW.jpeg'),
    scaleRiveMain: DEFAULT_SCENE_CONFIG.scaleRiveMain,
    scaleRiveShading: DEFAULT_SCENE_CONFIG.scaleRiveShading,
    scaleRiveBlurMap: DEFAULT_SCENE_CONFIG.scaleRiveBlurMap,
    scaleRiveOverlay: DEFAULT_SCENE_CONFIG.scaleRiveOverlay,
    scaleBlob: DEFAULT_SCENE_CONFIG.scaleBlob,
    scaleBlurred: DEFAULT_SCENE_CONFIG.scaleBlurred,
    scaleBlurMapPixi: DEFAULT_SCENE_CONFIG.scaleBlurMapPixi,
    useRive: false,
    usePixi: true,
    riveOnTop: false,
    animationStage: DEFAULT_SCENE_CONFIG.animationStage,
    backgroundColor: DEFAULT_SCENE_CONFIG.backgroundColor,
    powerPreference: DEFAULT_SCENE_CONFIG.powerPreference,
    blobBlurRadius: DEFAULT_SCENE_CONFIG.blobBlurRadius,
    blobBlurQuality: DEFAULT_SCENE_CONFIG.blobBlurQuality,
    blobMatteThreshold: DEFAULT_SCENE_CONFIG.blobMatteThreshold,
    blobMatteFeather: DEFAULT_SCENE_CONFIG.blobMatteFeather,
    blobDownscale: DEFAULT_SCENE_CONFIG.blobDownscale,
    wobbleStrengthPx: DEFAULT_SCENE_CONFIG.wobbleStrengthPx,
    wobbleScale: DEFAULT_SCENE_CONFIG.wobbleScale,
    wobbleFPS: DEFAULT_SCENE_CONFIG.wobbleFPS,
    antialiasingStrength: DEFAULT_SCENE_CONFIG.antialiasingStrength,
    antialiasingQuality: DEFAULT_SCENE_CONFIG.antialiasingQuality,
    antialiasingSharpenStrength: DEFAULT_SCENE_CONFIG.antialiasingSharpenStrength,
    blurredStrength: DEFAULT_SCENE_CONFIG.blurredStrength,
    blurredQuality: DEFAULT_SCENE_CONFIG.blurredQuality,
    blurredNoiseGrain: DEFAULT_SCENE_CONFIG.blurredNoiseGrain,
    blurredGrainSize: DEFAULT_SCENE_CONFIG.blurredGrainSize,
    blurredGrainFPS: DEFAULT_SCENE_CONFIG.blurredGrainFPS,
    blurredDownscale: DEFAULT_SCENE_CONFIG.blurredDownscale,
    compositeTileSizePx: DEFAULT_SCENE_CONFIG.compositeTileSizePx,
    compositeOverlayStrength: DEFAULT_SCENE_CONFIG.compositeOverlayStrength,
    compositeBaseMidLift: DEFAULT_SCENE_CONFIG.compositeBaseMidLift,
    compositeBackgroundColor: DEFAULT_SCENE_CONFIG.compositeBackgroundColor,
    compositeDebugOverlayOnly: DEFAULT_SCENE_CONFIG.compositeDebugOverlayOnly,
    compositeFps: DEFAULT_SCENE_CONFIG.compositeFps,
    shadingBlurRadius: DEFAULT_SCENE_CONFIG.shadingBlurRadius,
    shadingBackgroundColor: DEFAULT_SCENE_CONFIG.shadingBackgroundColor,
    shadingBlurQuality: DEFAULT_SCENE_CONFIG.shadingBlurQuality,
    shadingDisplacementScale: DEFAULT_SCENE_CONFIG.shadingDisplacementScale,
    shadingDisplacementRadius: DEFAULT_SCENE_CONFIG.shadingDisplacementRadius,
    shadingDisplacementFbmOctaves: DEFAULT_SCENE_CONFIG.shadingDisplacementFbmOctaves,
    shadingBlurBeforeWarp: DEFAULT_SCENE_CONFIG.shadingBlurBeforeWarp,
    shadingUseCloudBackground: DEFAULT_SCENE_CONFIG.shadingUseCloudBackground,
    shadingCloudColors: DEFAULT_SCENE_CONFIG.shadingCloudColors,
    shadingCloudScale: DEFAULT_SCENE_CONFIG.shadingCloudScale,
    shadingCloudContrast: DEFAULT_SCENE_CONFIG.shadingCloudContrast,
    shadingCloudWarpStrength: DEFAULT_SCENE_CONFIG.shadingCloudWarpStrength,
    shadingCloudOctaves: DEFAULT_SCENE_CONFIG.shadingCloudOctaves,
    shadingCloudSpeed: DEFAULT_SCENE_CONFIG.shadingCloudSpeed,
    shadingCloudOffsetX: DEFAULT_SCENE_CONFIG.shadingCloudOffsetX,
    shadingCloudOffsetY: DEFAULT_SCENE_CONFIG.shadingCloudOffsetY,
    blurMapBlurRadius: DEFAULT_SCENE_CONFIG.blurMapBlurRadius,
    blurMapBlurQuality: DEFAULT_SCENE_CONFIG.blurMapBlurQuality,
    createScenePixiContainer: createScene,
};

export function initPixiRiveScenes(): void {
    console.log('🎬 initPixiRiveScenes called for cellDivisionScene');
    const nodes = document.querySelectorAll('[data-pixi-rive]');
    console.log(`🎬 Found ${nodes.length} nodes with data-pixi-rive`);
    nodes.forEach((node) => {
        if (!(node instanceof HTMLElement)) return;
        console.log('🎬 Mounting cellDivisionScene to node:', node);
        mountPixiRive(node, undefined, SCENE_CONFIG);
    });
}

if (typeof __DEV__ !== 'undefined' && __DEV__) {
    let __sceneInitialized = false;
    const bootstrap = () => {
        if (__sceneInitialized) return;
        __sceneInitialized = true;
        console.log('🎬 Bootstrap called for cellDivisionScene');
        initPixiRiveScenes();
        initSliderControls();
    };
    if (document.readyState === 'complete') {
        console.log('🎬 Document already loaded, calling bootstrap immediately');
        bootstrap();
    } else {
        console.log('🎬 Document not loaded, adding load event listener');
        window.addEventListener('load', bootstrap, { once: true });
    }
}


