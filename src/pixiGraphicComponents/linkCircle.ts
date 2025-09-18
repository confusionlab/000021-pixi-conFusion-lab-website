import * as PIXI from 'pixi.js';
import { gsap } from 'gsap';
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
    /** Inner shape we can offset without changing the base position */
    public body: PIXI.Graphics;
    /** Color of the circle */
    public color: number;
    /**
     * Optional identifier for debugging.
     */
    public id?: string;
    /**
     * Whether this circle is interactive and can receive pointer events.
     */
    public interactive: boolean = false;

    constructor(x: number, y: number, radius: number, color: number = 0xffffff, unlinkThreshold: number = 20, id?: string) {
        super();
        this.x = x;
        this.y = y;
        this.radius = radius;
        this.color = color;
        this.unlinkThreshold = unlinkThreshold;
        this.linked = new Set<LinkCircle>();
        this.id = id;
        this.interactive = false;

        // Draw initial circle into inner body so we can offset visuals without changing base x/y
        this.body = new PIXI.Graphics();
        (this.body as any).name = 'main';
        this.addChild(this.body);
        this.body.beginFill(this.color);
        this.body.drawCircle(0, 0, radius);
        this.body.endFill();

        // Tag to 'main' by default so it renders in primary pass
        (this as any).name = 'main';

        // Set up interactive properties
        this.interactiveChildren = false;
        this.cursor = 'pointer';
    }

    /**
     * Update the radius of the circle and redraw it.
     */
    public setRadius(newRadius: number): void {
        this.radius = newRadius;
        // Clear and redraw the circle with new radius
        this.body.clear();
        this.body.beginFill(this.color);
        this.body.drawCircle(0, 0, newRadius);
        this.body.endFill();

        // Update hit area if interactive
        if (this.interactive) {
            this.updateHitArea();
        }
    }

    /**
     * Enable interactive mode for this LinkCircle.
     * This allows the circle to receive pointer events.
     */
    public enableInteractive(): void {
        this.interactive = true;
        this.updateHitArea();
    }

    /**
     * Disable interactive mode for this LinkCircle.
     * This prevents the circle from receiving pointer events.
     */
    public disableInteractive(): void {
        this.interactive = false;
        this.hitArea = null;
    }

    /**
     * Update the hit area to match the current circle radius.
     * This is called automatically when radius changes or interactive mode is enabled.
     */
    private updateHitArea(): void {
        if (this.interactive) {
            this.hitArea = new PIXI.Circle(0, 0, this.radius);
        }
    }

    /**
     * Update link state against another circle.
     * Creates a link when touching; removes link when edge distance exceeds unlinkThreshold.
     */
    public updateLinkWith(other: LinkCircle): void {
        if (other === this) return;

        // Use visual positions (base + body offset) for link calculations
        const thisVisualX = this.x + (this.body?.position.x ?? 0);
        const thisVisualY = this.y + (this.body?.position.y ?? 0);
        const otherVisualX = other.x + (other.body?.position.x ?? 0);
        const otherVisualY = other.y + (other.body?.position.y ?? 0);

        const dx = otherVisualX - thisVisualX;
        const dy = otherVisualY - thisVisualY;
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
 * Spatial hash for efficient neighbor finding
 * Divides space into a grid to only check nearby circles
 */
class SpatialHash {
    private grid: Map<string, LinkCircle[]> = new Map();
    private cellSize: number;

    constructor(cellSize: number = 100) {
        this.cellSize = cellSize;
    }

    /**
     * Clear the grid
     */
    clear(): void {
        this.grid.clear();
    }

    /**
     * Add a circle to the spatial hash
     */
    add(circle: LinkCircle): void {
        const key = this.getCellKey(circle.x, circle.y);
        if (!this.grid.has(key)) {
            this.grid.set(key, []);
        }
        this.grid.get(key)!.push(circle);
    }

    /**
     * Get all circles in nearby cells
     */
    getNearby(circle: LinkCircle, maxDistance: number = 200): LinkCircle[] {
        const nearby: LinkCircle[] = [];
        const maxRadius = circle.radius + maxDistance;

        // Check cells in a 3x3 grid around the circle's cell
        const cellX = Math.floor(circle.x / this.cellSize);
        const cellY = Math.floor(circle.y / this.cellSize);

        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                const key = `${cellX + dx},${cellY + dy}`;
                const cells = this.grid.get(key);
                if (cells) {
                    for (const other of cells) {
                        if (other !== circle) {
                            // Quick distance check to avoid expensive calculations
                            const dx_dist = other.x - circle.x;
                            const dy_dist = other.y - circle.y;
                            const distance = Math.sqrt(dx_dist * dx_dist + dy_dist * dy_dist);

                            if (distance <= maxRadius) {
                                nearby.push(other);
                            }
                        }
                    }
                }
            }
        }

        return nearby;
    }

    /**
     * Get cell key for coordinates
     */
    private getCellKey(x: number, y: number): string {
        const cellX = Math.floor(x / this.cellSize);
        const cellY = Math.floor(y / this.cellSize);
        return `${cellX},${cellY}`;
    }
}

/**
 * Updates linking state among LinkCircles using spatial partitioning.
 * Much more efficient than O(n²) brute force approach.
 * 
 * @param container - The container to search for LinkCircles
 * @param onlyLinkCircles - Optional array of LinkCircles that can be linked TO.
 *                         If undefined, all circles can link to all other circles.
 *                         If provided, circles can only link to circles in this array.
 */
export function updateLinks(container: PIXI.Container, onlyLinkCircles?: LinkCircle[]): void {
    const allCircles = getLinkCirclesIn(container);
    const linkTargets = onlyLinkCircles || allCircles;
    const count = allCircles.length;

    // For small numbers of circles, brute force is actually faster
    if (count <= 10) {
        // Use original O(n²) approach for small sets
        for (let i = 0; i < count; i++) {
            for (let j = 0; j < linkTargets.length; j++) {
                if (allCircles[i] !== linkTargets[j]) {
                    allCircles[i].updateLinkWith(linkTargets[j]);
                }
            }
        }
        return;
    }

    // Use spatial partitioning for larger sets
    const spatialHash = new SpatialHash(100); // 100px cell size

    // Add all circles to spatial hash
    spatialHash.clear();
    for (const circle of allCircles) {
        spatialHash.add(circle);
    }

    // Check each circle against nearby circles only
    for (const circle of allCircles) {
        const nearby = spatialHash.getNearby(circle, 200); // 200px max distance

        for (const other of nearby) {
            // Only check linking if the other circle is in our link targets
            if (linkTargets.includes(other) && circle !== other) {
                circle.updateLinkWith(other);
            }
        }
    }

    // Additionally, ensure unlinking is evaluated for any pairs that are already linked,
    // even if they moved out of spatial neighbor cells between frames
    for (const a of allCircles) {
        for (const b of a.linked) {
            // Evaluate unlink condition explicitly
            a.updateLinkWith(b);
        }
    }
}

// Stable IDs for circles across frames
const circleIdMap: WeakMap<LinkCircle, number> = new WeakMap();
let nextCircleId = 1;
function getCircleId(circle: LinkCircle): number {
    let id = circleIdMap.get(circle);
    if (!id) {
        id = nextCircleId++;
        circleIdMap.set(circle, id);
    }
    return id;
}

function makePairKey(a: LinkCircle, b: LinkCircle): string {
    const idA = getCircleId(a);
    const idB = getCircleId(b);
    return idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
}

type UnlinkAnim = {
    key: string;
    a: LinkCircle;
    b: LinkCircle;
    waistAtUnlink: { x: number; y: number };
    progress: { t: number };
    tween: gsap.core.Tween;
};

const previousLinkedPairKeys: Set<string> = new Set();
const activeUnlinkAnimations: UnlinkAnim[] = [];

// Momentum tracking for pull effects
const pullMomentum = new Map<LinkCircle, { vx: number; vy: number }>();

/**
 * Draws decay polygons between currently linked LinkCircles.
 * For each linked pair (a, b), draws two decay polygons: a -> waist and b -> waist.
 * - Waist lies along the line AB at t = ra / (ra + rb) from A towards B.
 * - Polygon width is provided as waistWidth (full vertical width).
 * - Subdivisions are fixed at 7.
 * - Polygons are tagged as 'main' and drawn above (appended as children).
 * - Previous decay polygons created by this function are removed on each call.
 * 
 * @param container - The container to draw polygons in and search for LinkCircles
 * @param options - Configuration options for the linking visualization
 * @param options.onlyLinkCircles - Optional array of LinkCircles that can be linked TO.
 *                                 If undefined, all circles can link to all other circles.
 *                                 If provided, circles can only link to circles in this array.
 */
export function lineLinkCircles(container: PIXI.Container, options?: {
    waistWidth?: number;
    fillColor?: number;
    straightLinePercentage?: number;
    unlinkAnimateSeconds?: number;
    pulledIntensity?: number;
    pullDamping?: number;
    onlyLinkCircles?: LinkCircle[];
}): void {
    const {
        waistWidth = 40,
        fillColor = 0xffffff,
        straightLinePercentage = 0.1,
        unlinkAnimateSeconds = 0.5,
        pulledIntensity = 70,
        pullDamping = 0.8,
        onlyLinkCircles,
    } = options || {};

    // Update linking state among LinkCircles first
    updateLinks(container, onlyLinkCircles);

    // Remove previously drawn decay polygons from prior calls
    const toRemove: PIXI.DisplayObject[] = [];
    for (const child of (container.children as PIXI.DisplayObject[])) {
        if ((child as any)._isDecayLinkPolygon === true) toRemove.push(child);
    }
    for (const child of toRemove) container.removeChild(child);

    const circles = getLinkCirclesIn(container);

    // Compute and apply accumulated pull offsets to circle bodies (visual-only)
    const pullByCircle = new Map<LinkCircle, { x: number; y: number }>();
    for (const a of circles) {
        let sumX = 0;
        let sumY = 0;
        for (const b of a.linked) {
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > 1e-6) {
                // Modulate pull by normalized edge distance: 0 at touching, 1 at unlink threshold
                const totalRadius = a.radius + b.radius;
                const edgeDistance = Math.max(0, dist - totalRadius);
                const threshold = Math.max(1e-6, Math.min(a.unlinkThreshold, b.unlinkThreshold));
                const modulation = Math.min(1, edgeDistance / threshold);

                sumX += (dx / dist) * modulation;
                sumY += (dy / dist) * modulation;
            }
        }

        // Determine target offset magnitude scaled by pulledIntensity
        const len = Math.sqrt(sumX * sumX + sumY * sumY);
        let targetX = 0, targetY = 0;
        if (pulledIntensity > 0 && len > 1e-6) {
            const nx = sumX / len;
            const ny = sumY / len;
            const mag = Math.min(1, len) * pulledIntensity; // clamp to [0, pulledIntensity]
            targetX = nx * mag;
            targetY = ny * mag;
        }

        // Apply momentum-based physics for smooth, inertial movement
        const body = a.body as PIXI.Graphics | undefined;
        const curX = body ? body.position.x : 0;
        const curY = body ? body.position.y : 0;

        // Get or initialize momentum for this circle
        let momentum = pullMomentum.get(a);
        if (!momentum) {
            momentum = { vx: 0, vy: 0 };
            pullMomentum.set(a, momentum);
        }

        // Apply force toward target (with damping)
        const forceX = (targetX - curX) * 0.1; // Force strength
        const forceY = (targetY - curY) * 0.1;

        // Update velocity with force and damping
        momentum.vx = (momentum.vx + forceX) * pullDamping;
        momentum.vy = (momentum.vy + forceY) * pullDamping;

        // Apply velocity to position
        const newX = curX + momentum.vx;
        const newY = curY + momentum.vy;
        if (body) body.position.set(newX, newY);

        pullByCircle.set(a, { x: newX, y: newY });
    }

    // To avoid duplicates, only draw for pairs where index < otherIndex
    const indexByRef = new Map<LinkCircle, number>();
    circles.forEach((c, i) => indexByRef.set(c, i));

    // Build current linked pair keys
    const currentLinkedPairKeys: Set<string> = new Set();
    for (const a of circles) {
        for (const b of a.linked) {
            if ((indexByRef.get(a) ?? -1) < (indexByRef.get(b) ?? -1)) {
                currentLinkedPairKeys.add(makePairKey(a, b));
            }
        }
    }

    // Cancel any running unlink animations for pairs that are linked again
    for (let i = activeUnlinkAnimations.length - 1; i >= 0; i--) {
        const anim = activeUnlinkAnimations[i];
        if (currentLinkedPairKeys.has(anim.key)) {
            anim.tween.kill();
            activeUnlinkAnimations.splice(i, 1);
        }
    }

    // Start unlink animations for pairs that were linked but are no longer linked
    if (unlinkAnimateSeconds > 0) {
        // Build quick lookup by id
        const idToCircle = new Map<number, LinkCircle>();
        for (const c of circles) idToCircle.set(getCircleId(c), c);

        for (const prevKey of previousLinkedPairKeys) {
            if (!currentLinkedPairKeys.has(prevKey)) {
                // Parse ids from key
                const [id1Str, id2Str] = prevKey.split('|');
                const a = idToCircle.get(Number(id1Str));
                const b = idToCircle.get(Number(id2Str));
                if (!a || !b) continue;

                // If an animation for this key already exists, skip
                if (activeUnlinkAnimations.some(u => u.key === prevKey)) continue;

                // Compute waist at unlink time based on VISUAL centers (include body offset)
                const aoffx = (a.body?.position.x ?? 0), aoffy = (a.body?.position.y ?? 0);
                const boffx = (b.body?.position.x ?? 0), boffy = (b.body?.position.y ?? 0);
                const ax = a.x + aoffx, ay = a.y + aoffy;
                const bx = b.x + boffx, by = b.y + boffy;
                const dx = bx - ax;
                const dy = by - ay;
                const ra = a.radius;
                const rb = b.radius;
                const ratio = ra / (ra + rb);
                const waistAtUnlink = { x: ax + dx * ratio, y: ay + dy * ratio };

                const progress = { t: 0 };
                const tween = gsap.to(progress, {
                    t: 1,
                    duration: unlinkAnimateSeconds,
                    ease: 'power2.out',
                    onComplete: () => {
                        // Remove when done
                        const idx = activeUnlinkAnimations.findIndex(u => u.key === prevKey);
                        if (idx >= 0) activeUnlinkAnimations.splice(idx, 1);
                    }
                });

                activeUnlinkAnimations.push({ key: prevKey, a, b, waistAtUnlink, progress, tween });
            }
        }
    }

    for (const a of circles) {
        const aIndex = indexByRef.get(a) ?? -1;
        for (const b of a.linked) {
            const bIndex = indexByRef.get(b) ?? -1;
            if (aIndex < 0 || bIndex < 0 || aIndex >= bIndex) continue;

            // Always use visual centers (base + body offset) for all geometry
            const ax = a.x + (a.body?.position.x ?? 0);
            const ay = a.y + (a.body?.position.y ?? 0);
            const bx = b.x + (b.body?.position.x ?? 0);
            const by = b.y + (b.body?.position.y ?? 0);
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

            // Calculate decay percentage waist positions for decay points
            // straightLinePercentage represents the straight line portion, so decay portion is 1 - straightLinePercentage
            const decayPercentage = 1 - straightLinePercentage;
            const waistDecayA = {
                x: ax + (waist.x - ax) * decayPercentage,
                y: ay + (waist.y - ay) * decayPercentage
            };
            const waistDecayB = {
                x: bx + (waist.x - bx) * decayPercentage,
                y: by + (waist.y - by) * decayPercentage
            };

            // Calculate dynamic waist width based on BASE distance to unlink threshold (ignore visual offsets)
            const baseDx = b.x - a.x;
            const baseDy = b.y - a.y;
            const baseDist = Math.sqrt(baseDx * baseDx + baseDy * baseDy);
            const edgeDistance = baseDist - totalRadius; // Current edge-to-edge distance (base)
            const unlinkThreshold = Math.max(1e-6, Math.min(a.unlinkThreshold, b.unlinkThreshold));
            const minWidth = waistWidth; // Minimum width at threshold
            const maxWidth = Math.min(ra, rb) * 1.5; // Maximum width when touching (smaller circle radius)

            // Linear interpolation: 0 at touching (edgeDistance = 0), 1 at threshold
            const progress = Math.min(Math.max(edgeDistance / unlinkThreshold, 0), 1);
            const dynamicWaistWidth = maxWidth + (minWidth - maxWidth) * progress;

            // A -> waist polygon
            try {
                const pointsA = getGlobalDecayPoints(
                    { x: ax, y: ay },
                    waistDecayA,
                    ra,
                    7,
                    dynamicWaistWidth
                );
                const polyA = createDecayPolygon(pointsA, fillColor);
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
                    waistDecayB,
                    rb,
                    7,
                    dynamicWaistWidth
                );
                const polyB = createDecayPolygon(pointsB, fillColor);
                (polyB as any).name = 'main';
                (polyB as any)._isDecayLinkPolygon = true;
                container.addChild(polyB);
            } catch (e) {
                // Skip if parameters are infeasible
                // console.warn('Skipping B->waist decay polygon due to infeasible parameters', e);
            }

            // Fill the gap between decay percentage waist positions with colored straight lines
            try {
                // Calculate perpendicular direction for line width
                const perpX = -dy / dist;
                const perpY = dx / dist;
                const halfWidth = dynamicWaistWidth * 0.5;

                // Create midpoint for splitting the line
                const midX = (waistDecayA.x + waistDecayB.x) * 0.5;
                const midY = (waistDecayA.y + waistDecayB.y) * 0.5;

                // Blue line for side A (from waistDecayA to midpoint)
                const linePolyA = new PIXI.Graphics();
                linePolyA.beginFill(0x0000ff); // Blue

                linePolyA.moveTo(waistDecayA.x + perpX * halfWidth, waistDecayA.y + perpY * halfWidth);
                linePolyA.lineTo(waistDecayA.x - perpX * halfWidth, waistDecayA.y - perpY * halfWidth);
                linePolyA.lineTo(midX - perpX * halfWidth, midY - perpY * halfWidth);
                linePolyA.lineTo(midX + perpX * halfWidth, midY + perpY * halfWidth);
                linePolyA.closePath();
                linePolyA.endFill();

                (linePolyA as any).name = 'main';
                (linePolyA as any)._isDecayLinkPolygon = true;
                container.addChild(linePolyA);

                // Purple line for side B (from midpoint to waistDecayB)
                const linePolyB = new PIXI.Graphics();
                linePolyB.beginFill(0x800080); // Purple

                linePolyB.moveTo(midX + perpX * halfWidth, midY + perpY * halfWidth);
                linePolyB.lineTo(midX - perpX * halfWidth, midY - perpY * halfWidth);
                linePolyB.lineTo(waistDecayB.x - perpX * halfWidth, waistDecayB.y - perpY * halfWidth);
                linePolyB.lineTo(waistDecayB.x + perpX * halfWidth, waistDecayB.y + perpY * halfWidth);
                linePolyB.closePath();
                linePolyB.endFill();

                (linePolyB as any).name = 'main';
                (linePolyB as any)._isDecayLinkPolygon = true;
                container.addChild(linePolyB);
            } catch (e) {
                // Skip if parameters are infeasible
                // console.warn('Skipping straight line due to infeasible parameters', e);
            }
        }
    }

    // Render any active unlink animations (draw each side collapsing towards its circle center)
    for (const anim of activeUnlinkAnimations) {
        const { a, b, waistAtUnlink, progress } = anim;
        const t = progress.t;
        // Interpolate waist towards each circle's center
        const aVisX = a.x + (a.body?.position.x ?? 0);
        const aVisY = a.y + (a.body?.position.y ?? 0);
        const bVisX = b.x + (b.body?.position.x ?? 0);
        const bVisY = b.y + (b.body?.position.y ?? 0);
        const waistToA = { x: waistAtUnlink.x + (aVisX - waistAtUnlink.x) * t, y: waistAtUnlink.y + (aVisY - waistAtUnlink.y) * t };
        const waistToB = { x: waistAtUnlink.x + (bVisX - waistAtUnlink.x) * t, y: waistAtUnlink.y + (bVisY - waistAtUnlink.y) * t };

        // Animate width from waistWidth back to radius of smaller circle
        const minWidth = Math.min(a.radius, b.radius);
        const animatedWidth = waistWidth + (minWidth - waistWidth) * t;

        // A side polygon
        try {
            const pointsA = getGlobalDecayPoints(
                { x: aVisX, y: aVisY },
                waistToA,
                a.radius,
                7,
                animatedWidth
            );
            const polyA = createDecayPolygon(pointsA, fillColor);
            (polyA as any).name = 'main';
            (polyA as any)._isDecayLinkPolygon = true;
            container.addChild(polyA);
        } catch { }

        // B side polygon
        try {
            const pointsB = getGlobalDecayPoints(
                { x: bVisX, y: bVisY },
                waistToB,
                b.radius,
                7,
                animatedWidth
            );
            const polyB = createDecayPolygon(pointsB, fillColor);
            (polyB as any).name = 'main';
            (polyB as any)._isDecayLinkPolygon = true;
            container.addChild(polyB);
        } catch { }
    }

    // Save current linked pairs for next frame
    previousLinkedPairKeys.clear();
    for (const k of currentLinkedPairKeys) previousLinkedPairKeys.add(k);
}


