import * as PIXI from 'pixi.js';
import { createTaggedGraphics, createTaggedContainer, type SceneContainer } from '../rt/rtPixiGraphic';
import { gsap } from 'gsap';

export interface DynamicBlurMapConfig {
    blurCircleCount: number;
    blurCircleSpeed: number;
    focusCircleSize: number;
    blurCircleRadius?: number;
    blurAnimationRange?: number;
    blurAnimationEase?: string;
    rendererWidth: number;
    rendererHeight: number;
}

export interface DynamicBlurMapInstance {
    container: SceneContainer;
    updateFocusPosition: (x: number, y: number) => void;
    destroy: () => void;
    params: {
        blurCircleCount: number;
        blurCircleSpeed: number;
        focusCircleSize: number;
        blurCircleRadius: number;
        blurAnimationRange: number;
        blurAnimationEase: string;
    };
}

export function createDynamicBlurMap(config: DynamicBlurMapConfig): DynamicBlurMapInstance {
    const {
        blurCircleCount,
        blurCircleSpeed,
        focusCircleSize,
        blurCircleRadius = 85,
        blurAnimationRange = 200,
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

    for (let i = 0; i < blurCircleCount; i++) {
        // Generate evenly distributed positions across the entire screen
        const margin = blurCircleRadius;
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

        // Create blur circle (white)
        const blurCircle = createTaggedGraphics('blurMap');
        blurCircle.beginFill(0xffffff);
        blurCircle.drawCircle(0, 0, blurCircleRadius);
        blurCircle.endFill();
        blurCircle.x = baseX;
        blurCircle.y = baseY;
        container.addChild(blurCircle);
        blurCircles.push(blurCircle);

        // Create smooth wiggly animation for this circle
        const animateBlur = () => {
            const basePos = blurBasePositions[i];
            const randomOffsetX = (Math.random() - 0.5) * blurAnimationRange;
            const randomOffsetY = (Math.random() - 0.5) * blurAnimationRange;
            const targetX = basePos.x + randomOffsetX;
            const targetY = basePos.y + randomOffsetY;

            gsap.to(blurCircle, {
                x: targetX,
                y: targetY,
                duration: (2 + Math.random() * 3) / blurCircleSpeed, // Speed affects duration
                ease: blurAnimationEase,
                onComplete: animateBlur // Loop the animation
            });
        };

        // Start the blur animation with a random delay
        gsap.delayedCall(Math.random() * 2, animateBlur);
    }

    // Create focus circle (black - causes focus/unblur)
    const focusCircle = createTaggedGraphics('blurMap');
    focusCircle.beginFill(0x000000);
    focusCircle.drawCircle(0, 0, focusCircleSize);
    focusCircle.endFill();
    focusCircle.x = rendererWidth / 2;
    focusCircle.y = rendererHeight / 2;
    container.addChild(focusCircle); // Add last to ensure it's on top

    // Update function for focus circle position
    const updateFocusPosition = (x: number, y: number): void => {
        focusCircle.x = x;
        focusCircle.y = y;
    };

    // Destroy function to clean up animations
    const destroy = (): void => {
        // Kill all GSAP animations
        blurCircles.forEach(circle => {
            gsap.killTweensOf(circle);
        });
        gsap.killTweensOf(focusCircle);

        // Remove from container
        container.removeChildren();
    };

    // Expose parameters for tweaking
    const params = {
        blurCircleCount,
        blurCircleSpeed,
        focusCircleSize,
        blurCircleRadius,
        blurAnimationRange,
        blurAnimationEase
    };

    console.log('🎬 Dynamic blur map created with', container.children.length, 'children');

    return {
        container,
        updateFocusPosition,
        destroy,
        params
    };
}
