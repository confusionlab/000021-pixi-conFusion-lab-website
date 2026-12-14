import * as PIXI from 'pixi.js';
import { gsap } from 'gsap';
import { getGlobalDecayPoints, createDecayPolygon } from './decayCircle';
import { createTaggedGraphics } from '../rt/rtPixiGraphic';

/**
 * LinkCircle: a circle that links to other LinkCircles on contact and unlinks beyond a threshold.
 * - Links form when edge-to-edge distance <= 0 (i.e., centers within sum of radii)
 * - Links break when edge-to-edge distance >= unlinkThreshold
 *
 * Notes:
 * - Edge distance = distance(centers) - (r1 + r2)
 */
/**
 * Optional physics configuration for LinkCircle.
 * When provided, the circle will follow linked circles with momentum-based physics.
 */
export interface LinkCirclePhysicsConfig {
    /** How much the circle follows toward linked circles when linked (0 = none, 1 = full follow) */
    followStrength?: number;
    /** Maximum distance the circle can move from its anchor position */
    maxOffset?: number;
    /** How quickly the circle accelerates towards target position */
    acceleration?: number;
    /** Velocity damping factor (0-1, closer to 1 = less damping) */
    damping?: number;
    /** Force strength for returning to anchor when not linked */
    returnForce?: number;
    /** Damping when returning to anchor */
    returnDamping?: number;
}

/**
 * Optional floating configuration for LinkCircle.
 * When provided, the circle will gently drift around its base anchor position.
 */
export interface LinkCircleFloatingConfig {
    /** Maximum distance to drift from base anchor (in pixels) */
    radius?: number;
    /** Speed multiplier for floating motion (0.01-0.1 recommended) */
    speed?: number;
    /** Smoothness factor (higher = smoother, 10-100 recommended) */
    smoothness?: number;
    /** How often to change target position (in seconds, 2-4 recommended) */
    changeInterval?: number;
    /** Whether floating is currently paused (e.g., when hovered) */
    paused?: boolean;
}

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
    /**
     * Shading circle radius percentage (0.0-1.0) of the main circle's radius.
     */
    public shadingCircleRadiusPercentage: number = 0;
    /**
     * Color of the shading circle.
     */
    public shadingColor: number = 0x000000;
    /**
     * Reference to the shading circle graphics object.
     */
    public shadingCircle?: PIXI.Graphics;
    /**
     * Optional limit on how many circles can be linked simultaneously.
     * When limit is reached and a new link is attempted, the oldest link is removed.
     * Default: undefined (unlimited links)
     */
    public maxSimultaneousLinks?: number;
    
    // Physics properties
    /** Optional physics configuration */
    public physicsConfig?: LinkCirclePhysicsConfig;
    /** Base anchor position (the stable, deterministic coordinate set by user) */
    private baseAnchorX: number = 0;
    private baseAnchorY: number = 0;
    /** Physics velocity for momentum */
    private velocityX: number = 0;
    private velocityY: number = 0;
    
    // Floating properties
    /** Optional floating configuration */
    public floatingConfig?: LinkCircleFloatingConfig;
    /** Floating state - current target offset from base anchor */
    private floatingTargetX: number = 0;
    private floatingTargetY: number = 0;
    /** Floating state - current actual offset (smoothed) */
    private floatingCurrentX: number = 0;
    private floatingCurrentY: number = 0;
    /** Floating state - velocity for smooth motion */
    private floatingVelocityX: number = 0;
    private floatingVelocityY: number = 0;
    /** Floating state - timer until next target change */
    private floatingChangeTimer: number = 0;

    // Hit area hysteresis support
    /** Extra pixels added to hitArea radius (useful during hover hysteresis) */
    public hitAreaExtraRadius: number = 0;

    constructor(x: number, y: number, radius: number, color: number = 0xffffff, unlinkThreshold: number = 20, id?: string, physicsConfig?: LinkCirclePhysicsConfig, floatingConfig?: LinkCircleFloatingConfig) {
        super();
        this.x = x;
        this.y = y;
        this.baseAnchorX = x;
        this.baseAnchorY = y;
        this.radius = radius;
        this.color = color;
        this.unlinkThreshold = unlinkThreshold;
        this.linked = new Set<LinkCircle>();
        this.id = id;
        this.interactive = false;
        this.physicsConfig = physicsConfig;
        this.floatingConfig = floatingConfig;

        // Initialize floating state with random starting values
        if (floatingConfig) {
            const radius = floatingConfig.radius ?? 30;
            const angle = Math.random() * Math.PI * 2;
            const distance = Math.random() * radius;
            this.floatingTargetX = Math.cos(angle) * distance;
            this.floatingTargetY = Math.sin(angle) * distance;
            this.floatingChangeTimer = Math.random() * (floatingConfig.changeInterval ?? 3);
        }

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

        // Update shading circle if it exists (it's now part of the body)
        this.updateShadingCircle();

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
            const cx = this.body ? this.body.position.x : 0;
            const cy = this.body ? this.body.position.y : 0;
            const effectiveRadius = this.radius + (this.hitAreaExtraRadius || 0);
            this.hitArea = new PIXI.Circle(cx, cy, effectiveRadius);
        }
    }

    /**
     * Add a shading circle to this LinkCircle.
     * @param shadingCircleRadiusPercentage - The radius of the shading circle as a decimal percentage (0.0-1.0) of the main circle's radius
     * @param color - The color of the shading circle
     */
    public addShading(shadingCircleRadiusPercentage: number, color: number): void {
        // Store parameters as public properties
        this.shadingCircleRadiusPercentage = shadingCircleRadiusPercentage;
        this.shadingColor = color;

        // Remove existing shading circle if it exists
        if (this.shadingCircle) {
            this.body.removeChild(this.shadingCircle);
        }

        // Create new shading circle
        this.shadingCircle = createTaggedGraphics('shading');
        const shadingRadius = this.radius * shadingCircleRadiusPercentage;

        this.shadingCircle.beginFill(color);
        this.shadingCircle.drawCircle(0, 0, shadingRadius);
        this.shadingCircle.endFill();

        // Add to body instead of main container
        this.body.addChild(this.shadingCircle);
    }

    /**
     * Update the shading circle parameters and redraw it.
     * @param shadingCircleRadiusPercentage - The new radius percentage as decimal (0.0-1.0) (optional)
     * @param color - The new color (optional)
     */
    public updateShadingParameters(shadingCircleRadiusPercentage?: number, color?: number): void {
        if (shadingCircleRadiusPercentage !== undefined) {
            this.shadingCircleRadiusPercentage = shadingCircleRadiusPercentage;
        }
        if (color !== undefined) {
            this.shadingColor = color;
        }
        this.updateShadingCircle();
    }

    /**
     * Update the shading circle to match current parameters and radius.
     */
    private updateShadingCircle(): void {
        if (!this.shadingCircle) return;

        const shadingRadius = this.radius * this.shadingCircleRadiusPercentage;

        this.shadingCircle.clear();
        this.shadingCircle.beginFill(this.shadingColor);
        this.shadingCircle.drawCircle(0, 0, shadingRadius);
        this.shadingCircle.endFill();
    }

    /**
     * Update link state against another circle.
     * Creates a link when touching; removes link when edge distance exceeds unlinkThreshold.
     */
    public updateLinkWith(other: LinkCircle): void {
        if (other === this) return;

        // Use GLOBAL visual centers and GLOBAL-scaled radii for link calculations
        const thisGlobal = getGlobalVisualCenter(this);
        const otherGlobal = getGlobalVisualCenter(other);

        const dx = otherGlobal.x - thisGlobal.x;
        const dy = otherGlobal.y - thisGlobal.y;
        const centerDistance = Math.sqrt(dx * dx + dy * dy);

        const thisRadiusGlobal = getAverageGlobalScale(this) * this.radius;
        const otherRadiusGlobal = getAverageGlobalScale(other) * other.radius;
        const sumRadii = thisRadiusGlobal + otherRadiusGlobal;
        const edgeDistance = centerDistance - sumRadii;

        const areLinked = this.linked.has(other);

        if (!areLinked) {
            // Link if touching or overlapping (edgeDistance <= 0)
            if (edgeDistance <= 0) {
                // Check maxSimultaneousLinks limit before adding new link
                if (this.maxSimultaneousLinks !== undefined && this.linked.size >= this.maxSimultaneousLinks) {
                    // At limit - remove the oldest (first) link
                    const oldestLink = Array.from(this.linked)[0];
                    if (oldestLink) {
                        this.linked.delete(oldestLink);
                        oldestLink.linked.delete(this);
                    }
                }
                
                // Also check the other circle's limit
                if (other.maxSimultaneousLinks !== undefined && other.linked.size >= other.maxSimultaneousLinks) {
                    // At limit - remove the oldest (first) link
                    const oldestLink = Array.from(other.linked)[0];
                    if (oldestLink) {
                        other.linked.delete(oldestLink);
                        oldestLink.linked.delete(other);
                    }
                }
                
                this.linked.add(other);
                other.linked.add(this);
            }
            return;
        }

        // Already linked: unlink if edges are separated beyond threshold (scaled to global)
        const unlinkThresholdGlobal = getAverageGlobalScale(this) * this.unlinkThreshold;
        if (edgeDistance >= unlinkThresholdGlobal) {
            this.linked.delete(other);
            other.linked.delete(this);
        }
    }

    /**
     * Update floating simulation for this circle.
     * Call this every frame for circles with floating enabled.
     * This creates gentle drift around the base anchor position.
     * @param deltaTime - Time elapsed since last frame (in seconds, default: 0.016 for 60fps)
     */
    public updateFloating(deltaTime: number = 0.016): void {
        // Skip if no floating config or if paused
        if (!this.floatingConfig || this.floatingConfig.paused) return;

        // Default floating parameters
        const radius = this.floatingConfig.radius ?? 30;
        const speed = this.floatingConfig.speed ?? 0.02;
        const smoothness = this.floatingConfig.smoothness ?? 50;
        const changeInterval = this.floatingConfig.changeInterval ?? 3;

        // Update timer and pick new random target when timer expires
        this.floatingChangeTimer -= deltaTime;
        if (this.floatingChangeTimer <= 0) {
            // Pick a new random target within the floating radius
            const angle = Math.random() * Math.PI * 2;
            const distance = Math.random() * radius;
            
            this.floatingTargetX = Math.cos(angle) * distance;
            this.floatingTargetY = Math.sin(angle) * distance;
            
            // Reset timer with some randomness
            this.floatingChangeTimer = changeInterval + (Math.random() - 0.5);
        }

        // Calculate force toward target (spring physics)
        const dx = this.floatingTargetX - this.floatingCurrentX;
        const dy = this.floatingTargetY - this.floatingCurrentY;

        // Apply spring force with smoothness factor
        const springForce = speed / smoothness;
        this.floatingVelocityX += dx * springForce;
        this.floatingVelocityY += dy * springForce;

        // Apply damping (higher smoothness = more damping = smoother motion)
        const damping = 1.0 - (0.1 / smoothness);
        this.floatingVelocityX *= damping;
        this.floatingVelocityY *= damping;

        // Update current position with velocity
        this.floatingCurrentX += this.floatingVelocityX;
        this.floatingCurrentY += this.floatingVelocityY;

        // Keep hit area centered with visual body offset
        this.updateHitArea();
    }

    /**
     * Update physics simulation for this circle.
     * Call this every frame for circles with physics enabled.
     * Physics affects movement relative to the current anchor (base anchor + floating offset).
     * @param mouseX - Optional mouse X position for follow behavior
     * @param mouseY - Optional mouse Y position for follow behavior
     * @param options - Optional configuration for physics behavior
     * @param options.skipReturnToAnchor - If true, skips return-to-anchor when not linked (useful for hover states)
     */
    public updatePhysics(mouseX?: number, mouseY?: number, options?: { skipReturnToAnchor?: boolean }): void {
        // Skip if no physics config
        if (!this.physicsConfig) return;

        // Default physics parameters
        const followStrength = this.physicsConfig.followStrength ?? 0.15;
        const maxOffset = this.physicsConfig.maxOffset ?? 60;
        const acceleration = this.physicsConfig.acceleration ?? 0.08;
        const damping = this.physicsConfig.damping ?? 0.85;
        const returnForce = this.physicsConfig.returnForce ?? 0.05;
        const returnDamping = this.physicsConfig.returnDamping ?? 0.9;

        // Current anchor is base anchor + floating offset
        const currentAnchorX = this.baseAnchorX + this.floatingCurrentX;
        const currentAnchorY = this.baseAnchorY + this.floatingCurrentY;

        const isLinked = this.linked.size > 0;

        if (isLinked && mouseX !== undefined && mouseY !== undefined) {
            // Calculate target offset from current anchor to mouse
            const targetOffsetX = (mouseX - currentAnchorX) * followStrength;
            const targetOffsetY = (mouseY - currentAnchorY) * followStrength;

            // Clamp the target offset to maximum distance
            const targetOffsetDistance = Math.sqrt(targetOffsetX * targetOffsetX + targetOffsetY * targetOffsetY);
            let clampedTargetX, clampedTargetY;
            if (targetOffsetDistance > maxOffset) {
                const scale = maxOffset / targetOffsetDistance;
                clampedTargetX = currentAnchorX + targetOffsetX * scale;
                clampedTargetY = currentAnchorY + targetOffsetY * scale;
            } else {
                clampedTargetX = currentAnchorX + targetOffsetX;
                clampedTargetY = currentAnchorY + targetOffsetY;
            }

            // Calculate force towards target position (spring-like)
            const forceX = (clampedTargetX - this.x) * acceleration;
            const forceY = (clampedTargetY - this.y) * acceleration;

            // Apply force to velocity (acceleration)
            this.velocityX += forceX;
            this.velocityY += forceY;

            // Apply damping to velocity (friction)
            this.velocityX *= damping;
            this.velocityY *= damping;

            // Apply velocity to position
            this.x += this.velocityX;
            this.y += this.velocityY;
        } else if (!options?.skipReturnToAnchor) {
            // When not linked, smoothly return to current anchor with physics (unless skipReturnToAnchor is true)
            const returnForceX = (currentAnchorX - this.x) * returnForce;
            const returnForceY = (currentAnchorY - this.y) * returnForce;

            this.velocityX += returnForceX;
            this.velocityY += returnForceY;

            // Apply damping
            this.velocityX *= returnDamping;
            this.velocityY *= returnDamping;

            this.x += this.velocityX;
            this.y += this.velocityY;
        }

        // Keep hit area centered with visual body offset each frame
        this.updateHitArea();
    }

    /**
     * Set the base anchor position (the stable, deterministic position).
     * This is the position the circle floats around and returns to when not linked.
     * @param resetVelocity - If true, resets physics velocity to zero
     * @param resetFloating - If true, resets floating state to current position (prevents snap)
     */
    public setAnchor(x: number, y: number, resetVelocity: boolean = false, resetFloating: boolean = false): void {
        this.baseAnchorX = x;
        this.baseAnchorY = y;
        
        if (resetVelocity) {
            this.velocityX = 0;
            this.velocityY = 0;
        }
        
        if (resetFloating && this.floatingConfig) {
            // Sync floating to current position relative to new anchor
            this.floatingCurrentX = this.x - x;
            this.floatingCurrentY = this.y - y;
            this.floatingVelocityX = 0;
            this.floatingVelocityY = 0;
        }
    }

    /**
     * Get the base anchor position (stable, deterministic coordinate).
     */
    public getAnchor(): { x: number; y: number } {
        return { x: this.baseAnchorX, y: this.baseAnchorY };
    }
    
    /**
     * Get the current anchor position (base anchor + floating offset).
     * This is where physics thinks the "home" position is.
     */
    public getCurrentAnchor(): { x: number; y: number } {
        return { 
            x: this.baseAnchorX + this.floatingCurrentX, 
            y: this.baseAnchorY + this.floatingCurrentY 
        };
    }
    
    /**
     * Get the final visual position (includes both position and body offset from pulling).
     * This is where the circle actually appears on screen.
     */
    public getVisualPosition(): { x: number; y: number } {
        return { 
            x: this.x + this.body.x, 
            y: this.y + this.body.y 
        };
    }
    
    /**
     * Pause or resume floating animation.
     * Useful when hovering or during other interactions.
     */
    public setFloatingPaused(paused: boolean): void {
        if (this.floatingConfig) {
            this.floatingConfig.paused = paused;
        }
    }
    
    /**
     * Reset floating state to current position (prevents snap when resuming).
     * Call this before resuming floating after a pause.
     */
    public syncFloatingToCurrent(): void {
        if (!this.floatingConfig) return;
        const anchor = this.getAnchor();
        this.floatingCurrentX = this.x - anchor.x;
        this.floatingCurrentY = this.y - anchor.y;
        this.floatingVelocityX = 0;
        this.floatingVelocityY = 0;
    }

    /**
     * Set extra radius added to hit area for hysteresis; call with 0 to reset.
     */
    public setHitAreaExtraRadius(extra: number): void {
        this.hitAreaExtraRadius = Math.max(0, extra);
        this.updateHitArea();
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
        const pos = getGlobalVisualCenter(circle);
        const key = this.getCellKey(pos.x, pos.y);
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
        const maxRadius = (getAverageGlobalScale(circle) * circle.radius) + maxDistance;

        // Check cells in a 3x3 grid around the circle's cell
        const gp = getGlobalVisualCenter(circle);
        const cellX = Math.floor(gp.x / this.cellSize);
        const cellY = Math.floor(gp.y / this.cellSize);

        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                const key = `${cellX + dx},${cellY + dy}`;
                const cells = this.grid.get(key);
                if (cells) {
                    for (const other of cells) {
                        if (other !== circle) {
                            // Quick distance check to avoid expensive calculations
                            const og = getGlobalVisualCenter(other);
                            const dx_dist = og.x - gp.x;
                            const dy_dist = og.y - gp.y;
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
 * @param options.minWidthReachThreshold - Optional threshold for when the link reaches minimum width.
 *                                        If provided, overrides the default behavior where min width
 *                                        is reached at 100% of the unlink threshold.
 */
export function lineLinkCircles(container: PIXI.Container, options?: {
    waistWidth?: number;
    fillColor?: number;
    straightLinePercentage?: number;
    unlinkAnimateSeconds?: number;
    pulledIntensity?: number;
    pullDamping?: number;
    onlyLinkCircles?: LinkCircle[];
    minWidthReachThreshold?: number;
}): void {
    const {
        waistWidth = 40,
        fillColor = 0xffffff,
        straightLinePercentage = 0.1,
        unlinkAnimateSeconds = 0.5,
        pulledIntensity = 70,
        pullDamping = 0.8,
        onlyLinkCircles,
        minWidthReachThreshold,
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
            const aBase = getGlobalBaseCenter(a);
            const bBase = getGlobalBaseCenter(b);
            const dx = bBase.x - aBase.x;
            const dy = bBase.y - aBase.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > 1e-6) {
                // Modulate pull by normalized edge distance: 0 at touching, 1 at unlink threshold
                const raG = getAverageGlobalScale(a) * a.radius;
                const rbG = getAverageGlobalScale(b) * b.radius;
                const totalRadius = raG + rbG;
                const edgeDistance = Math.max(0, dist - totalRadius);
                const threshold = Math.max(1e-6, Math.min(
                    getAverageGlobalScale(a) * a.unlinkThreshold,
                    getAverageGlobalScale(b) * b.unlinkThreshold
                ));
                const modulation = Math.min(1, edgeDistance / threshold);

                sumX += (dx / dist) * modulation;
                sumY += (dy / dist) * modulation;
            }
        }

        // Determine target offset magnitude scaled by pulledIntensity (in WORLD space),
        // then convert to LOCAL space of the circle to apply to body.position
        const len = Math.sqrt(sumX * sumX + sumY * sumY);
        let targetX = 0, targetY = 0;
        if (pulledIntensity > 0 && len > 1e-6) {
            const nx = sumX / len;
            const ny = sumY / len;
            const mag = Math.min(1, len) * pulledIntensity; // clamp to [0, pulledIntensity]

            const worldDX = nx * mag;
            const worldDY = ny * mag;
            const aBaseWorld = getGlobalBaseCenter(a);
            const targetWorldPoint = new PIXI.Point(aBaseWorld.x + worldDX, aBaseWorld.y + worldDY);
            const targetLocalPoint = a.toLocal(targetWorldPoint);
            targetX = targetLocalPoint.x;
            targetY = targetLocalPoint.y;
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

                // Compute waist at unlink time based on GLOBAL visual centers and GLOBAL-scaled radii
                const aVis = getGlobalVisualCenter(a);
                const bVis = getGlobalVisualCenter(b);
                const ax = aVis.x, ay = aVis.y;
                const bx = bVis.x, by = bVis.y;
                const dx = bx - ax;
                const dy = by - ay;
                const ra = getAverageGlobalScale(a) * a.radius;
                const rb = getAverageGlobalScale(b) * b.radius;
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

            // Always use GLOBAL visual centers for all geometry
            const aVis = getGlobalVisualCenter(a);
            const bVis = getGlobalVisualCenter(b);
            const ax = aVis.x;
            const ay = aVis.y;
            const bx = bVis.x;
            const by = bVis.y;
            const dx = bx - ax;
            const dy = by - ay;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 1e-6) continue;

            const ra = getAverageGlobalScale(a) * a.radius;
            const rb = getAverageGlobalScale(b) * b.radius;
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

            // Calculate dynamic waist width based on BASE GLOBAL distance to unlink threshold (ignore visual offsets)
            const aBase = getGlobalBaseCenter(a);
            const bBase = getGlobalBaseCenter(b);
            const baseDx = bBase.x - aBase.x;
            const baseDy = bBase.y - aBase.y;
            const baseDist = Math.sqrt(baseDx * baseDx + baseDy * baseDy);
            const edgeDistance = baseDist - totalRadius; // Current edge-to-edge distance (base)
            const unlinkThreshold = Math.max(1e-6, Math.min(
                getAverageGlobalScale(a) * a.unlinkThreshold,
                getAverageGlobalScale(b) * b.unlinkThreshold
            ));
            const minWidth = waistWidth; // Minimum width at threshold (already in world px)
            const maxWidth = Math.min(ra, rb) * 1.5; // Maximum width when touching (smaller circle radius)

            // Use minWidthReachThreshold if provided, otherwise use unlinkThreshold
            const widthInterpolationThreshold = minWidthReachThreshold !== undefined
                ? Math.max(1e-6, minWidthReachThreshold)
                : unlinkThreshold;

            // Linear interpolation: 0 at touching (edgeDistance = 0), 1 at threshold
            const progress = Math.min(Math.max(edgeDistance / widthInterpolationThreshold, 0), 1);
            const dynamicWaistWidth = maxWidth + (minWidth - maxWidth) * progress;

            // Helper: convert global points to container-local before drawing
            function mapPointsToLocal(points: { x: number; y: number }[]): { x: number; y: number }[] {
                return points.map(p => {
                    const lp = container.toLocal(new PIXI.Point(p.x, p.y));
                    return { x: lp.x, y: lp.y };
                });
            }

            // A -> waist polygon (compute in GLOBAL, convert to LOCAL for drawing)
            try {
                const pointsAWorld = getGlobalDecayPoints(
                    { x: ax, y: ay },
                    waistDecayA,
                    ra,
                    7,
                    dynamicWaistWidth
                );
                const pointsALocal = mapPointsToLocal(pointsAWorld);
                const polyA = createDecayPolygon(pointsALocal, fillColor);
                (polyA as any).name = 'main';
                (polyA as any)._isDecayLinkPolygon = true;
                container.addChild(polyA);
            } catch (e) {
                // Skip if parameters are infeasible
                // console.warn('Skipping A->waist decay polygon due to infeasible parameters', e);
            }

            // B -> waist polygon (compute in GLOBAL, convert to LOCAL for drawing)
            try {
                const pointsBWorld = getGlobalDecayPoints(
                    { x: bx, y: by },
                    waistDecayB,
                    rb,
                    7,
                    dynamicWaistWidth
                );
                const pointsBLocal = mapPointsToLocal(pointsBWorld);
                const polyB = createDecayPolygon(pointsBLocal, fillColor);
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

                // White line for side A (from waistDecayA to midpoint) — compute GLOBAL corners then convert to LOCAL
                const linePolyA = new PIXI.Graphics();
                linePolyA.beginFill(0xffffff); // White

                const a1W = { x: waistDecayA.x + perpX * halfWidth, y: waistDecayA.y + perpY * halfWidth };
                const a2W = { x: waistDecayA.x - perpX * halfWidth, y: waistDecayA.y - perpY * halfWidth };
                const a3W = { x: midX - perpX * halfWidth, y: midY - perpY * halfWidth };
                const a4W = { x: midX + perpX * halfWidth, y: midY + perpY * halfWidth };
                const [a1, a2, a3, a4] = mapPointsToLocal([a1W, a2W, a3W, a4W]);

                linePolyA.moveTo(a1.x, a1.y);
                linePolyA.lineTo(a2.x, a2.y);
                linePolyA.lineTo(a3.x, a3.y);
                linePolyA.lineTo(a4.x, a4.y);
                linePolyA.closePath();
                linePolyA.endFill();

                (linePolyA as any).name = 'main';
                (linePolyA as any)._isDecayLinkPolygon = true;
                container.addChild(linePolyA);

                // White line for side B (from midpoint to waistDecayB)
                const linePolyB = new PIXI.Graphics();
                linePolyB.beginFill(0xffffff); // White

                const b1W = { x: midX + perpX * halfWidth, y: midY + perpY * halfWidth };
                const b2W = { x: midX - perpX * halfWidth, y: midY - perpY * halfWidth };
                const b3W = { x: waistDecayB.x - perpX * halfWidth, y: waistDecayB.y - perpY * halfWidth };
                const b4W = { x: waistDecayB.x + perpX * halfWidth, y: waistDecayB.y + perpY * halfWidth };
                const [b1, b2, b3, b4] = mapPointsToLocal([b1W, b2W, b3W, b4W]);

                linePolyB.moveTo(b1.x, b1.y);
                linePolyB.lineTo(b2.x, b2.y);
                linePolyB.lineTo(b3.x, b3.y);
                linePolyB.lineTo(b4.x, b4.y);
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
        const aVis = getGlobalVisualCenter(a);
        const bVis = getGlobalVisualCenter(b);
        const aVisX = aVis.x;
        const aVisY = aVis.y;
        const bVisX = bVis.x;
        const bVisY = bVis.y;
        const waistToA = { x: waistAtUnlink.x + (aVisX - waistAtUnlink.x) * t, y: waistAtUnlink.y + (aVisY - waistAtUnlink.y) * t };
        const waistToB = { x: waistAtUnlink.x + (bVisX - waistAtUnlink.x) * t, y: waistAtUnlink.y + (bVisY - waistAtUnlink.y) * t };

        // Animate width from waistWidth back to radius of smaller circle
        const minWidth = Math.min(getAverageGlobalScale(a) * a.radius, getAverageGlobalScale(b) * b.radius);
        const animatedWidth = waistWidth + (minWidth - waistWidth) * t;

        // A side polygon
        try {
            const pointsAWorld = getGlobalDecayPoints(
                { x: aVisX, y: aVisY },
                waistToA,
                getAverageGlobalScale(a) * a.radius,
                7,
                animatedWidth
            );
            const pointsALocal = (function (points) {
                return points.map(p => {
                    const lp = container.toLocal(new PIXI.Point(p.x, p.y));
                    return { x: lp.x, y: lp.y };
                });
            })(pointsAWorld);
            const polyA = createDecayPolygon(pointsALocal, fillColor);
            (polyA as any).name = 'main';
            (polyA as any)._isDecayLinkPolygon = true;
            container.addChild(polyA);
        } catch { }

        // B side polygon
        try {
            const pointsBWorld = getGlobalDecayPoints(
                { x: bVisX, y: bVisY },
                waistToB,
                getAverageGlobalScale(b) * b.radius,
                7,
                animatedWidth
            );
            const pointsBLocal = (function (points) {
                return points.map(p => {
                    const lp = container.toLocal(new PIXI.Point(p.x, p.y));
                    return { x: lp.x, y: lp.y };
                });
            })(pointsBWorld);
            const polyB = createDecayPolygon(pointsBLocal, fillColor);
            (polyB as any).name = 'main';
            (polyB as any)._isDecayLinkPolygon = true;
            container.addChild(polyB);
        } catch { }
    }

    // Save current linked pairs for next frame
    previousLinkedPairKeys.clear();
    for (const k of currentLinkedPairKeys) previousLinkedPairKeys.add(k);
}

// Helpers: compute global visual/base centers and global scale factors
function getGlobalVisualCenter(circle: LinkCircle): { x: number; y: number } {
    const target: PIXI.DisplayObject = (circle.body ?? circle) as PIXI.DisplayObject;
    const gp = (target as any).getGlobalPosition ? (target as any).getGlobalPosition() : new PIXI.Point();
    return { x: gp.x, y: gp.y };
}

function getGlobalBaseCenter(circle: LinkCircle): { x: number; y: number } {
    const gp = circle.getGlobalPosition();
    return { x: gp.x, y: gp.y };
}

function getAverageGlobalScale(circle: LinkCircle): number {
    const wt = circle.worldTransform;
    const scaleX = Math.sqrt(wt.a * wt.a + wt.b * wt.b);
    const scaleY = Math.sqrt(wt.c * wt.c + wt.d * wt.d);
    return (Math.abs(scaleX) + Math.abs(scaleY)) * 0.5;
}


