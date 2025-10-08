import { mountPixiRive } from '../pipeline/engine';
import type { Engine } from '../pipeline/engine';
import type { SceneConfig } from '../pipeline/sceneConfig';
import { DEFAULT_SCENE_CONFIG } from '../pipeline/sceneConfig';
import { createTaggedGraphics, createTaggedContainer, type SceneContainer } from '../rt/rtPixiGraphic';
import type { InputManagerContext } from '../pipeline/inputManager';
import { cssToRenderer } from '../pipeline/inputManager';
import { getAssetUrl } from '../pipeline/assetUrl';
import * as PIXI from 'pixi.js';
import { initSliderControls } from '../dev/sliderControls';
import { LinkCircle, updateLinks, lineLinkCircles } from '../pixiGraphicComponents/linkCircle';
import gsap from 'gsap';

declare const __DEV__: boolean;

function interdisciplinary2Scene(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    const container = createTaggedContainer('scene');

    // Get renderer center for positioning
    const centerX = app.renderer.width / 2;
    const centerY = app.renderer.height / 2;

    // ===== SCENE PARAMETERS =====

    // Decay demo parameters
    const width = 8; // waist width
    const unlinkThreshold = 600;

    const circleRadius = 30;
    const numCircles = 6;
    const circleFormationMarginFromEdge = 50;
    const circleFormationRadius = Math.min(app.renderer.width, app.renderer.height) / 2 - circleFormationMarginFromEdge;
    const hypotenuse = Math.sqrt(Math.pow(app.renderer.width, 2) + Math.pow(app.renderer.height, 2));
    const circleFormationCircles: LinkCircle[] = [];
    const circleFormationMainParent = new PIXI.Container();


    const centerCircle = new LinkCircle(0, 0, circleRadius, 0xffffff, unlinkThreshold, 'Moving Circle');
    circleFormationMainParent.addChild(centerCircle);
    centerCircle.enableInteractive();
    centerCircle.on('pointerdown', () => {
        startAnimation();
    });
    centerCircle.on('pointerover', () => {
        console.log('Center circle over');
        gsap.to(centerCircle, {
            radius: circleRadius * 1.5,
            duration: 0.3,
            ease: 'power2.inOut',
            onUpdate: function () {
                centerCircle.setRadius(centerCircle.radius);
            }
        });
    });
    centerCircle.on('pointerout', () => {
        console.log('Center circle out');
        gsap.to(centerCircle, {
            radius: circleRadius,
            duration: 0.3,
            ease: 'power2.inOut',
            onUpdate: function () {
                centerCircle.setRadius(centerCircle.radius);
            }
        });
    });


    for (let i = 0; i < numCircles; i++) {
        const angle = (i / numCircles) * Math.PI * 2;
        const x = 0;
        const y = hypotenuse / 2 + circleRadius + circleFormationMarginFromEdge;
        const circle = new LinkCircle(x, y, 0, 0xffffff, unlinkThreshold, `C${i}`);
        circle.addShading(3, new PIXI.Color('rgb(74,94,85)').toNumber());
        circle.enableInteractive();
        circle.on('pointerover', () => {
            gsap.to(circle, {
                radius: circleRadius * 1.5,
                duration: 0.5,
                ease: 'power4.inOut',
                onUpdate: function () {
                    circle.setRadius(circle.radius);
                }
            });
        });
        circle.on('pointerout', () => {
            gsap.to(circle, {
                radius: circleRadius,
                duration: 0.5,
                ease: 'power4.inOut',
                onUpdate: function () {
                    circle.setRadius(circle.radius);
                }
            });
        });

        const circleFormationIndividualParent = new PIXI.Container();
        circleFormationIndividualParent.rotation = angle;
        circleFormationIndividualParent.addChild(circle);
        circleFormationCircles.push(circle);
        circleFormationMainParent.addChild(circleFormationIndividualParent);
    }

    circleFormationMainParent.x = app.renderer.width - circleFormationRadius - circleFormationMarginFromEdge;
    circleFormationMainParent.y = centerY;
    container.addChild(circleFormationMainParent);

    // ===== ANIMATION AND INTERACTION =====

    function dropAnimation(circle: LinkCircle) {
        const tl = gsap.timeline();
        // Phase 1: Dynamically track centerCircle's global position every frame
        const startX = circle.x;
        const startY = circle.y;
        tl.to(circle, {
            radius: circleRadius,
            duration: 2,
            ease: 'power4.in',
            onUpdate: function (this: gsap.core.Tween) {
                circle.setRadius(circle.radius);
                const parent = circle.parent as PIXI.Container;
                const global = centerCircle.body.getGlobalPosition();
                const local = parent.toLocal(global);
                const eased = (this as any).ratio !== undefined ? (this as any).ratio : this.progress();
                circle.x = startX + (local.x - startX) * eased;
                circle.y = startY + (local.y - startY) * eased;
            },
        }).to(circle, {
            x: 0,
            y: circleFormationRadius,
            duration: 2,
            ease: 'power4.out',
        });
        return tl;
    }

    const masterTimeline = gsap.timeline();
    circleFormationCircles.forEach((circle, i) => {
        masterTimeline.add(dropAnimation(circle), i * 1);
    });
    masterTimeline.pause();

    function startAnimation() {
        masterTimeline.play();
    }

    // Update function for link updates and decay polygons
    const updateFrame = () => {
        const mouse = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);

        circleFormationMainParent.rotation += 0.01;

        lineLinkCircles(container, {
            waistWidth: width,
            fillColor: 0xffffff,
            onlyLinkCircles: [centerCircle],
            minWidthReachThreshold: 100,
        });
    };

    // Store update functions on container for external access
    container.updateBlurMapPosition = updateFrame;

    // Animation stage handler - responds to animationStage changes
    container.updateAnimationStage = (stage: number) => {
        console.log('🎬 Animation stage changed to:', stage);
        // Add your custom animation stage logic here
        // You can access stage values: 1, 2, 3, etc.
    };

    // ===== INITIALIZATION =====
    // Initial draw
    updateFrame();

    // Optional: Add any custom initialization logic here

    console.log('🎬 LinkCircleDemo scene container created with', container.children.length, 'children');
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

// ===== SCENE CONFIGURATION =====
// Customize this configuration for your scene's needs
const SCENE_CONFIG: SceneConfig = {
    // Rive and overlay URLs
    riveFileUrl: getAssetUrl('rive/blank.riv'),
    overlayImageUrl: getAssetUrl('Seamless_01_CompBW.jpeg'),

    // Rendering scales for different passes
    scaleRiveMain: DEFAULT_SCENE_CONFIG.scaleRiveMain,
    scaleRiveShading: DEFAULT_SCENE_CONFIG.scaleRiveShading,
    scaleRiveBlurMap: DEFAULT_SCENE_CONFIG.scaleRiveBlurMap,
    scaleRiveOverlay: DEFAULT_SCENE_CONFIG.scaleRiveOverlay,
    scaleBlob: DEFAULT_SCENE_CONFIG.scaleBlob,
    scaleBlurred: DEFAULT_SCENE_CONFIG.scaleBlurred,
    scaleBlurMapPixi: DEFAULT_SCENE_CONFIG.scaleBlurMapPixi,

    // Layer control flags
    enableRive: false,        // Rive not needed for this scene
    useRive: false,           // Set to true if you want Rive animations
    usePixi: true,            // Keep Pixi enabled for custom graphics
    riveOnTop: false,

    // Animation stage control
    animationStage: DEFAULT_SCENE_CONFIG.animationStage,

    // PIXI Application settings
    backgroundColor: DEFAULT_SCENE_CONFIG.backgroundColor,
    powerPreference: DEFAULT_SCENE_CONFIG.powerPreference,

    // Blob pass params (affects blur effect)
    blobBlurRadius: DEFAULT_SCENE_CONFIG.blobBlurRadius,
    blobBlurQuality: DEFAULT_SCENE_CONFIG.blobBlurQuality,
    blobMatteThreshold: DEFAULT_SCENE_CONFIG.blobMatteThreshold,
    blobMatteFeather: DEFAULT_SCENE_CONFIG.blobMatteFeather,
    blobDownscale: DEFAULT_SCENE_CONFIG.blobDownscale,

    // Wobble pass params (adds subtle movement)
    wobbleStrengthPx: DEFAULT_SCENE_CONFIG.wobbleStrengthPx,
    wobbleScale: DEFAULT_SCENE_CONFIG.wobbleScale,
    wobbleFPS: DEFAULT_SCENE_CONFIG.wobbleFPS,

    // Antialiasing pass params
    antialiasingStrength: DEFAULT_SCENE_CONFIG.antialiasingStrength,
    antialiasingQuality: DEFAULT_SCENE_CONFIG.antialiasingQuality,
    antialiasingSharpenStrength: DEFAULT_SCENE_CONFIG.antialiasingSharpenStrength,

    // Blurred pass params (adds film grain and blur)
    blurredStrength: DEFAULT_SCENE_CONFIG.blurredStrength,
    blurredQuality: DEFAULT_SCENE_CONFIG.blurredQuality,
    blurredNoiseGrain: DEFAULT_SCENE_CONFIG.blurredNoiseGrain,
    blurredGrainSize: DEFAULT_SCENE_CONFIG.blurredGrainSize,
    blurredGrainFPS: DEFAULT_SCENE_CONFIG.blurredGrainFPS,
    blurredDownscale: DEFAULT_SCENE_CONFIG.blurredDownscale,

    // Composite pass params (final composition)
    compositeTileSizePx: DEFAULT_SCENE_CONFIG.compositeTileSizePx,
    compositeOverlayStrength: DEFAULT_SCENE_CONFIG.compositeOverlayStrength,
    compositeBaseMidLift: DEFAULT_SCENE_CONFIG.compositeBaseMidLift,
    compositeBackgroundColor: DEFAULT_SCENE_CONFIG.compositeBackgroundColor,
    compositeDebugOverlayOnly: DEFAULT_SCENE_CONFIG.compositeDebugOverlayOnly,
    compositeFps: DEFAULT_SCENE_CONFIG.compositeFps,

    // Shading post params (ink-bleed effect)
    shadingBlurRadius: DEFAULT_SCENE_CONFIG.shadingBlurRadius,
    shadingBackgroundColor: DEFAULT_SCENE_CONFIG.shadingBackgroundColor,
    shadingBlurQuality: DEFAULT_SCENE_CONFIG.shadingBlurQuality,
    // Ink-bleed parameters
    shadingDisplacementScale: DEFAULT_SCENE_CONFIG.shadingDisplacementScale,
    shadingDisplacementRadius: DEFAULT_SCENE_CONFIG.shadingDisplacementRadius,
    shadingDisplacementFbmOctaves: DEFAULT_SCENE_CONFIG.shadingDisplacementFbmOctaves,
    shadingBlurBeforeWarp: DEFAULT_SCENE_CONFIG.shadingBlurBeforeWarp,
    // Cloud gradient background parameters
    shadingUseCloudBackground: DEFAULT_SCENE_CONFIG.shadingUseCloudBackground,
    shadingCloudColors: [
        new PIXI.Color('rgb(74,94,85)').toNumber(),
        new PIXI.Color('rgb(212,221,223)').toNumber()
    ],
    shadingCloudScale: DEFAULT_SCENE_CONFIG.shadingCloudScale,
    shadingCloudContrast: DEFAULT_SCENE_CONFIG.shadingCloudContrast,
    shadingCloudWarpStrength: DEFAULT_SCENE_CONFIG.shadingCloudWarpStrength,
    shadingCloudOctaves: DEFAULT_SCENE_CONFIG.shadingCloudOctaves,
    shadingCloudSpeed: DEFAULT_SCENE_CONFIG.shadingCloudSpeed,
    shadingCloudOffsetX: DEFAULT_SCENE_CONFIG.shadingCloudOffsetX,
    shadingCloudOffsetY: DEFAULT_SCENE_CONFIG.shadingCloudOffsetY,
    // BlurMap post processing params
    blurMapBlurRadius: DEFAULT_SCENE_CONFIG.blurMapBlurRadius,
    blurMapBlurQuality: DEFAULT_SCENE_CONFIG.blurMapBlurQuality,

    // Provide scene-level Pixi container factory
    createScenePixiContainer: interdisciplinary2Scene,
};

// ===== EXPORT FUNCTION =====
// This function is generic and works for any scene
export function initPixiRiveScenes(): void {
    console.log('🎬 initPixiRiveScenes called');
    const nodes = document.querySelectorAll('[data-pixi-rive]');
    console.log(`🎬 Found ${nodes.length} nodes with data-pixi-rive`);
    nodes.forEach((node) => {
        if (!(node instanceof HTMLElement)) return;
        console.log('🎬 Mounting linkCircleDemo scene to node:', node);
        mountPixiRive(node, undefined, SCENE_CONFIG);
    });
}

// ===== DEV AUTO-INITIALIZATION =====
// In dev, auto-initialize for convenience on the demo index.html (guarded)
if (typeof __DEV__ !== 'undefined' && __DEV__) {
    let __sceneInitialized = false;
    const bootstrap = () => {
        if (__sceneInitialized) return;
        __sceneInitialized = true;
        initPixiRiveScenes();
        initSliderControls();
    };
    if (document.readyState === 'complete') {
        bootstrap();
    } else {
        window.addEventListener('load', bootstrap, { once: true });
    }
}
