import * as PIXI from 'pixi.js';
import { createTaggedGraphics, createTaggedContainer, type SceneContainer } from '../rt/rtPixiGraphic';


export interface DynamicBlurMapConfig {
    blurCircleCount: number;
    blurCircleSpeed: number;
    focusCircleSize: number;
    blurCircleSize: number;
    blurCircleWiggleRange: number;
    blurCircleDistributionMarginFromScreen?: number;
    blurAnimationRange?: number;
    blurAnimationEase?: string;
    rendererWidth: number;
    rendererHeight: number;
}

export interface DynamicBlurMapInstance {
    container: SceneContainer;
    updateDynamicBlurMap: (focusX: number, focusY: number) => void;
    destroy: () => void;
    params: {
        blurCircleCount: number;
        blurCircleSpeed: number;
        focusCircleSize: number;
        blurCircleSize: number;
        blurCircleWiggleRange: number;
        blurCircleDistributionMarginFromScreen: number;
        blurAnimationRange: number;
        blurAnimationEase: string;
    };
}

// Continuous, smooth multi-octave noise (no discontinuities)
function smoothNoise(seed: number, t: number): number {
    const n1 = Math.sin((t * 0.7) + seed * 1.3);
    const n2 = Math.sin((t * 1.3) + seed * 2.1 + 1.234);
    const n3 = Math.sin((t * 2.7) + seed * 0.7 + 2.468);
    // Weighted sum, roughly normalized to [-1, 1]
    return (n1 + 0.5 * n2 + 0.25 * n3) / 1.75;
}

export function createDynamicBlurMap(config: DynamicBlurMapConfig): DynamicBlurMapInstance {
    const {
        blurCircleCount,
        blurCircleSpeed,
        focusCircleSize,
        blurCircleSize,
        blurCircleWiggleRange,
        blurCircleDistributionMarginFromScreen = 85,
        blurAnimationRange = 800,
        blurAnimationEase = "sine.inOut",
        rendererWidth,
        rendererHeight
    } = config;

    console.log('🎬 Creating dynamic blur map with', blurCircleCount, 'blur circles');

    // Create container for all blur map elements
    const container = createTaggedContainer('blurMap');

    // Create blur circles (white - causes blurring)
    const blurCircles: PIXI.Graphics[] = [];
    const blurBasePositions: { x: number; y: number }[] = [];
    const blurNoiseSeeds: { x: number; y: number }[] = [];

    for (let i = 0; i < blurCircleCount; i++) {
        // Generate evenly distributed positions across the entire screen
        const margin = blurCircleDistributionMarginFromScreen;
        const availableWidth = rendererWidth - 2 * margin;
        const availableHeight = rendererHeight - 2 * margin;

        // Use grid-like distribution with some randomness
        const cols = Math.ceil(Math.sqrt(blurCircleCount));
        const rows = Math.ceil(blurCircleCount / cols);
        const col = i % cols;
        const row = Math.floor(i / cols);

        // Calculate base position in grid
        const gridX = margin + (col / Math.max(1, cols - 1)) * availableWidth;
        const gridY = margin + (row / Math.max(1, rows - 1)) * availableHeight;

        // Add some randomness to avoid perfect grid alignment
        const randomOffsetX = (Math.random() - 0.5) * (availableWidth / cols * 0.3);
        const randomOffsetY = (Math.random() - 0.5) * (availableHeight / rows * 0.3);

        const baseX = Math.max(margin, Math.min(rendererWidth - margin, gridX + randomOffsetX));
        const baseY = Math.max(margin, Math.min(rendererHeight - margin, gridY + randomOffsetY));

        blurBasePositions.push({ x: baseX, y: baseY });
        // Create unique noise seeds for each circle
        blurNoiseSeeds.push({
            x: baseX * 0.013 + Math.random() * 10,
            y: baseY * 0.017 + Math.random() * 10
        });

        // Create blur circle (white)
        const blurCircle = createTaggedGraphics('blurMap');
        blurCircle.beginFill(0xffffff);
        blurCircle.drawCircle(0, 0, blurCircleSize);
        blurCircle.endFill();
        blurCircle.x = baseX;
        blurCircle.y = baseY;
        container.addChild(blurCircle);
        blurCircles.push(blurCircle);
    }

    // Create focus circle (black - causes focus/unblur)
    const focusCircle = createTaggedGraphics('blurMap');
    focusCircle.beginFill(0x000000);
    focusCircle.drawCircle(0, 0, focusCircleSize);
    focusCircle.endFill();
    focusCircle.x = rendererWidth / 2;
    focusCircle.y = rendererHeight / 2;
    container.addChild(focusCircle); // Add last to ensure it's on top

    // Combined update function for both wiggle animation and focus position
    const updateDynamicBlurMap = (focusX: number, focusY: number): void => {
        // Update focus circle position
        focusCircle.x = focusX;
        focusCircle.y = focusY;

        // Update blur circles with smooth math-based wiggle using internal timing
        const time = performance.now() * 0.001;
        const t = time * blurCircleSpeed * 0.1;
        blurCircles.forEach((circle, i) => {
            const basePos = blurBasePositions[i];
            const seed = blurNoiseSeeds[i];
            const nX = smoothNoise(seed.x, t);
            const nY = smoothNoise(seed.y, t + 10.0);
            const offsetX = nX * blurCircleWiggleRange;
            const offsetY = nY * blurCircleWiggleRange;
            circle.x = basePos.x + offsetX;
            circle.y = basePos.y + offsetY;
        });
    };

    // Destroy function to clean up animations
    const destroy = (): void => {
        // Remove from container
        container.removeChildren();
    };

    // Expose parameters for tweaking
    const params = {
        blurCircleCount,
        blurCircleSpeed,
        focusCircleSize,
        blurCircleSize,
        blurCircleWiggleRange,
        blurCircleDistributionMarginFromScreen,
        blurAnimationRange,
        blurAnimationEase
    };

    console.log('🎬 Dynamic blur map created with', container.children.length, 'children');

    return {
        container,
        updateDynamicBlurMap,
        destroy,
        params
    };
}
