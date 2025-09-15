import * as PIXI from 'pixi.js';
import { getGlobalDecayPoints, createDecayPolygon } from './decayCircle';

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
 * Draws decay polygons between all currently linked LinkCircles in the given container.
 * For each linked pair (a, b), draws two decay polygons: a -> waist and b -> waist.
 * - Waist lies along the line AB at t = ra / (ra + rb) from A towards B.
 * - Polygon width is provided as waistWidth (full vertical width).
 * - Subdivisions are fixed at 7.
 * - Polygons are tagged as 'main' and drawn above (appended as children).
 * - Previous decay polygons created by this function are removed on each call.
 */
export function lineLinkCircles(container: PIXI.Container, options?: {
    waistWidth?: number;
    fillColor?: number;
    fillAlpha?: number;
    strokeColor?: number;
    strokeWidth?: number;
    strokeAlpha?: number;
}): void {
    const {
        waistWidth = 40,
        fillColor = 0xffffff,
        fillAlpha = 1,
        strokeColor = 0x000000,
        strokeWidth = 0,
        strokeAlpha = 1,
    } = options || {};

    // Remove previously drawn decay polygons from prior calls
    const toRemove: PIXI.DisplayObject[] = [];
    for (const child of (container.children as PIXI.DisplayObject[])) {
        if ((child as any)._isDecayLinkPolygon === true) toRemove.push(child);
    }
    for (const child of toRemove) container.removeChild(child);

    const circles = getLinkCirclesIn(container);

    // To avoid duplicates, only draw for pairs where index < otherIndex
    const indexByRef = new Map<LinkCircle, number>();
    circles.forEach((c, i) => indexByRef.set(c, i));

    for (const a of circles) {
        const aIndex = indexByRef.get(a) ?? -1;
        for (const b of a.linked) {
            const bIndex = indexByRef.get(b) ?? -1;
            if (aIndex < 0 || bIndex < 0 || aIndex >= bIndex) continue;

            const ax = a.x, ay = a.y;
            const bx = b.x, by = b.y;
            const dx = bx - ax;
            const dy = by - ay;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 1e-6) continue;

            const ra = a.radius;
            const rb = b.radius;
            // Calculate waist position based on radius ratio
            // If ra = 100 and rb = 50, ratio is 2:1, so waist should be at 2/3 from A towards B
            const totalRadius = ra + rb;
            const ratio = ra / totalRadius; // This gives us the position from A towards B
            const waist = { 
                x: ax + dx * ratio, 
                y: ay + dy * ratio 
            };

            // Calculate 90% waist positions for decay points
            const waist90A = {
                x: ax + (waist.x - ax) * 0.9,
                y: ay + (waist.y - ay) * 0.9
            };
            const waist90B = {
                x: bx + (waist.x - bx) * 0.9,
                y: by + (waist.y - by) * 0.9
            };

            // Calculate dynamic waist width based on distance to unlink threshold
            const edgeDistance = dist - totalRadius; // Current edge-to-edge distance
            const unlinkThreshold = a.unlinkThreshold; // Use circle A's threshold
            const minWidth = Math.min(ra, rb); // Radius of smaller circle
            const maxWidth = waistWidth; // Maximum width at threshold
            
            // Linear interpolation: 0% at touching (edgeDistance = 0), 100% at threshold
            const progress = Math.min(Math.max(edgeDistance / unlinkThreshold, 0), 1);
            const dynamicWaistWidth = minWidth + (maxWidth - minWidth) * progress;

            // A -> waist polygon
            try {
                const pointsA = getGlobalDecayPoints(
                    { x: ax, y: ay },
                    waist90A,
                    ra,
                    7,
                    dynamicWaistWidth
                );
                const polyA = createDecayPolygon(pointsA, fillColor, fillAlpha, strokeColor, strokeWidth, strokeAlpha);
                (polyA as any).name = 'main';
                (polyA as any)._isDecayLinkPolygon = true;
                container.addChild(polyA);
            } catch (e) {
                // Skip if parameters are infeasible
                // console.warn('Skipping A->waist decay polygon due to infeasible parameters', e);
            }

            // B -> waist polygon
            try {
                const pointsB = getGlobalDecayPoints(
                    { x: bx, y: by },
                    waist90B,
                    rb,
                    7,
                    dynamicWaistWidth
                );
                const polyB = createDecayPolygon(pointsB, fillColor, fillAlpha, strokeColor, strokeWidth, strokeAlpha);
                (polyB as any).name = 'main';
                (polyB as any)._isDecayLinkPolygon = true;
                container.addChild(polyB);
            } catch (e) {
                // Skip if parameters are infeasible
                // console.warn('Skipping B->waist decay polygon due to infeasible parameters', e);
            }

            // Fill the gap between 90% waist positions with straight lines
            try {
                // Calculate perpendicular direction for line width
                const perpX = -dy / dist;
                const perpY = dx / dist;
                const halfWidth = dynamicWaistWidth * 0.5;

                // Create straight line polygon to fill the gap
                const linePoly = new PIXI.Graphics();
                linePoly.beginFill(fillColor, fillAlpha);
                if (strokeWidth > 0) {
                    linePoly.lineStyle(strokeWidth, strokeColor, strokeAlpha);
                }
                
                // Draw rectangle connecting the two 90% waist positions
                linePoly.moveTo(waist90A.x + perpX * halfWidth, waist90A.y + perpY * halfWidth);
                linePoly.lineTo(waist90A.x - perpX * halfWidth, waist90A.y - perpY * halfWidth);
                linePoly.lineTo(waist90B.x - perpX * halfWidth, waist90B.y - perpY * halfWidth);
                linePoly.lineTo(waist90B.x + perpX * halfWidth, waist90B.y + perpY * halfWidth);
                linePoly.closePath();
                linePoly.endFill();

                (linePoly as any).name = 'main';
                (linePoly as any)._isDecayLinkPolygon = true;
                container.addChild(linePoly);
            } catch (e) {
                // Skip if parameters are infeasible
                // console.warn('Skipping straight line due to infeasible parameters', e);
            }
        }
    }
}


