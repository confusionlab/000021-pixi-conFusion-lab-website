import * as PIXI from 'pixi.js';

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
 */
export function lineLinkCircles(container: PIXI.Container, options?: {
    graphics?: PIXI.Graphics;
    lineColor?: number;
    lineAlpha?: number;
    lineWidth?: number;
}): PIXI.Graphics {
    const { graphics, lineColor = 0xffffff, lineAlpha = 1, lineWidth = 1 } = options || {};
    const lineGfx = graphics ?? new PIXI.Graphics();
    if (!(graphics)) {
        (lineGfx as any).name = 'main';
        container.addChild(lineGfx);
    }

    const circles = getLinkCirclesIn(container);
    lineGfx.clear();
    lineGfx.lineStyle(lineWidth, lineColor, lineAlpha);

    // To avoid drawing duplicates, only draw from circle to linked where index < otherIndex
    const indexByRef = new Map<LinkCircle, number>();
    circles.forEach((c, i) => indexByRef.set(c, i));

    for (const a of circles) {
        const aIndex = indexByRef.get(a) ?? -1;
        for (const b of a.linked) {
            const bIndex = indexByRef.get(b) ?? -1;
            if (aIndex < 0 || bIndex < 0 || aIndex >= bIndex) continue;

            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 1e-6) continue;
            const ux = dx / dist;
            const uy = dy / dist;
            const ax = a.x + ux * a.radius;
            const ay = a.y + uy * a.radius;
            const bx = b.x - ux * b.radius;
            const by = b.y - uy * b.radius;

            lineGfx.moveTo(ax, ay);
            lineGfx.lineTo(bx, by);
        }
    }

    return lineGfx;
}


