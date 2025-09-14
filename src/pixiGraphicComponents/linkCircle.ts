import * as PIXI from 'pixi.js';
import { gsap } from 'gsap';

/**
 * LinkCircle: a circle that links to other LinkCircles on contact and unlinks beyond a threshold.
 * - Links form when edge-to-edge distance <= 0 (i.e., centers within sum of radii)
 * - Links break when edge-to-edge distance >= unlinkThreshold
 *
 * Notes:
 * - Edge distance = distance(centers) - (r1 + r2)
 */
export class LinkCircle extends PIXI.Graphics {
    public radius: number;
    public unlinkThreshold: number;
    public linked: Set<LinkCircle>;
    /**
     * Optional identifier for debugging.
     */
    public id?: string;

    constructor(radius: number, color: number = 0xffffff, unlinkThreshold: number = 20, id?: string) {
        super();
        this.radius = radius;
        this.unlinkThreshold = unlinkThreshold;
        this.linked = new Set<LinkCircle>();
        this.id = id;

        // Draw initial circle
        this.beginFill(color);
        this.drawCircle(0, 0, radius);
        this.endFill();

        // Tag to 'main' by default so it renders in primary pass
        (this as any).name = 'main';
    }

    /**
     * Update link state against another circle.
     * Creates a link when touching; removes link when edge distance exceeds unlinkThreshold.
     */
    public updateLinkWith(other: LinkCircle): void {
        if (other === this) return;

        const dx = other.x - this.x;
        const dy = other.y - this.y;
        const centerDistance = Math.sqrt(dx * dx + dy * dy);
        const sumRadii = this.radius + other.radius;
        const edgeDistance = centerDistance - sumRadii;

        const areLinked = this.linked.has(other);

        if (!areLinked) {
            // Link if touching or overlapping (edgeDistance <= 0)
            if (edgeDistance <= 0) {
                this.linked.add(other);
                other.linked.add(this);
            }
            return;
        }

        // Already linked: unlink if edges are separated beyond threshold
        if (edgeDistance >= this.unlinkThreshold) {
            this.linked.delete(other);
            other.linked.delete(this);
        }
    }
}

// Animation state for link widths (per linked pair)
type LinkWidthAnimationState = {
    currentWidth: number;
    tween?: gsap.core.Tween;
    completed: boolean;
    seenToken: number;
};

// Store animations as nested maps keyed by LinkCircle references (a -> b)
const linkWidthAnimations: Map<LinkCircle, Map<LinkCircle, LinkWidthAnimationState>> = new Map();
let linkAnimationFrameToken = 0;

/**
 * Collects all LinkCircle instances under a container (recursively).
 */
export function getLinkCirclesIn(container: PIXI.Container): LinkCircle[] {
    const results: LinkCircle[] = [];
    const visit = (node: PIXI.DisplayObject) => {
        if ((node as any).children && Array.isArray((node as any).children)) {
            for (const child of (node as any).children as PIXI.DisplayObject[]) visit(child);
        }
        if (node instanceof LinkCircle) results.push(node);
    };
    visit(container);
    return results;
}

/**
 * Updates linking state among all LinkCircles in a container.
 * Intended to be called each frame before drawing lines.
 */
export function updateLinks(container: PIXI.Container): void {
    const circles = getLinkCirclesIn(container);
    const count = circles.length;
    for (let i = 0; i < count; i++) {
        for (let j = i + 1; j < count; j++) {
            circles[i].updateLinkWith(circles[j]);
        }
    }
}

/**
 * Draws lines between all currently linked LinkCircles in the given container.
 * - Clears and reuses a provided PIXI.Graphics, or creates one if not provided.
 * - Lines are drawn between circle edge points along the center-to-center direction.
 * - The line graphics is tagged as 'main' for default rendering.
 * - Line width is dynamically calculated based on distance to threshold (0% = 0px, 100% = smaller circle diameter).
 */
export function lineLinkCircles(container: PIXI.Container, options?: {
    graphics?: PIXI.Graphics;
    lineColor?: number;
    lineAlpha?: number;
    lineWidth?: number;
    useDynamicWidth?: boolean;
}): PIXI.Graphics {
    const { graphics, lineColor = 0xffffff, lineAlpha = 1, lineWidth = 1, useDynamicWidth = true } = options || {};
    const lineGfx = graphics ?? new PIXI.Graphics();
    if (!(graphics)) {
        (lineGfx as any).name = 'main';
        container.addChild(lineGfx);
    }

    const circles = getLinkCirclesIn(container);
    lineGfx.clear();

    // To avoid drawing duplicates, only draw from circle to linked where index < otherIndex
    const indexByRef = new Map<LinkCircle, number>();
    circles.forEach((c, i) => indexByRef.set(c, i));

    // Bump token to mark which pairs are seen this frame
    linkAnimationFrameToken++;

    for (const a of circles) {
        const aIndex = indexByRef.get(a) ?? -1;
        for (const b of a.linked) {
            const bIndex = indexByRef.get(b) ?? -1;
            if (aIndex < 0 || bIndex < 0 || aIndex >= bIndex) continue;

            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 1e-6) continue;
            
            // Calculate dynamic target line width based on distance to threshold
            let targetLineWidth = lineWidth;
            if (useDynamicWidth) {
                const sumRadii = a.radius + b.radius;
                const edgeDistance = dist - sumRadii;
                const threshold = Math.max(a.unlinkThreshold, b.unlinkThreshold);
                // Linear closeness percentage (0 at threshold, 1 when touching)
                const linear = Math.max(0, Math.min(1, (threshold - edgeDistance) / threshold));
                // Ease-out curve (quadratic): fast to grow near touching, slow near threshold
                const eased = 1 - (1 - linear) * (1 - linear);
                const smallerRadius = Math.min(a.radius, b.radius);
                const maxWidth = smallerRadius * 2; // diameter
                targetLineWidth = eased * maxWidth;
            }

            // Look up/create animation state for this pair (aIndex < bIndex ensures single orientation)
            let inner = linkWidthAnimations.get(a);
            if (!inner) {
                inner = new Map<LinkCircle, LinkWidthAnimationState>();
                linkWidthAnimations.set(a, inner);
            }
            let state = inner.get(b);
            if (!state) {
                // New link detected for drawing: animate 0 -> target over 0.5s
                state = { currentWidth: 0, completed: false, seenToken: linkAnimationFrameToken };
                inner.set(b, state);
                state.tween = gsap.to(state, {
                    currentWidth: targetLineWidth,
                    duration: 0.5,
                    ease: 'power2.out',
                    onComplete: () => { state!.completed = true; state!.tween = undefined; }
                });
            } else {
                state.seenToken = linkAnimationFrameToken;
            }
            
            // Only draw if line width is greater than 0
            const widthToDraw = state.completed ? targetLineWidth : Math.min(state.currentWidth, targetLineWidth);
            if (widthToDraw > 0) {
                lineGfx.lineStyle(widthToDraw, lineColor, lineAlpha);
                
                // Draw line from center to center
                lineGfx.moveTo(a.x, a.y);
                lineGfx.lineTo(b.x, b.y);
            }
        }
    }

    // Prune animation states for pairs not seen this frame (unlinked or not processed)
    for (const [a, inner] of Array.from(linkWidthAnimations.entries())) {
        for (const [b, state] of Array.from(inner.entries())) {
            if (state.seenToken !== linkAnimationFrameToken) {
                if (state.tween) state.tween.kill();
                inner.delete(b);
            }
        }
        if (inner.size === 0) linkWidthAnimations.delete(a);
    }

    return lineGfx;
}


