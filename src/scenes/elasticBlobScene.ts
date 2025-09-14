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
import { gsap } from 'gsap';

declare const __DEV__: boolean;

function createElasticBlobScene(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    console.log('🎬 Creating elastic blob scene with renderer size:', app.renderer.width, 'x', app.renderer.height);
    const container = createTaggedContainer('scene');

    // Renderer center
    const originX = app.renderer.width / 2;
    const originY = app.renderer.height / 2;

    // Parameters (tweakable)
    const mainCircleRadius = 60;             // Hover radius (enter threshold)
    const hoverMargin = 350;                  // Extra margin for exit threshold
    const cursorCircleRadius = mainCircleRadius * 0.85;           // Visual cursor-follow circle
    const cursorRubberBandingClampOffset = 150; // Rubber-band engage offset before edge
    const cursorRubberBandingStiffness = 0.75; // iOS-like stiffness constant
    const cursorScaleFactor = 0.25;           // Scale at edge (1 at origin -> factor at edge)
    // Color of the shading circle (HSB: 0, 0, 0.2)
    const cursorShadingColor = { h: 130, s: 15, v: 40 };
    const cursorShadingSizePercent = 2;    // Size as percentage of cursor circle

    // Wiggly circles parameters
    const numWigglyCircles = 12;              // Number of wiggly circles to create
    const wigglyCircleRadius = 85;           // Radius of wiggly circles
    const wigglyAnimationRange = 200;         // How far circles can wiggle from their base position
    const wigglyAnimationSpeed = 1;        // Speed of wiggly animation (lower = slower)
    const wigglyAnimationEase = "sine.inOut"; // Easing for smooth wiggly motion

    const returnSpring = 0.05;               // Spring force toward target (0..1)
    const returnDamping = 0.9;              // Velocity damping (0..1)
    const maxVelocity = 200;                 // Safety clamp

    const mainShiftMaxOffset = 100;           // Max shift of main circle while hovering
    const mainShiftSoftness = 160;           // Larger = softer approach to cap
    const lineThickness = 20;                 // Thickness of line between circles
    const lineThicknessFactor = 0.6;          // Stroke width scale at edge (1 at origin)

    // State
    let hoveringWithMargin = false;
    
    // Shader parameter animation state
    const animatedShaderParams = { shadingBlurRadius: 8,  displacementRadius: 60};

    // Main circle (center blob)
    const mainCircle = createTaggedGraphics('main');
    mainCircle.beginFill(0xffffff);
    mainCircle.drawCircle(0, 0, mainCircleRadius);
    mainCircle.endFill();
    mainCircle.x = originX;
    mainCircle.y = originY;
    mainCircle.scale.set(1, 1);
    container.addChild(mainCircle);

    // Cursor circle (follows cursor when hovering)
    const cursorCircle = createTaggedGraphics('main');
    cursorCircle.beginFill(0xffffff);
    cursorCircle.drawCircle(0, 0, cursorCircleRadius);
    cursorCircle.endFill();
    cursorCircle.x = originX;
    cursorCircle.y = originY;
    container.addChild(cursorCircle);

    // Shading circle (child of cursor circle)
    const cursorShading = createTaggedGraphics('shading');
    cursorShading.beginFill(new PIXI.Color({ h: cursorShadingColor.h, s: cursorShadingColor.s, v: cursorShadingColor.v }).toNumber());
    cursorShading.drawCircle(0, 0, cursorCircleRadius * cursorShadingSizePercent);
    cursorShading.endFill();
    cursorCircle.addChild(cursorShading);
    cursorShading.scale.set(1, 1);

    // Line connecting the two circles
    const connectionLine = createTaggedGraphics('main');
    connectionLine.lineStyle(lineThickness, 0xffffff, 1);
    container.addChild(connectionLine);

    // Create wiggly circles
    const wigglyCircles: PIXI.Graphics[] = [];
    const wigglyBasePositions: { x: number; y: number }[] = [];
    
    for (let i = 0; i < numWigglyCircles; i++) {
        // Generate random position within screen bounds with margin
        const margin = wigglyCircleRadius + 50;
        const baseX = margin + Math.random() * (app.renderer.width - 2 * margin);
        const baseY = margin + Math.random() * (app.renderer.height - 2 * margin);
        
        wigglyBasePositions.push({ x: baseX, y: baseY });
        
        // Create circle
        const wigglyCircle = createTaggedGraphics('blurMap');
        wigglyCircle.beginFill(0xffffff);
        wigglyCircle.drawCircle(0, 0, wigglyCircleRadius);
        wigglyCircle.endFill();
        wigglyCircle.x = baseX;
        wigglyCircle.y = baseY;
        container.addChild(wigglyCircle);
        wigglyCircles.push(wigglyCircle);
        
        // Create smooth wiggly animation for this circle
        const animateWiggly = () => {
            const basePos = wigglyBasePositions[i];
            const randomOffsetX = (Math.random() - 0.5) * wigglyAnimationRange;
            const randomOffsetY = (Math.random() - 0.5) * wigglyAnimationRange;
            const targetX = basePos.x + randomOffsetX;
            const targetY = basePos.y + randomOffsetY;
            
            gsap.to(wigglyCircle, {
                x: targetX,
                y: targetY,
                duration: 2 + Math.random() * 3, // Random duration between 2-5 seconds
                ease: wigglyAnimationEase,
                onComplete: animateWiggly // Loop the animation
            });
        };
        
        // Start the wiggly animation with a random delay
        gsap.delayedCall(Math.random() * 2, animateWiggly);
    }

    // Cursor-following unBlur circle (black, always on top)
    const unBlurCircle = createTaggedGraphics('blurMap');
    unBlurCircle.beginFill(0x000000);
    unBlurCircle.drawCircle(0, 0, 100); // Smaller than wiggly circles
    unBlurCircle.endFill();
    unBlurCircle.x = originX;
    unBlurCircle.y = originY;
    container.addChild(unBlurCircle); // Add last to ensure it's on top

    // Physics state for damped snapping
    const cursorPos = { x: cursorCircle.x, y: cursorCircle.y };
    const cursorVel = { x: 0, y: 0 };

    const mainPos = { x: mainCircle.x, y: mainCircle.y };
    const mainVel = { x: 0, y: 0 };

    function clampVelocity(v: { x: number; y: number }): void {
        const speed = Math.hypot(v.x, v.y);
        if (speed > maxVelocity) {
            const s = maxVelocity / speed;
            v.x *= s;
            v.y *= s;
        }
    }

    function updateHover(mouseX: number, mouseY: number): void {
        const dx = mouseX - originX;
        const dy = mouseY - originY;
        const dist = Math.hypot(dx, dy);

        if (!hoveringWithMargin) {
            // Enter only when fully inside radius
            if (dist <= mainCircleRadius) {
                hoveringWithMargin = true;
                // Animate main circle scale to 1.6x
                gsap.to(mainCircle.scale , {
                    x: 1.4,
                    y: 1.4,
                    duration: 2,
                    ease: "elastic.out(1, 0.4)",
                    overwrite: "auto",
                });
                gsap.to(cursorShading.scale , {
                    x: 0.3,
                    y: 0.3,
                    duration: 2,
                    ease: "elastic.out(1, 0.4)",
                    overwrite: "auto",
                });
                // Animate shading blur strength to 10 on hover
                gsap.to(animatedShaderParams, {
                    shadingBlurRadius: 32,
                    displacementRadius: 12,
                    duration: 0.8,
                    ease: "elastic.out(1, 0.4)",
                    overwrite: "auto",
                    onUpdate: function() {
                        // Update engine parameters
                        engine.updateShadingParams({
                            blurRadius: animatedShaderParams.shadingBlurRadius,
                            displacementRadius: animatedShaderParams.displacementRadius
                        });
                    }
                });
                gsap.to(cursorShadingColor, {
                    s: 4,
                    v: 90,
                    duration: 1.6,
                    // delay: 0.4,
                    ease: "elastic.out(1, 0.4)",
                    overwrite: "auto",
                });
            }
        } else {
            // Stay hovering until we leave radius + margin
            if (dist > mainCircleRadius + hoverMargin) {
                hoveringWithMargin = false;
                // Animate main circle scale back to 1x
                gsap.to(mainCircle.scale, {
                    x: 1,
                    y: 1,
                    duration: 0.6,
                    ease: "elastic.out(1, 0.4)",
                    overwrite: "auto",
                });
                gsap.to(cursorShading.scale, {
                    x: 1,
                    y: 1,
                    duration: 0.6,
                    ease: "elastic.out(1, 0.4)",
                    overwrite: "auto",
                });
                gsap.to(cursorShadingColor, {
                    s: 15,
                    v: 40,
                    duration: 0.8,
                    ease: "elastic.out(1, 0.4)",
                    overwrite: "auto",
                });
                // Animate shading blur strength back to 30 when not hovering
                gsap.to(animatedShaderParams, {
                    shadingBlurRadius: 90,
                    displacementRadius: 60,
                    duration: 0.8,
                    ease: "elastic.out(1, 0.4)",
                    overwrite: "auto",
                    onUpdate: function() {
                        // Update engine parameters
                        engine.updateShadingParams({
                            blurRadius: animatedShaderParams.shadingBlurRadius,
                            displacementRadius: animatedShaderParams.displacementRadius
                        });
                    }
                });
            }
        }
    }

    function updateWhileHover(mouseX: number, mouseY: number): void {
        // Compute vector from ORIGIN (fixed center) to the mouse
        const vdx = mouseX - originX;
        const vdy = mouseY - originY;
        const vdist = Math.hypot(vdx, vdy);

        // Rubber-band clamp for cursor distance from the origin
        const engageEdge = Math.max(0, mainCircleRadius + hoverMargin - cursorRubberBandingClampOffset);
        let clampedLen = vdist;
        if (vdist > engageEdge) {
            const overscroll = vdist - engageEdge; // x in the formula
            const viewDimension = Math.min(app.renderer.width, app.renderer.height); // d in the formula
            const c = cursorRubberBandingStiffness; // c in the formula
            // b(x) = x d c / (d + c x)
            const rubber = (overscroll * viewDimension * c) / (viewDimension + c * overscroll);
            clampedLen = engageEdge + rubber;
        }

        if (clampedLen > 0.0001) {
            const nxCursor = vdx / vdist;
            const nyCursor = vdy / vdist;
            cursorPos.x = originX + nxCursor * clampedLen;
            cursorPos.y = originY + nyCursor * clampedLen;
        } else {
            cursorPos.x = originX;
            cursorPos.y = originY;
        }
        cursorVel.x = 0;
        cursorVel.y = 0;

        // Main circle moves smoothly toward cursor with soft-capped length from origin
        const dx = mouseX - originX;
        const dy = mouseY - originY;
        const d = Math.hypot(dx, dy) || 1;
        const nx = dx / d;
        const ny = dy / d;
        const softLen = mainShiftMaxOffset * (1 - Math.exp(-d / Math.max(1, mainShiftSoftness)));
        const targetX = originX + nx * softLen;
        const targetY = originY + ny * softLen;
        
        // Apply spring physics to move toward target
        const mdx = targetX - mainPos.x;
        const mdy = targetY - mainPos.y;
        mainVel.x = mainVel.x * returnDamping + mdx * returnSpring;
        mainVel.y = mainVel.y * returnDamping + mdy * returnSpring;
        clampVelocity(mainVel);
        mainPos.x += mainVel.x;
        mainPos.y += mainVel.y;
    }

    function updateWhileNotHover(mouseX: number, mouseY: number): void {
        // Cursor circle snaps back toward main circle with momentum/damping
        const targetX = mainPos.x;
        const targetY = mainPos.y;
        const cdx = targetX - cursorPos.x;
        const cdy = targetY - cursorPos.y;
        cursorVel.x = cursorVel.x * returnDamping + cdx * returnSpring;
        cursorVel.y = cursorVel.y * returnDamping + cdy * returnSpring;
        clampVelocity(cursorVel);
        cursorPos.x += cursorVel.x;
        cursorPos.y += cursorVel.y;

        // Main circle returns to origin with momentum/damping
        const mdx = originX - mainPos.x;
        const mdy = originY - mainPos.y;
        mainVel.x = mainVel.x * returnDamping + mdx * returnSpring;
        mainVel.y = mainVel.y * returnDamping + mdy * returnSpring;
        clampVelocity(mainVel);
        mainPos.x += mainVel.x;
        mainPos.y += mainVel.y;
    }

    const updateFrame = () => {
        const mouse = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
        updateHover(mouse.x, mouse.y);

        if (hoveringWithMargin) {
            updateWhileHover(mouse.x, mouse.y);
        } else {
            updateWhileNotHover(mouse.x, mouse.y);
        }

        // Apply to display objects
        cursorCircle.x = cursorPos.x;
        cursorCircle.y = cursorPos.y;
        mainCircle.x = mainPos.x;
        mainCircle.y = mainPos.y;
        
        // Update unBlur circle to follow cursor directly
        unBlurCircle.x = mouse.x;
        unBlurCircle.y = mouse.y;

        // Scale cursor circle with distance from origin
        const distFromOrigin = Math.hypot(cursorPos.x - originX, cursorPos.y - originY);
        const maxDistForScale = Math.max(1, mainCircleRadius + hoverMargin);
        const t = Math.min(1, Math.max(0, distFromOrigin / maxDistForScale));
        const scale = 1 - t * (1 - cursorScaleFactor);
        cursorCircle.scale.set(scale, scale);

        // Update connection line
        connectionLine.clear();
        const dynamicLineThickness = lineThickness * (1 - t * (1 - lineThicknessFactor));
        connectionLine.lineStyle(dynamicLineThickness, 0xffffff, 1);
        connectionLine.moveTo(mainCircle.x, mainCircle.y);
        connectionLine.lineTo(cursorCircle.x, cursorCircle.y);

        // Update shading circle color
        cursorShading.clear();
        cursorShading.beginFill(new PIXI.Color({ h: cursorShadingColor.h, s: cursorShadingColor.s, v: cursorShadingColor.v }).toNumber());
        cursorShading.drawCircle(0, 0, cursorCircleRadius * cursorShadingSizePercent);
        cursorShading.endFill();

        // Update cloud offset with inverted mouse position every frame
        engine.updateShadingParams({
            cloudOffsetX: mouse.x/2,
            cloudOffsetY: mouse.y/2
        });
    };

    // Expose update for engine tick
    container.updateBlurMapPosition = updateFrame;
    container.updateAnimationStage = (_stage: number) => {};

    // Expose params for quick tweaking via console/slider panel
    container.params = {
        mainCircleRadius,
        hoverMargin,
        cursorCircleRadius,
        cursorRubberBandingClampOffset,
        cursorRubberBandingStiffness,
        cursorScaleFactor,
        cursorShadingColor,
        cursorShadingSizePercent,
        lineThicknessFactor,
        returnSpring,
        returnDamping,
        maxVelocity,
        mainShiftMaxOffset,
        mainShiftSoftness,
        lineThickness,
        numWigglyCircles,
        wigglyCircleRadius,
        wigglyAnimationRange,
        wigglyAnimationSpeed,
        wigglyAnimationEase,
        get hoveringWithMargin() { return hoveringWithMargin; }
    };

    console.log('🎬 Elastic blob scene container created with', container.children.length, 'children');
    return container;
}

const ELASTIC_BLOB_SCENE_CONFIG: SceneConfig = {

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

    // Layer control
    useRive: false,
    usePixi: true,
    riveOnTop: false,

    // Animation stage
    animationStage: DEFAULT_SCENE_CONFIG.animationStage,

    // PIXI Application
    backgroundColor: DEFAULT_SCENE_CONFIG.backgroundColor,
    powerPreference: DEFAULT_SCENE_CONFIG.powerPreference,

	// Blob pass params
	blobBlurRadius: 70,
	blobBlurQuality: 20,
	blobMatteThreshold: 0.25,
	blobMatteFeather: 0.001, //this value DO work
	blobDownscale: 0.5,

    // Wobble pass params (mirror rtWobble defaults)
	wobbleStrengthPx: DEFAULT_SCENE_CONFIG.wobbleStrengthPx,
	wobbleScale: DEFAULT_SCENE_CONFIG.wobbleScale,
	wobbleFPS: DEFAULT_SCENE_CONFIG.wobbleFPS,

	// Antialiasing pass params
	antialiasingStrength: DEFAULT_SCENE_CONFIG.antialiasingStrength,
	antialiasingQuality: DEFAULT_SCENE_CONFIG.antialiasingQuality,
	antialiasingSharpenStrength: DEFAULT_SCENE_CONFIG.antialiasingSharpenStrength,

	// Blurred pass params
	blurredStrength: 40.0,
	blurredQuality: 3,
	blurredNoiseGrain: 0.4,
	blurredGrainSize: 1,
	blurredGrainFPS: 3,
	blurredDownscale: 0.4,

    // Composite pass params
    compositeTileSizePx: DEFAULT_SCENE_CONFIG.compositeTileSizePx,
	compositeOverlayStrength: DEFAULT_SCENE_CONFIG.compositeOverlayStrength,
	compositeBaseMidLift: DEFAULT_SCENE_CONFIG.compositeBaseMidLift,
	compositeBackgroundColor: DEFAULT_SCENE_CONFIG.compositeBackgroundColor,
	compositeDebugOverlayOnly: DEFAULT_SCENE_CONFIG.compositeDebugOverlayOnly,
	compositeFps: DEFAULT_SCENE_CONFIG.compositeFps,

	// Shading post params
	shadingBlurRadius: 30,
	shadingBackgroundColor: 0xBBC2C5,
	shadingBlurQuality: 8,
	// Ink-bleed parameters
	shadingDisplacementScale: 20,
	shadingDisplacementRadius: 60,
	shadingDisplacementFbmOctaves: 5,
	shadingBlurBeforeWarp: true,
	// Cloud gradient background parameters
	shadingUseCloudBackground: DEFAULT_SCENE_CONFIG.shadingUseCloudBackground,
	shadingCloudColors: DEFAULT_SCENE_CONFIG.shadingCloudColors,
	shadingCloudScale: DEFAULT_SCENE_CONFIG.shadingCloudScale,
	shadingCloudContrast: DEFAULT_SCENE_CONFIG.shadingCloudContrast,
	shadingCloudWarpStrength: DEFAULT_SCENE_CONFIG.shadingCloudWarpStrength,
	shadingCloudOctaves: DEFAULT_SCENE_CONFIG.shadingCloudOctaves,
	shadingCloudSpeed: DEFAULT_SCENE_CONFIG.shadingCloudSpeed,
	shadingCloudOffsetX: DEFAULT_SCENE_CONFIG.shadingCloudOffsetX,
	shadingCloudOffsetY: DEFAULT_SCENE_CONFIG.shadingCloudOffsetY,
    // BlurMap post params
    blurMapBlurRadius: DEFAULT_SCENE_CONFIG.blurMapBlurRadius,
	blurMapBlurQuality: DEFAULT_SCENE_CONFIG.blurMapBlurQuality,

    // Scene container factory
    createScenePixiContainer: createElasticBlobScene,
};

export function initPixiRiveScenes(): void {
	console.log('🎬 initPixiRiveScenes called');
	const nodes = document.querySelectorAll('[data-pixi-rive]');
	console.log(`🎬 Found ${nodes.length} nodes with data-pixi-rive`);
	nodes.forEach((node) => {
		if (!(node instanceof HTMLElement)) return;
		console.log('🎬 Mounting ElasticBlobScene to node:', node);
		mountPixiRive(node, undefined, ELASTIC_BLOB_SCENE_CONFIG);
	});
}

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


