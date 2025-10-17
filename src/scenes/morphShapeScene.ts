/**
 * Morph Shape Scene
 * 
 * Morphs between multiple SVG shapes using the Polymorph library.
 * The shape follows your cursor with spring physics and morphs based on trigger zones.
 * 
 * Usage:
 * 1. Replace the SVG_SHAPES array with your own SVG path data (200×200 from Figma)
 * 2. Load the scene: http://localhost:9000/?scene=morphShapeScene
 * 3. Move your mouse to see the shape follow with momentum
 * 4. Hover over div overlays to trigger shape morphs and snap to zone center
 * 5. Outside divs, shape returns to circle and follows cursor
 * 
 * Features:
 * - Shape follows cursor with spring physics and momentum
 * - Snaps to zone center when hovering, PLUS follows cursor with physics on top (dual physics)
 * - Hover behavior: snaps to center but can move up to 60px to follow cursor movements
 * - Smooth morphing between arbitrary SVG shapes
 * - Zone-based morphing triggers using div overlays with dashed SVG outlines
 * - Shape-based hover detection (uses SVG path hit testing, not rectangular bounds)
 * - Dynamic blur map creates variable blur regions that follow cursor
 * - Animated blur: sharp when hovering (with delay), blurred when wandering (instant)
 * - Default to circle when outside zones
 * - Ease-in-out animation for smooth transitions
 * - Adjustable physics parameters (spring, damping, max velocity, hover follow)
 * - Resolution-aware scaling for perfect alignment on all screen sizes
 * - Works with blob blur and composite effects
 */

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
import { interpolate } from 'polymorph-js';
import { parseSVG, makeAbsolute } from 'svg-path-parser';
import { createDynamicBlurMap, type DynamicBlurMapInstance } from '../pixiGraphicComponents/dynamicBlurMap';

declare const __DEV__: boolean;

// ===== DROP YOUR SVG PATHS HERE =====
// Paste SVG path data from Figma exported at 200×200
// 
// FORMAT REQUIREMENTS:
// 1. Export your shapes from Figma at exactly 200px × 200px
// 2. Copy the path data (should be in 0-200 coordinate space)
// 3. Paste directly here - the code will handle the rest!
// 4. Use absolute coordinates (uppercase M, L, C - Figma default)
// 
// The shapes will automatically match your overlay images in size and position.
//
const SVG_SHAPES = [
    // Circle (200×200 coordinate space, centered at 100,100, radius 50) - DEFAULT SHAPE - 50% smaller
    'M 150,100 C 150,127.614 127.614,150 100,150 C 72.386,150 50,127.614 50,100 C 50,72.386 72.386,50 100,50 C 127.614,50 150,72.386 150,100 Z',
    // star
'M88.6712 1.57422L117.244 68.1122L194.144 34.9946L126.786 101.23L186.454 145.697L104.107 128.085L55.5555 206.624L78.7201 104.6L3.50391 87.1991L83.5649 64.183L88.6712 1.57422Z',

    // confusion lab logo (200×200 coordinate space)
    'M156.784 62.7368C156.784 81.9484 142.5 92.5588 126.979 99.6533C117.395 104.017 100.142 108.977 100.142 121.659C100.142 134.341 111.613 135.848 117.611 141.467C124.537 147.18 128.989 155.907 128.989 165.67C128.989 182.872 115.23 196.842 98.2874 196.842C81.3444 196.842 67.586 182.872 67.586 165.67C67.586 154.106 74.1096 144.889 82.7666 138.767C90.2178 133.525 94.6082 126.148 94.8864 121.627C95.443 113.34 94.6082 108.349 90.8671 100.689C82.3029 83.2355 59.7637 92.339 45.4178 86.9397C33.2671 82.3879 27.671 69.1407 29.3096 54.3552C32.3705 26.5109 65.8236 3.3125 98.1947 3.3125C130.566 3.3125 156.784 29.9326 156.784 62.7682V62.7368Z',

    // duck
    'M123.33 89.7405C118.445 141.996 108.817 197.779 68.7926 197.779C28.7677 197.779 15.373 154.428 15.373 122.622C15.373 122.622 27.6368 122.562 54.2661 122.622C80.8953 122.682 112.513 119.141 115.841 89.7405C119.17 60.3397 119.574 52.3376 123.33 35.9205C127.086 19.5033 142.544 6.99416 156.615 6.99609C170.687 6.99803 184.628 20.1236 184.628 39.8143C153.996 39.8143 128.215 37.4845 123.33 89.7405Z',
    // cloud
    'M25.7088 57.0307C54.6441 24.048 103.372 45.5301 113.697 62.1539C116.56 47.0069 123.631 32.1397 146.471 30.1004C169.311 28.0612 188.969 38.0239 193.651 68.637C198.333 99.2502 177.271 114.761 150.793 116.9C166.108 119.237 177.585 137.015 174.974 154.436C172.363 171.857 148.663 185.351 132.383 185.351C116.103 185.351 97.4788 174.324 101.404 152.239C82.0325 171.39 39.5025 170.172 21.3528 152.239C3.20317 134.305 -3.22657 90.0134 25.7088 57.0307Z',
    
    // rock
    'M69.9352 15.0234H141.553L150.43 49.4223L182.246 56.6533L187.831 142.603L137.693 152.481L126.609 181.442L54.2987 185.298L48.7881 165.888H9.27539L11.8768 142.603L54.2987 115.236L69.9352 15.0234Z'
];

// ===== TRIGGER ZONES =====
// Define zones where each shape should be triggered
// Positions are in screen percentage (0-100)

// Size of overlay zones and SVG shapes (both use this value for proper alignment)
// Adjust this single value to resize both overlay images and morphing shapes together
const ZONE_SIZE = 300; // Size in pixels (square, e.g., 200, 300, 400)

// Standard Figma export size for SVG shapes (keep at 200 for easy 1:1 workflow)
const FIGMA_EXPORT_SIZE = 200; // Export all shapes from Figma at 200×200

interface TriggerZone {
    id: string;
    shapeIndex: number; // Which shape to morph to
    x: number;          // Center X position (% of screen width)
    y: number;          // Center Y position (% of screen height)
    width: number;      // Width in pixels
    height: number;     // Height in pixels
}

const TRIGGER_ZONES: TriggerZone[] = [
    { id: 'zone-star', shapeIndex: 1, x: 25, y: 25, width: ZONE_SIZE, height: ZONE_SIZE },
    { id: 'zone-confusion', shapeIndex: 2, x: 70, y: 20, width: ZONE_SIZE, height: ZONE_SIZE },
    { id: 'zone-duck', shapeIndex: 3, x: 15, y: 65, width: ZONE_SIZE, height: ZONE_SIZE },
    { id: 'zone-cloud', shapeIndex: 4, x: 45, y: 80, width: ZONE_SIZE, height: ZONE_SIZE },
    { id: 'zone-rock', shapeIndex: 5, x: 85, y: 65, width: ZONE_SIZE, height: ZONE_SIZE },
];

// Note: Zone overlays now display SVG shapes as dashed outlines (see div overlay creation below)

function drawSVGPath(graphics: PIXI.Graphics, pathData: string, color: number = 0x000000) {
    try {
        const commands = makeAbsolute(parseSVG(pathData));
        graphics.clear();
        graphics.beginFill(color);
        
        let lastX = 0;
        let lastY = 0;
        
        for (let i = 0; i < commands.length; i++) {
            const cmd = commands[i] as any;
            
            switch (cmd.code) {
                case 'M': // MoveTo
                    graphics.moveTo(cmd.x, cmd.y);
                    lastX = cmd.x;
                    lastY = cmd.y;
                    break;
                case 'L': // LineTo
                    graphics.lineTo(cmd.x, cmd.y);
                    lastX = cmd.x;
                    lastY = cmd.y;
                    break;
                case 'H': // Horizontal line
                    graphics.lineTo(cmd.x, lastY);
                    lastX = cmd.x;
                    break;
                case 'V': // Vertical line
                    graphics.lineTo(lastX, cmd.y);
                    lastY = cmd.y;
                    break;
                case 'C': // Cubic bezier
                    graphics.bezierCurveTo(cmd.x1, cmd.y1, cmd.x2, cmd.y2, cmd.x, cmd.y);
                    lastX = cmd.x;
                    lastY = cmd.y;
                    break;
                case 'Q': // Quadratic bezier
                    graphics.quadraticCurveTo(cmd.x1, cmd.y1, cmd.x, cmd.y);
                    lastX = cmd.x;
                    lastY = cmd.y;
                    break;
                case 'A': // Arc - approximate with line for now
                    graphics.lineTo(cmd.x, cmd.y);
                    lastX = cmd.x;
                    lastY = cmd.y;
                    break;
                case 'Z': // Close path
                case 'z':
                    graphics.closePath();
                    break;
                default:
                    console.warn('Unknown SVG command:', cmd.code);
            }
        }
        
        graphics.endFill();
    } catch (error) {
        console.error('Error parsing SVG path:', pathData.substring(0, 50) + '...', error);
        // Draw a fallback circle so we can see something
        graphics.clear();
        graphics.beginFill(color);
        graphics.drawCircle(0, 0, 100);
        graphics.endFill();
    }
}

function createScene(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    console.log('🎬 Creating morphing scene with', SVG_SHAPES.length, 'shapes');
    const container = createTaggedContainer('scene');
    
    // Get renderer center for positioning
    const centerX = app.renderer.width / 2;
    const centerY = app.renderer.height / 2;
    
    // ===== SCENE PARAMETERS =====
    const MORPH_DURATION = 0.3; // seconds
    const SHAPE_COLOR = 0xffffff; // white
    const DEFAULT_SHAPE_INDEX = 0; // Circle
    // Shape size matches the zone/overlay size for proper alignment
    const SHAPE_SIZE_PX = ZONE_SIZE;
    
    // Physics parameters for cursor following
    const SPRING_FORCE = 0.04; // How strong the pull towards cursor is (0-1)
    const SNAP_FORCE = 0.05; // Stronger force for snapping to zone centers
    const DAMPING = 0.8; // Damping factor for cursor following (0-1, closer to 1 = less damping)
    const SNAP_DAMPING = 0.85; // Stronger damping for snapping (more friction, settles faster)
    const MAX_VELOCITY = 20; // Maximum velocity to prevent extreme speeds
    
    // Hover cursor following (added ON TOP of snapping physics)
    const HOVER_FOLLOW_STRENGTH = 0.15; // How strongly shape follows cursor when snapped
    const HOVER_MAX_OFFSET = 60; // Maximum distance from zone center when following cursor
    const HOVER_ACCELERATION = 0.08; // Acceleration toward cursor
    const HOVER_DAMPING = 0.85; // Damping for hover physics
    
    // ===== CREATE GRAPHICS =====
    const shapeGraphics = createTaggedGraphics('main');
    container.addChild(shapeGraphics);
    
    // Calculate the viewport-to-renderer scale ratio
    // When resolution is capped, renderer is smaller than viewport
    const viewportToRendererScale = app.renderer.width / window.innerWidth;
    
    // Scale from Figma export (200px) to zone size (300px CSS), then to renderer coordinates
    const cssToSvgScale = SHAPE_SIZE_PX / FIGMA_EXPORT_SIZE; // 300/200 = 1.5
    const finalScale = cssToSvgScale * viewportToRendererScale; // Adjust for renderer scaling
    shapeGraphics.scale.set(finalScale);
    
    // Pivot at center of 200×200 coordinate space (100, 100)
    const pivotX = FIGMA_EXPORT_SIZE / 2; // 100
    const pivotY = FIGMA_EXPORT_SIZE / 2; // 100
    shapeGraphics.pivot.set(pivotX, pivotY);
    
    console.log('📏 SVG Setup: Figma=' + FIGMA_EXPORT_SIZE + 'px, Zone=' + ZONE_SIZE + 'px');
    console.log('   Viewport→Renderer scale=' + viewportToRendererScale.toFixed(3) + ', final scale=' + finalScale.toFixed(3));
    
    // ===== CREATE DYNAMIC BLUR MAP =====
    // Creates variable blur regions that follow the cursor
    // Adjust these parameters to customize the blur effect
    const dynamicBlurMap: DynamicBlurMapInstance = createDynamicBlurMap({
        blurCircleCount: 12,                            // Number of blur circles
        blurCircleSpeed: 1.0,                           // Animation speed
        focusCircleSize: 100,                           // Size of focus (clear) area
        blurCircleSize: 120,                            // Size of each blur circle
        blurCircleWiggleRange: 60,                      // Random movement range
        blurCircleDistributionMarginFromScreen: 85,     // Margin from screen edges
        blurAnimationRange: 800,                        // Animation range
        blurAnimationEase: "sine.inOut",                // Easing function
        rendererWidth: app.renderer.width,
        rendererHeight: app.renderer.height
    });
    container.addChild(dynamicBlurMap.container);
    
    // ===== CREATE DIV OVERLAYS =====
    // Create HTML overlay divs for each trigger zone
    const zoneDivs: Map<string, HTMLDivElement> = new Map();
    const zonePaths: Map<string, SVGPathElement> = new Map();
    const zoneHoverStates: Map<string, boolean> = new Map();
    
    TRIGGER_ZONES.forEach(zone => {
        const div = document.createElement('div');
        div.id = zone.id;
        div.style.position = 'fixed';
        div.style.left = `${zone.x}%`;
        div.style.top = `${zone.y}%`;
        div.style.width = `${zone.width}px`;
        div.style.height = `${zone.height}px`;
        div.style.transform = 'translate(-50%, -50%)'; // Center the div on the position
        div.style.pointerEvents = 'auto'; // Allow pointer events to reach SVG children
        div.style.boxSizing = 'border-box';
        div.style.zIndex = '1000'; // High z-index to ensure it's above canvas
        
        // Create SVG element with dashed outline of the shape
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', '100%');
        svg.setAttribute('height', '100%');
        svg.setAttribute('viewBox', `0 0 ${FIGMA_EXPORT_SIZE} ${FIGMA_EXPORT_SIZE}`);
        svg.style.position = 'absolute';
        svg.style.top = '0';
        svg.style.left = '0';
        svg.style.pointerEvents = 'auto'; // Enable pointer events for child paths
        
        // Get the SVG path for this zone's shape
        const shapePath = SVG_SHAPES[zone.shapeIndex];
        if (shapePath) {
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', shapePath);
            path.setAttribute('fill', 'rgba(0,0,0,0.01)'); // Nearly transparent fill to enable hit detection
            path.setAttribute('stroke', '#000000');
            path.setAttribute('stroke-width', '2');
            path.setAttribute('stroke-dasharray', '0.5 10');
            path.setAttribute('opacity', '1');
            path.setAttribute('stroke-linecap', 'round');
            path.setAttribute('stroke-linejoin', 'round');
            
            // Enable pointer events on the path itself for hit detection
            path.style.pointerEvents = 'auto';
            path.style.cursor = 'pointer';
            
            // Add hover event listeners to track hover state
            path.addEventListener('mouseenter', () => {
                zoneHoverStates.set(zone.id, true);
            });
            
            path.addEventListener('mouseleave', () => {
                zoneHoverStates.set(zone.id, false);
            });
            
            svg.appendChild(path);
            
            // Store path reference for animation
            zonePaths.set(zone.id, path);
            zoneHoverStates.set(zone.id, false);
        }
        
        div.appendChild(svg);
        
        // Add to document
        document.body.appendChild(div);
        zoneDivs.set(zone.id, div);
    });
    
    // ===== PHYSICS STATE =====
    // Initialize physics position at cursor
    const initialMouse = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
    let physicsPosition = { x: initialMouse.x, y: initialMouse.y };
    let physicsVelocity = { x: 0, y: 0 };
    
    // Hover cursor following state (applied ON TOP of snapping)
    let hoverOffset = { x: 0, y: 0 }; // Offset from snapped position
    let hoverVelocity = { x: 0, y: 0 }; // Velocity for hover following
    
    // Set initial position
    shapeGraphics.position.set(physicsPosition.x, physicsPosition.y);
    
    // ===== BLUR ANIMATION STATE =====
    const BLUR_RADIUS_WANDERING = 75; // Blur when wandering outside zones
    const BLUR_RADIUS_HOVERING = 0; // Blur when hovering over zones (0 = sharp)
    const BLUR_HOVER_IN_DELAY = 0.3; // Delay before blur reduces when hovering IN
    const BLUR_HOVER_OUT_DELAY = 0; // Delay before blur increases when hovering OUT (0 = instant)
    const BLUR_HOVER_IN_SPEED = 5; // Speed when transitioning to sharp (hovering in)
    const BLUR_HOVER_OUT_SPEED = 8; // Speed when transitioning to blurred (hovering out)
    let currentBlurRadius = BLUR_RADIUS_WANDERING; // Start with blurred
    let targetBlurRadius = BLUR_RADIUS_WANDERING;
    let desiredBlurRadius = BLUR_RADIUS_WANDERING; // What we want to transition to
    let blurTransitionTimer = 0; // Time accumulated since target changed
    let isHovering = false; // Track if currently in a zone
    
    // ===== ZONE OPACITY ANIMATION STATE =====
    const ZONE_OPACITY_SPEED = 14; // Speed of opacity fade (higher = faster)
    const ZONE_OPACITY_FADE_OUT_DELAY = 0.5; // Delay before fading out (when hovering in)
    const ZONE_OPACITY_FADE_IN_DELAY = 0.0; // Delay before fading back in (when hovering out)
    const zoneOpacities: Map<string, number> = new Map();
    const zoneTargetOpacities: Map<string, number> = new Map();
    const zoneDesiredOpacities: Map<string, number> = new Map();
    const zoneOpacityTimers: Map<string, number> = new Map();
    // Initialize all zones to full opacity
    TRIGGER_ZONES.forEach(zone => {
        zoneOpacities.set(zone.id, 1);
        zoneTargetOpacities.set(zone.id, 1);
        zoneDesiredOpacities.set(zone.id, 1);
        zoneOpacityTimers.set(zone.id, 0);
    });
    
    // ===== MORPHING STATE =====
    let currentShapePath = SVG_SHAPES[DEFAULT_SHAPE_INDEX];
    let currentShapeIndex = DEFAULT_SHAPE_INDEX;
    let targetShapeIndex = DEFAULT_SHAPE_INDEX;
    let currentInterpolator: ((t: number) => string) | null = null;
    let morphProgress = 1; // 1 = complete, 0 = just started
    
    // ===== MORPHING LOGIC =====
    function startMorphTo(targetIndex: number) {
        if (targetIndex < 0 || targetIndex >= SVG_SHAPES.length) {
            console.warn('Invalid shape index:', targetIndex);
            return;
        }
        
        if (targetIndex === currentShapeIndex) {
            console.log('🎬 Already at shape', targetIndex);
            return;
        }
        
        console.log('🎬 Morphing from shape', currentShapeIndex, 'to shape', targetIndex);
        targetShapeIndex = targetIndex;
        
        try {
            currentInterpolator = interpolate(
                [currentShapePath, SVG_SHAPES[targetIndex]],
                { 
                    addPoints: 50,           // Add intermediate points for smoother, more natural morphing
                    origin: { x: 0, y: 0 }, 
                    optimize: 'fill',        // Optimize for filled shapes
                    precision: 2 
                }
            );
            morphProgress = 0;
            console.log('✅ Interpolator created successfully');
        } catch (error) {
            console.error('❌ Error creating interpolator:', error);
            console.log('Current path:', currentShapePath);
            console.log('Target path:', SVG_SHAPES[targetIndex]);
        }
    }
    
    // Note: Hover detection is now done via SVG path mouseenter/mouseleave events
    // This uses browser-native hit testing for accurate shape-based hover detection
    
    // Helper function to get the center of a zone in renderer coordinates
    // Zones are centered at their x%, y% position
    function getZoneCenterInRenderer(zone: TriggerZone): { x: number, y: number } {
        const screenWidth = window.innerWidth;
        const screenHeight = window.innerHeight;
        
        // Calculate zone center in CSS coordinates (zones are already centered)
        const zoneCenterX = (zone.x / 100) * screenWidth;
        const zoneCenterY = (zone.y / 100) * screenHeight;
        
        // Convert CSS coordinates to renderer coordinates
        const rendererX = (zoneCenterX / screenWidth) * app.renderer.width;
        const rendererY = (zoneCenterY / screenHeight) * app.renderer.height;
        
        return { x: rendererX, y: rendererY };
    }
    
    // ===== ANIMATION AND INTERACTION =====
    let lastTime = performance.now();
    
    const updateFrame = () => {
        const currentTime = performance.now();
        const deltaTime = (currentTime - lastTime) / 1000; // in seconds
        lastTime = currentTime;
        
        // Get mouse position in renderer coordinates
        const mouse = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
        
        // Check which zone is being hovered (using SVG shape-based hover detection)
        let hoveredZone: TriggerZone | null = null;
        for (const zone of TRIGGER_ZONES) {
            if (zoneHoverStates.get(zone.id)) {
                hoveredZone = zone;
                break;
            }
        }
        
        // ===== STEP 1: Apply snapping physics (original behavior) =====
        let targetPosition: { x: number, y: number };
        let currentSpringForce: number;
        let currentDamping: number;
        
        if (hoveredZone) {
            targetPosition = getZoneCenterInRenderer(hoveredZone);
            currentSpringForce = SNAP_FORCE; // Use stronger force for snapping
            currentDamping = SNAP_DAMPING; // Use stronger damping for snapping
        } else {
            targetPosition = mouse;
            currentSpringForce = SPRING_FORCE; // Use weaker force for following
            currentDamping = DAMPING; // Use lighter damping for following
        }
        
        // Calculate distance and direction to target
        const dx = targetPosition.x - physicsPosition.x;
        const dy = targetPosition.y - physicsPosition.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        // Apply spring force towards target
        if (distance > 0.1) { // Avoid division by zero
            const forceX = dx * currentSpringForce;
            const forceY = dy * currentSpringForce;
            
            // Update velocity with spring force
            physicsVelocity.x += forceX;
            physicsVelocity.y += forceY;
            
            // Apply damping (varies based on whether snapping or following)
            physicsVelocity.x *= currentDamping;
            physicsVelocity.y *= currentDamping;
            
            // Clamp velocity to maximum
            const velocityMag = Math.sqrt(physicsVelocity.x ** 2 + physicsVelocity.y ** 2);
            if (velocityMag > MAX_VELOCITY) {
                const scale = MAX_VELOCITY / velocityMag;
                physicsVelocity.x *= scale;
                physicsVelocity.y *= scale;
            }
            
            // Update position
            physicsPosition.x += physicsVelocity.x;
            physicsPosition.y += physicsVelocity.y;
        }
        
        // ===== STEP 2: Apply hover cursor following (ON TOP of snapping) =====
        if (hoveredZone) {
            // Calculate desired offset toward cursor (relative to snapped position)
            const cursorDx = mouse.x - physicsPosition.x;
            const cursorDy = mouse.y - physicsPosition.y;
            
            // Calculate pull force toward cursor (with follow strength)
            let desiredOffsetX = cursorDx * HOVER_FOLLOW_STRENGTH;
            let desiredOffsetY = cursorDy * HOVER_FOLLOW_STRENGTH;
            
            // Clamp to max offset
            const desiredDist = Math.sqrt(desiredOffsetX * desiredOffsetX + desiredOffsetY * desiredOffsetY);
            if (desiredDist > HOVER_MAX_OFFSET) {
                const scale = HOVER_MAX_OFFSET / desiredDist;
                desiredOffsetX *= scale;
                desiredOffsetY *= scale;
            }
            
            // Calculate acceleration toward desired offset
            const accelX = (desiredOffsetX - hoverOffset.x) * HOVER_ACCELERATION;
            const accelY = (desiredOffsetY - hoverOffset.y) * HOVER_ACCELERATION;
            
            // Apply acceleration to velocity
            hoverVelocity.x += accelX;
            hoverVelocity.y += accelY;
            
            // Apply damping
            hoverVelocity.x *= HOVER_DAMPING;
            hoverVelocity.y *= HOVER_DAMPING;
            
            // Update offset
            hoverOffset.x += hoverVelocity.x;
            hoverOffset.y += hoverVelocity.y;
        } else {
            // Reset hover offset when not hovering
            hoverOffset.x = 0;
            hoverOffset.y = 0;
            hoverVelocity.x = 0;
            hoverVelocity.y = 0;
        }
        
        // ===== STEP 3: Apply final position (snap position + hover offset) =====
        shapeGraphics.position.set(physicsPosition.x + hoverOffset.x, physicsPosition.y + hoverOffset.y);
        
        // Determine target shape based on zone
        const desiredShapeIndex = hoveredZone ? hoveredZone.shapeIndex : DEFAULT_SHAPE_INDEX;
        
        // Trigger morph if we need to change shape
        if (desiredShapeIndex !== targetShapeIndex && morphProgress >= 1) {
            startMorphTo(desiredShapeIndex);
        }
        
        // ===== UPDATE BLUR RADIUS ANIMATION =====
        // Determine desired blur and hover state
        const newIsHovering = hoveredZone !== null;
        const newDesiredBlur = newIsHovering ? BLUR_RADIUS_HOVERING : BLUR_RADIUS_WANDERING;
        
        // If desired blur changed, reset timer and update hover state
        if (newDesiredBlur !== desiredBlurRadius) {
            desiredBlurRadius = newDesiredBlur;
            isHovering = newIsHovering;
            blurTransitionTimer = 0;
        }
        
        // Accumulate timer
        blurTransitionTimer += deltaTime;
        
        // Determine delay based on direction (hovering in vs hovering out)
        const currentDelay = isHovering ? BLUR_HOVER_IN_DELAY : BLUR_HOVER_OUT_DELAY;
        
        // Only update target after delay has passed
        if (blurTransitionTimer >= currentDelay) {
            targetBlurRadius = desiredBlurRadius;
        }
        
        // Determine speed based on direction
        const currentSpeed = isHovering ? BLUR_HOVER_IN_SPEED : BLUR_HOVER_OUT_SPEED;
        
        // Smoothly interpolate current blur toward target
        const blurDiff = targetBlurRadius - currentBlurRadius;
        currentBlurRadius += blurDiff * currentSpeed * deltaTime;
        
        // Update engine blur parameters
        engine.updateParams('blob', { blurRadius: currentBlurRadius });
        
        // Update dynamic blur map position (follows cursor)
        dynamicBlurMap.updateDynamicBlurMap(mouse.x, mouse.y);
        
        // ===== UPDATE ZONE OPACITY ANIMATION =====
        // Animate opacity for all zones with delay
        TRIGGER_ZONES.forEach(zone => {
            const currentOpacity = zoneOpacities.get(zone.id)!;
            const targetOpacity = zoneTargetOpacities.get(zone.id)!;
            const desiredOpacity = (hoveredZone && hoveredZone.id === zone.id) ? 0 : 1;
            const previousDesired = zoneDesiredOpacities.get(zone.id)!;
            let timer = zoneOpacityTimers.get(zone.id)!;
            
            // If desired opacity changed, reset timer and update desired
            if (desiredOpacity !== previousDesired) {
                timer = 0;
                zoneDesiredOpacities.set(zone.id, desiredOpacity);
            }
            
            // Accumulate timer
            timer += deltaTime;
            zoneOpacityTimers.set(zone.id, timer);
            
            // Determine delay based on direction (fading out vs fading in)
            const isHoveringZone = hoveredZone && hoveredZone.id === zone.id;
            const currentDelay = isHoveringZone ? ZONE_OPACITY_FADE_OUT_DELAY : ZONE_OPACITY_FADE_IN_DELAY;
            
            // Only update target after delay has passed
            if (timer >= currentDelay && targetOpacity !== desiredOpacity) {
                zoneTargetOpacities.set(zone.id, desiredOpacity);
            }
            
            // Smoothly interpolate current opacity toward target
            const opacityDiff = targetOpacity - currentOpacity;
            const newOpacity = currentOpacity + opacityDiff * ZONE_OPACITY_SPEED * deltaTime;
            
            // Clamp to valid range
            const clampedOpacity = Math.max(0, Math.min(1, newOpacity));
            zoneOpacities.set(zone.id, clampedOpacity);
            
            // Update the SVG path element's opacity
            const pathElement = zonePaths.get(zone.id);
            if (pathElement) {
                pathElement.setAttribute('opacity', clampedOpacity.toFixed(3));
            }
        });
        
        // Update morph animation
        if (morphProgress < 1 && currentInterpolator) {
            morphProgress = Math.min(morphProgress + (deltaTime / MORPH_DURATION), 1);
            
            // Easing function (ease-in-out)
            const eased = morphProgress < 0.5
                ? 2 * morphProgress * morphProgress
                : 1 - Math.pow(-2 * morphProgress + 2, 2) / 2;
            
            try {
                const morphedPath = currentInterpolator(eased);
                if (morphedPath) {
                    currentShapePath = morphedPath;
                    drawSVGPath(shapeGraphics, currentShapePath, SHAPE_COLOR);
                }
            } catch (error) {
                console.error('Error during morph:', error);
            }
            
            if (morphProgress >= 1) {
                currentShapePath = SVG_SHAPES[targetShapeIndex];
                currentShapeIndex = targetShapeIndex;
                drawSVGPath(shapeGraphics, currentShapePath, SHAPE_COLOR);
            }
        }
    };
    
    // Store update functions on container for external access
    // The engine will call this every frame
    container.updateBlurMapPosition = updateFrame;
    
    // Animation stage handler - can be used to jump to specific shapes
    container.updateAnimationStage = (stage: number) => {
        console.log('🎬 Animation stage changed to:', stage);
        const targetIndex = Math.max(0, Math.min(stage - 1, SVG_SHAPES.length - 1));
        startMorphTo(targetIndex);
    };
    
    // ===== INITIALIZATION =====
    drawSVGPath(shapeGraphics, currentShapePath, SHAPE_COLOR);
    
    // Initial call to set position
    updateFrame();
    
    // Cleanup function to remove divs when scene is destroyed
    container.destroy = (options?: any) => {
        zoneDivs.forEach(div => {
            if (div.parentElement) {
                div.parentElement.removeChild(div);
            }
        });
        zoneDivs.clear();
        // Call original destroy
        PIXI.Container.prototype.destroy.call(container, options);
    };
    
    console.log('🎬 Morph scene created with', SVG_SHAPES.length, 'shapes');
    console.log('📐 Zone & Shape size: ' + ZONE_SIZE + 'px (matched for alignment)');
    console.log('🎨 Dynamic blur map: ' + dynamicBlurMap.params.blurCircleCount + ' circles');
    console.log('🖱️  Shape follows your cursor with spring physics');
    console.log('⚡ Follow: spring=' + SPRING_FORCE + ', damping=' + DAMPING);
    console.log('⚡ Snap: spring=' + SNAP_FORCE + ', damping=' + SNAP_DAMPING + ' (stronger friction)');
    console.log('⚡ Hover follow (on top of snap): followStrength=' + HOVER_FOLLOW_STRENGTH + ', maxOffset=' + HOVER_MAX_OFFSET);
    console.log('   → acceleration=' + HOVER_ACCELERATION + ', damping=' + HOVER_DAMPING);
    console.log('⚡ Max velocity: ' + MAX_VELOCITY);
    console.log('🌫️  Blur: ' + BLUR_RADIUS_WANDERING + ' ↔ ' + BLUR_RADIUS_HOVERING);
    console.log('   → Hover IN: delay=' + BLUR_HOVER_IN_DELAY + 's, speed=' + BLUR_HOVER_IN_SPEED);
    console.log('   → Hover OUT: delay=' + BLUR_HOVER_OUT_DELAY + 's (instant), speed=' + BLUR_HOVER_OUT_SPEED);
    console.log('🔄 Morph interpolation: addPoints=50 (increase for smoother morphing)');
    console.log('📦 Created', TRIGGER_ZONES.length, 'trigger zones with dashed SVG outlines');
    console.log('🎯 Hover detection: shape-based (uses SVG path hit testing, not box)');
    console.log('👻 Zone opacity: fades to 0 when hovered, speed=' + ZONE_OPACITY_SPEED);
    console.log('   → Fade OUT: delay=' + ZONE_OPACITY_FADE_OUT_DELAY + 's (when hovering)');
    console.log('   → Fade IN: delay=' + ZONE_OPACITY_FADE_IN_DELAY + 's (when leaving)');
    console.log('   → Zone paths tracked:', zonePaths.size, 'zones');
    console.log('💡 Hover over dashed outlines to morph shapes & snap to center, outside = circle');
    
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
    blobBlurRadius: 45,
    blobMatteThreshold: DEFAULT_SCENE_CONFIG.blobMatteThreshold,
    blobBlurQuality: 14,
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
    shadingCloudColors: DEFAULT_SCENE_CONFIG.shadingCloudColors,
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
    createScenePixiContainer: createScene,
};

// ===== EXPORT FUNCTION =====
// This function is generic and works for any scene
export function initPixiRiveScenes(): void {
    console.log('🎬 initPixiRiveScenes called');
    const nodes = document.querySelectorAll('[data-pixi-rive]');
    console.log(`🎬 Found ${nodes.length} nodes with data-pixi-rive`);
    nodes.forEach((node) => {
        if (!(node instanceof HTMLElement)) return;
        console.log('🎬 Mounting scene to node:', node);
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

