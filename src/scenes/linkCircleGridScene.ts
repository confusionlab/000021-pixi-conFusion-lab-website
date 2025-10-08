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
import { LinkCircle, lineLinkCircles } from '../pixiGraphicComponents/linkCircle';
import { createDynamicBlurMap, type DynamicBlurMapInstance } from '../pixiGraphicComponents/dynamicBlurMap';

declare const __DEV__: boolean;

function createScene(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    console.log('🎬 Creating link circle grid scene with renderer size:', app.renderer.width, 'x', app.renderer.height);
    const container = createTaggedContainer('scene');

    // Get renderer dimensions for grid layout
    const rendererWidth = app.renderer.width;
    const rendererHeight = app.renderer.height;

    // ===== SCENE PARAMETERS =====
    // Grid configuration - easily adjustable variables
    const CIRCLE_SIZE = 17;           // Base radius of each circle
    const GAP_SIZE = 60;              // Gap between circles
    const CIRCLE_COLOR = 0xffffff;    // Color of the circles
    const UNLINK_THRESHOLD = 50;      // Distance threshold for unlinking
    const GRID_MARGIN = 50;           // Margin from container edges on all sides

    // Blank area configuration (as percentages of container width/height in decimal)
    const blankXStart = 0.5;
    const blankXEnd = 0.8;
    const blankYStart = 0.4;
    const blankYEnd = 0.8;

    // Mouse proximity modulation parameters
    const PROXIMITY_INFLUENCE_RADIUS = 200;  // Distance within which circles are affected
    const PROXIMITY_FALLOFF_STRENGTH = 0.8;  // How strong the falloff effect is (0-1)
    const PROXIMITY_SIZE_MULTIPLIER = 2.0;   // How much larger circles get at max proximity

    console.log('🎬 Mouse proximity modulation enabled:');
    console.log(`🎬   Influence radius: ${PROXIMITY_INFLUENCE_RADIUS}px`);
    console.log(`🎬   Falloff strength: ${PROXIMITY_FALLOFF_STRENGTH}`);
    console.log(`🎬   Size multiplier: ${PROXIMITY_SIZE_MULTIPLIER}x`);

    // Dynamic blur map parameters
    const blurCircleCount = 12;        // Number of blur circles
    const blurCircleSpeed = 7;         // Speed of blur animation
    const focusCircleSize = 80;        // Size of focus circle
    const blurCircleSize = 60;         // Size of blur circles (white)
    const blurCircleWiggleRange = 150; // How far blur circles wiggle from original position

    // Calculate grid dimensions with margin
    const totalCircleDiameter = CIRCLE_SIZE * 2;
    const spacing = totalCircleDiameter + GAP_SIZE;
    const availableWidth = rendererWidth - (GRID_MARGIN * 2);
    const availableHeight = rendererHeight - (GRID_MARGIN * 2);
    const cols = Math.floor(availableWidth / spacing) + 1;
    const rows = Math.floor(availableHeight / spacing) + 1;

    // Position grid with margin
    const gridWidth = (cols - 1) * spacing;
    const gridHeight = (rows - 1) * spacing;
    const startX = GRID_MARGIN + (availableWidth - gridWidth) / 2;
    const startY = GRID_MARGIN + (availableHeight - gridHeight) / 2;

    // Calculate blank area boundaries in pixels
    const blankXStartPx = rendererWidth * blankXStart;
    const blankXEndPx = rendererWidth * blankXEnd;
    const blankYStartPx = rendererHeight * blankYStart;
    const blankYEndPx = rendererHeight * blankYEnd;

    const totalPossibleCircles = cols * rows;
    console.log(`🎬 Creating grid: ${cols}x${rows} circles (${totalPossibleCircles} total possible)`);
    console.log(`🎬 Circle size: ${CIRCLE_SIZE}px, Gap: ${GAP_SIZE}px, Margin: ${GRID_MARGIN}px`);
    console.log(`🎬 Available space: ${availableWidth}x${availableHeight}px (with ${GRID_MARGIN}px margin)`);
    console.log(`🎬 Blank area: X(${blankXStartPx.toFixed(1)}-${blankXEndPx.toFixed(1)}px), Y(${blankYStartPx.toFixed(1)}-${blankYEndPx.toFixed(1)}px)`);

    // ===== CREATE GRID OF LINK CIRCLES =====
    const circles: LinkCircle[] = [];

    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            const x = startX + col * spacing;
            const y = startY + row * spacing;

            // Skip circle if any part of it overlaps the blank area rectangle.
            // Compute closest point on the blank rect to the circle center
            const closestX = Math.max(blankXStartPx, Math.min(x, blankXEndPx));
            const closestY = Math.max(blankYStartPx, Math.min(y, blankYEndPx));
            const dxRect = x - closestX;
            const dyRect = y - closestY;
            const distSq = dxRect * dxRect + dyRect * dyRect;
            const overlapsBlank = distSq <= (CIRCLE_SIZE * CIRCLE_SIZE);
            if (overlapsBlank) continue;

            // Create circle with unique ID for debugging
            const circle = new LinkCircle(
                x,
                y,
                CIRCLE_SIZE,
                CIRCLE_COLOR,
                UNLINK_THRESHOLD,
                `circle_${row}_${col}`
            );

            circles.push(circle);
            container.addChild(circle);
        }
    }

    console.log(`🎬 Created ${circles.length} circles (${totalPossibleCircles - circles.length} skipped due to blank area)`);

    // ===== CREATE MOVABLE LINK CIRCLE =====
    // Create a special circle that follows the mouse pointer
    const movableCircle = new LinkCircle(
        rendererWidth / 2,  // Start at center
        rendererHeight / 2,
        CIRCLE_SIZE * 1.2,  // Slightly larger than grid circles
        0xffffff,           // White color to match other circles
        UNLINK_THRESHOLD,
        'movable_circle'
    );

    // circles.push(movableCircle);
    container.addChild(movableCircle);

    // ===== CREATE DYNAMIC BLUR MAP =====
    const dynamicBlurMap: DynamicBlurMapInstance = createDynamicBlurMap({
        blurCircleCount,
        blurCircleSpeed,
        focusCircleSize,
        blurCircleSize,
        blurCircleWiggleRange,
        rendererWidth,
        rendererHeight
    });
    container.addChild(dynamicBlurMap.container);

    // ===== ANIMATION AND INTERACTION =====

    // Function to calculate proximity-based radius for a circle
    const calculateProximityRadius = (circle: LinkCircle, mouseX: number, mouseY: number): number => {
        const dx = circle.x - mouseX;
        const dy = circle.y - mouseY;
        const distance = Math.sqrt(dx * dx + dy * dy);

        // If outside influence radius, return base size
        if (distance >= PROXIMITY_INFLUENCE_RADIUS) {
            return CIRCLE_SIZE;
        }

        // Calculate normalized distance (0 = at mouse, 1 = at edge of influence)
        const normalizedDistance = distance / PROXIMITY_INFLUENCE_RADIUS;

        // Apply smooth falloff using power function for more natural curve
        const falloffFactor = Math.pow(normalizedDistance, PROXIMITY_FALLOFF_STRENGTH);

        // Interpolate between base size and max size
        const targetSize = CIRCLE_SIZE * PROXIMITY_SIZE_MULTIPLIER;
        const interpolatedSize = CIRCLE_SIZE + (targetSize - CIRCLE_SIZE) * (1 - falloffFactor);

        return interpolatedSize;
    };

    // Update function for linking animation
    const updateFrame = () => {
        const mouse = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);

        // Update movable circle position to follow mouse
        movableCircle.x = mouse.x;
        movableCircle.y = mouse.y;

        // Update dynamic blur map (focus position + wiggle animation)
        dynamicBlurMap.updateDynamicBlurMap(mouse.x, mouse.y);

        // Update circle sizes based on mouse proximity
        circles.forEach(circle => {
            const newRadius = calculateProximityRadius(circle, mouse.x, mouse.y);
            circle.setRadius(newRadius);
        });

        // Update linking between all circles
        lineLinkCircles(container, {
            waistWidth: 15,
            fillColor: 0xffffff,
            straightLinePercentage: 0.2,
            unlinkAnimateSeconds: 0.3,
            pulledIntensity: 35,
            pullDamping: 0.8,
            onlyLinkCircles: [movableCircle]
        });
    };

    // Store update functions on container for external access
    container.updateBlurMapPosition = updateFrame;

    // Animation stage handler - responds to animationStage changes
    container.updateAnimationStage = (stage: number) => {
        console.log('🎬 Animation stage changed to:', stage);

        // You can add different behaviors based on stage
        switch (stage) {
            case 1:
                // Stage 1: Normal grid
                break;
            case 2:
                // Stage 2: Maybe increase pull intensity
                break;
            case 3:
                // Stage 3: Maybe change colors or add effects
                break;
        }
    };

    // ===== INITIALIZATION =====

    // Set up initial position
    updateFrame();

    console.log('🎬 Link circle grid scene created with', container.children.length, 'children');
    return container;
}

// ===== SCENE CONFIGURATION =====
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
    useRive: false,           // No Rive animations for this scene
    usePixi: true,            // Enable Pixi for link circles
    riveOnTop: false,

    // Animation stage control
    animationStage: DEFAULT_SCENE_CONFIG.animationStage,

    // PIXI Application settings
    backgroundColor: 0x1a1a1a,  // Dark background to make white circles visible
    powerPreference: DEFAULT_SCENE_CONFIG.powerPreference,

    // Blob pass params (affects blur effect)
    blobBlurRadius: DEFAULT_SCENE_CONFIG.blobBlurRadius,
    blobBlurQuality: DEFAULT_SCENE_CONFIG.blobBlurQuality,
    blobMatteThreshold: DEFAULT_SCENE_CONFIG.blobMatteThreshold,
    blobMatteFeather: DEFAULT_SCENE_CONFIG.blobMatteFeather,
    blobDownscale: DEFAULT_SCENE_CONFIG.blobDownscale,

    // Wobble Pass Configuration
    wobbleStrengthPx: 0.7,
    wobbleScale: 0.12,
    wobbleFPS: 4,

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
    shadingCloudColors: DEFAULT_SCENE_CONFIG.shadingCloudColors,
    shadingCloudScale: DEFAULT_SCENE_CONFIG.shadingCloudScale,
    shadingCloudContrast: DEFAULT_SCENE_CONFIG.shadingCloudContrast,
    shadingCloudWarpStrength: DEFAULT_SCENE_CONFIG.shadingCloudWarpStrength,
    shadingCloudOctaves: DEFAULT_SCENE_CONFIG.shadingCloudOctaves,
    shadingCloudSpeed: DEFAULT_SCENE_CONFIG.shadingCloudSpeed,
    shadingCloudOffsetX: DEFAULT_SCENE_CONFIG.shadingCloudOffsetX,
    shadingCloudOffsetY: DEFAULT_SCENE_CONFIG.shadingCloudOffsetY,
    // BlurMap post processing params
    blurMapBlurRadius: 150,
    blurMapBlurQuality: DEFAULT_SCENE_CONFIG.blurMapBlurQuality,

    // Provide scene-level Pixi container factory
    createScenePixiContainer: createScene,
};

// ===== EXPORT FUNCTION =====
export function initPixiRiveScenes(): void {
    console.log('🎬 initPixiRiveScenes called for link circle grid');
    const nodes = document.querySelectorAll('[data-pixi-rive]');
    console.log(`🎬 Found ${nodes.length} nodes with data-pixi-rive`);
    nodes.forEach((node) => {
        if (!(node instanceof HTMLElement)) return;
        console.log('🎬 Mounting link circle grid scene to node:', node);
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
