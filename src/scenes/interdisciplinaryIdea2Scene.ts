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
import { createDynamicBlurMap, type DynamicBlurMapInstance } from '../pixiGraphicComponents/dynamicBlurMap';
import { LinkCircle, updateLinks, lineLinkCircles, type LinkCirclePhysicsConfig } from '../pixiGraphicComponents/linkCircle';
import { queueOverlayUpdate } from '../pipeline/htmlOverlayManager';
import { gsap } from 'gsap';

declare const __DEV__: boolean;

/**
 * ===== Interdisciplinary Idea 2 Scene =====
 * 
 * A simple circle linking scene with:
 * - Procedural circles arranged in a ring pattern around a center circle
 * - All circles are linked to the center circle
 * - Circles have physics, floating animation, and hover growth
 * - Dashed circle overlays with corner text labels
 * 
 * ================================================
 */
function createScene(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    console.log('🎬 Creating interdisciplinary idea 2 scene with renderer size:', app.renderer.width, 'x', app.renderer.height);
    const container = createTaggedContainer('interdisciplinary-idea-2-scene');
    
    // Get renderer center for positioning
    const centerX = app.renderer.width / 2;
    const centerY = app.renderer.height / 2;
    
    // ===== SCENE PARAMETERS =====
    // Customize these values to create your landing page scene
    
    // Procedural circle generation parameters
    const numberOfCircles = 6; // Default number of circles to generate
    const circleRadius = 30; // Base radius for all circles
    const centerCircleRadius = 25; // radius for center circle
    const ringRadius = 300; // Radius of the ring to arrange circles on
    
    const width = 6; // waist width
    const unlinkThreshold = 1000;
    const minWidthReachThreshold = 0;
    
    // Circle hover growth parameters
    const circleGrowthRadius = 80; // Target radius when hovering
    
    // Circle floating animation parameters
    const floatingConfig = {
        radius: 30,           // Maximum distance to float from anchor (in pixels)
        speed: 0.02,           // Speed multiplier for floating motion (lower = slower)
        smoothness: 50    }
    
    // Floating animation state for each circle
    interface FloatingState {
        targetX: number;        // Current target X offset
        targetY: number;        // Current target Y offset
        currentX: number;       // Current X offset (smoothed)
        currentY: number;       // Current Y offset (smoothed)
        velocityX: number;      // Velocity for X
        velocityY: number;      // Velocity for Y
        changeTimer: number;    // Time until next target change
        changeInterval: number; // How often to change targets
    }
    
    const floatingStates = new Map<LinkCircle, FloatingState>();
    
    // Helper to create unique floating state for each circle
    const createFloatingState = (): FloatingState => ({
        targetX: (Math.random() - 0.5) * 2 * floatingConfig.radius,
        targetY: (Math.random() - 0.5) * 2 * floatingConfig.radius,
        currentX: 0,
        currentY: 0,
        velocityX: 0,
        velocityY: 0,
        changeTimer: Math.random() * 3,
        changeInterval: 2 + Math.random() * 2, // 2-4 seconds between target changes
    });
    
    // Track hover state for each circle (to pause floating)
    const circleHoverStates = new Map<LinkCircle, boolean>();
    
    // Track press state for each circle (to prevent hover during press)
    const circlePressStates = new Map<LinkCircle, boolean>();
    
    // Scene state tracking
    let circleManifestoActivated = false; // Track if scene has been activated
    let circleManifestoSpawned = false; // Track if circles have been spawned
    let initialAnimationComplete = false; // Track if initial entrance animation is complete
    let centerCircleAnimated = false; // Track if center circle has been animated in
    
    // ===== CREATE DYNAMIC BLUR MAP =====
    const dynamicBlurMap: DynamicBlurMapInstance = createDynamicBlurMap({
        blurCircleCount: 12,
        blurCircleSpeed: 1.0,
        focusCircleSize: 100,
        blurCircleSize: 120,
        blurCircleWiggleRange: 60,
        blurCircleDistributionMarginFromScreen: 85,
        blurAnimationRange: 800,
        blurAnimationEase: "sine.inOut",
        rendererWidth: app.renderer.width,
        rendererHeight: app.renderer.height
    });
    
    // Add the dynamic blur map container to the scene
    container.addChild(dynamicBlurMap.container);
    
    // ===== PROCEDURAL CIRCLE GENERATION =====
    // Generate N circles arranged in a ring pattern
    
    // Helper function to generate evenly distributed positions in a ring pattern
    const generateCirclePosition = (index: number, total: number): { x: number; y: number } => {
        // Distribute circles evenly around a ring
        const angle = (index / total) * Math.PI * 2; // Full circle distribution
        
        return {
            x: centerX + Math.cos(angle) * ringRadius,
            y: centerY + Math.sin(angle) * ringRadius
        };
    };
    
    // Interface for procedural circle data
    interface ProceduralCircle {
        circle: LinkCircle;
        originalRadius: number;
        label: string;
        url?: string;
    }
    
    // Array to store all procedural circles
    const proceduralCircles: ProceduralCircle[] = [];
    
    // Shared physics config for all circles
    const sharedPhysicsConfig: LinkCirclePhysicsConfig = {
        followStrength: 0.15,
        maxOffset: 60,
        acceleration: 0.08,
        damping: 0.85,
        returnForce: 0.05,
        returnDamping: 0.9
    };
    
    // ===== CREATE LINK CIRCLES =====
    // Center circle with physics (gently follows cursor)
    const centerCircle = new LinkCircle(centerX, centerY, centerCircleRadius, 0xffffff, unlinkThreshold, 'Center', sharedPhysicsConfig);
    
    // Add black shading to center circle
    centerCircle.addShading(1.5, 0x000000); // 1.5x radius, black color
    
    // Generate circles
    for (let i = 0; i < numberOfCircles; i++) {
        const position = generateCirclePosition(i, numberOfCircles);
        const circle = new LinkCircle(
            position.x,
            position.y,
            circleRadius,
            0xffffff,
            unlinkThreshold,
            `Circle${i}`,
            sharedPhysicsConfig
        );
        
        // Set initial scale to 0 for entrance animation
        circle.scale.set(0, 0);
        
        proceduralCircles.push({
            circle,
            originalRadius: circleRadius,
            label: `<i>fig.${i + 1}</i>\n<b>Circle ${i + 1}</b>`
        });
    }
    
    // First circle is special - it triggers the main animation (like manifesto)
    const mainCircle = proceduralCircles[0];
    
    // Add all circles to container
    proceduralCircles.forEach(({ circle }) => {
        container.addChild(circle);
    });
    
    // ===== SETUP HOVER GROWTH FOR ALL CIRCLES =====
    // Helper function to add hover growth behavior to a circle
    const addHoverGrowth = (circle: LinkCircle, originalRadius: number, isMainCircle: boolean = false) => {
        const growthScale = circleGrowthRadius / originalRadius;
        
        circle.enableInteractive();
        
        circle.on('pointerover', () => {
            // Don't allow hover until initial animation is complete
            if (!initialAnimationComplete) return;
            
            // Don't allow hover during press
            if (circlePressStates.get(circle)) return;
            
            // Mark as hovered first (stops physics from running this frame)
            circleHoverStates.set(circle, true);
            
            // Update anchor to current position and reset physics velocity
            circle.setAnchor(circle.x, circle.y, true);
            
            // Get floating state and sync its current position to match anchor
            const floatingState = floatingStates.get(circle);
            if (floatingState) {
                floatingState.currentX = 0; // Relative to new anchor (which is now at circle.x, circle.y)
                floatingState.currentY = 0;
                floatingState.velocityX = 0; // Reset velocity
                floatingState.velocityY = 0;
            }
            
            gsap.to(circle, {
                radius: circleGrowthRadius,
                duration: 0.3,
                ease: "power2.out",
                onUpdate: () => {
                    circle.setRadius(circle.radius);
                }
            });
        });
        
        circle.on('pointerout', () => {
            // Don't allow hover out until initial animation is complete
            if (!initialAnimationComplete) return;
            
            // Sync floating state to current position before resuming
            const floatingState = floatingStates.get(circle);
            if (floatingState) {
                const anchor = circle.getAnchor();
                // Set floating's current position to where the circle currently is (relative to anchor)
                floatingState.currentX = circle.x - anchor.x;
                floatingState.currentY = circle.y - anchor.y;
                // Keep velocities at zero for smooth resume
                floatingState.velocityX = 0;
                floatingState.velocityY = 0;
            }
            
            // Mark as not hovered (resumes floating animation from current position)
            circleHoverStates.set(circle, false);
            
            gsap.to(circle, {
                radius: originalRadius,
                duration: 0.6, // 3x slower than grow (0.3 * 3)
                ease: "power2.inOut",
                onUpdate: () => {
                    circle.setRadius(circle.radius);
                }
            });
        });
    };
    
    // Add hover growth to all procedural circles
    proceduralCircles.forEach(({ circle, originalRadius }, index) => {
        addHoverGrowth(circle, originalRadius, index === 0); // First circle is main circle
    });
    
    // Add hover growth to center circle
    addHoverGrowth(centerCircle, centerCircleRadius, false);
    
    // Track if overlays should be active (for dashed circles and corner text)
    let overlaysActive = true;
    
    
    // Set initial scale to 0 for center circle (procedural circles already set in generation)
    centerCircle.scale.set(0, 0);
    
    // Add center circle to container (procedural circles already added)
    container.addChild(centerCircle);
    
    // ===== CIRCLE ENTRANCE ANIMATIONS =====
    // Animate circles to scale 1 (grow from center) with 0.3s stagger
    // Center circle animates in with the procedural circles
    // Total animation sequence: stagger delays + 3s duration
    
    let circlesAnimationStarted = false;
    const startCirclesAnimation = () => {
        if (circlesAnimationStarted) return;
        circlesAnimationStarted = true;
        circleManifestoSpawned = true; // Mark as spawned so interactions work
        
        console.log(`🎬 Starting all ${proceduralCircles.length} circle entrance animations with 0.3s stagger`);
        
        // Animate all procedural circles with stagger
        const staggerDelay = 0.3;
        const animationDuration = 3.0;
        
        // Animate center circle (starts at the beginning)
        gsap.to(centerCircle.scale, {
            x: 1,
            y: 1,
            duration: animationDuration,
            ease: "power2.inOut",
            delay: 0.3,
            onComplete: () => {
                centerCircleAnimated = true;
                console.log('🎬 Center circle animation complete');
            }
        });
        
        proceduralCircles.forEach(({ circle }, index) => {
            const isLast = index === proceduralCircles.length - 1;
            gsap.to(circle.scale, {
                x: 1,
                y: 1,
                duration: animationDuration,
                ease: "power2.inOut",
                delay: 0.3 + (index * staggerDelay),
                onComplete: isLast ? () => {
                    // Mark animation complete when the last circle finishes
                    initialAnimationComplete = true;
                    console.log('🎬 All circle entrance animations complete');
                    
                    // Check if cursor is already inside any circles and trigger hover manually
                        const mouse = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
                        if (mouse.x !== undefined && mouse.y !== undefined) {
                            proceduralCircles.forEach(({ circle, originalRadius }) => {
                                const dx = mouse.x - circle.x;
                                const dy = mouse.y - circle.y;
                                const distance = Math.sqrt(dx * dx + dy * dy);
                                if (distance < circle.radius) {
                                    // Cursor is inside this circle - manually trigger hover growth
                                    console.log(`🎬 Cursor already inside ${circle.id}, triggering hover`);
                                    
                                    // Mark as hovered
                                    circleHoverStates.set(circle, true);
                                    
                                    // Update anchor to current position and reset physics velocity
                                    circle.setAnchor(circle.x, circle.y, true);
                                    
                                    // Get floating state and sync its current position to match anchor
                                    const floatingState = floatingStates.get(circle);
                                    if (floatingState) {
                                        floatingState.currentX = 0;
                                        floatingState.currentY = 0;
                                        floatingState.velocityX = 0;
                                        floatingState.velocityY = 0;
                                    }
                                    
                                    // Trigger hover growth animation
                                    gsap.to(circle, {
                                        radius: circleGrowthRadius,
                                        duration: 0.3,
                                        ease: "power2.out",
                                        onUpdate: () => {
                                            circle.setRadius(circle.radius);
                                        }
                                    });
                                }
                            });
                    }
                } : undefined
            });
        });
    };
    
    // ===== CREATE GRAPHICS =====
    // Add your fluid graphics here
    
    // ===== CREATE IBM FONT TEXT USING UTILITY =====
    console.log('🔤 Creating IBM font text using utility...');
    
    // Get the HTML overlay manager from the engine (full resolution rendering)
    const htmlOverlay = engine.getHtmlOverlayManager();
    
    // Also get the Pixi overlay container for components that still need it (like paragraphs)
    const overlayContainer = engine.getOverlayContainer();
    
    if (!overlayContainer) {
        console.warn('⚠️ Overlay container not available from engine');
    }

    // ===== REUSABLE DASHED CIRCLE & CORNER TEXT SYSTEM =====
    
    // Configuration for dashed circles and corner text (shared by all circles)
    const dashedCircleConfig = {
        radiusOutOffset: 0,          // Offset from circle radius when outside (default: same as circle)
        radiusInOffset: 20,          // Offset from circle radius when inside (growth amount)
        dashLengthOut: 0,            // Dash length when outside (invisible)
        gapLengthOut: 30,            // Gap length when outside
        dashLengthIn: 12,            // Dash length when inside (visible)
        gapLengthIn: 20,             // Gap length when inside
        strokeWidth: 1.5,            // SVG stroke width
        strokeColor: '#000000',      // SVG stroke color
        cornerTextPadding: 0,       // Distance from circle edge to text
        cornerText: '(click)',       // Text to display
        fontSize: '16px',            // Font size for corner text
        lineHeight: '1.2',           // Line height for corner text (1.2x)
        fontFamily: '"EB Garamond", serif',
        textColor: '#000000',        // Text color
        animationDuration: 0.6,      // Animation duration in seconds
    };
    
    // Interface for circle overlay data
    interface CircleOverlay {
        svgContainer: SVGSVGElement;
        dashedCircleElement: SVGCircleElement;
        cornerTextElement: HTMLDivElement;
        dashState: { dashLength: number; gapLength: number; radius: number };
        wasInsideRadius: boolean;
        updateFn: () => void;
    }
    
    // Storage for all circle overlays
    const circleOverlays = new Map<LinkCircle, CircleOverlay>();
    
    // Helper function to create dashed circle and corner text for a circle
    const createCircleOverlay = (circle: LinkCircle, circleRadius: number, cornerText: string): CircleOverlay => {
    const svgNS = 'http://www.w3.org/2000/svg';
        
        // Create SVG container for dashed circle
    const svgContainer = document.createElementNS(svgNS, 'svg');
    svgContainer.style.position = 'absolute';
    svgContainer.style.pointerEvents = 'none';
    svgContainer.style.overflow = 'visible';
    svgContainer.setAttribute('width', '1');
    svgContainer.setAttribute('height', '1');
    
    const dashedCircleElement = document.createElementNS(svgNS, 'circle');
    dashedCircleElement.setAttribute('cx', '0');
    dashedCircleElement.setAttribute('cy', '0');
    dashedCircleElement.setAttribute('fill', 'none');
        dashedCircleElement.setAttribute('stroke', dashedCircleConfig.strokeColor);
        dashedCircleElement.setAttribute('stroke-width', dashedCircleConfig.strokeWidth.toString());
    
    svgContainer.appendChild(dashedCircleElement);
    htmlOverlay.overlayElement.appendChild(svgContainer);
    
        // Create corner text element
    const cornerTextElement = document.createElement('div');
        cornerTextElement.innerHTML = cornerText.replace(/\n/g, '<br>');
    cornerTextElement.style.position = 'absolute';
        cornerTextElement.style.fontFamily = dashedCircleConfig.fontFamily;
        cornerTextElement.style.fontSize = dashedCircleConfig.fontSize;
        cornerTextElement.style.lineHeight = dashedCircleConfig.lineHeight;
        cornerTextElement.style.color = dashedCircleConfig.textColor;
    cornerTextElement.style.pointerEvents = 'none';
    cornerTextElement.style.whiteSpace = 'pre';
    cornerTextElement.style.opacity = '0'; // Hidden initially, will fade in via GSAP
    
    htmlOverlay.overlayElement.appendChild(cornerTextElement);
    
        // Initialize dash state
        const radiusOut = circleRadius + dashedCircleConfig.radiusOutOffset;
        const radiusIn = circleRadius + dashedCircleConfig.radiusInOffset;
        const dashState = {
            dashLength: dashedCircleConfig.dashLengthOut,
            gapLength: dashedCircleConfig.gapLengthOut,
            radius: radiusOut
        };
        
        // Update function for this circle's overlay
        const updateFn = () => {
        queueOverlayUpdate(htmlOverlay, () => {
            const pixiToViewportScale = window.innerWidth / app.renderer.width;
            const radiusViewport = dashState.radius * pixiToViewportScale;
            
                // Update SVG circle
            dashedCircleElement.setAttribute('r', radiusViewport.toString());
            
            const dashLengthViewport = dashState.dashLength * pixiToViewportScale;
            const gapLengthViewport = dashState.gapLength * pixiToViewportScale;
            const dashArray = dashLengthViewport > 0 
                ? `${dashLengthViewport} ${gapLengthViewport}`
                    : '0 1000';
            
            dashedCircleElement.setAttribute('stroke-dasharray', dashArray);
            
                const strokeWidthViewport = dashedCircleConfig.strokeWidth * pixiToViewportScale;
            dashedCircleElement.setAttribute('stroke-width', strokeWidthViewport.toString());
            
                // Update SVG position
                const pixiX = circle.x + circle.body.x;
                const pixiY = circle.y + circle.body.y;
            
            const viewportPos = {
                x: (pixiX / app.renderer.width) * window.innerWidth,
                y: (pixiY / app.renderer.height) * window.innerHeight
            };
            
            svgContainer.style.left = `${viewportPos.x}px`;
            svgContainer.style.top = `${viewportPos.y}px`;
                
                // Update corner text position (dynamic based on circle radius)
                // Position is at radius distance right and down from center, plus padding
                const currentCircleRadius = circle.radius;
                const textOffsetDistance = currentCircleRadius + dashedCircleConfig.cornerTextPadding;
                
                // Position at bottom-right (radius right, radius down from center)
                const textPixiX = circle.x + circle.body.x + textOffsetDistance;
                const textPixiY = circle.y + circle.body.y + textOffsetDistance;
                
                const textViewportPos = {
                    x: (textPixiX / app.renderer.width) * window.innerWidth,
                    y: (textPixiY / app.renderer.height) * window.innerHeight
                };
                
                cornerTextElement.style.left = `${textViewportPos.x}px`;
                cornerTextElement.style.top = `${textViewportPos.y}px`;
        });
    };

    // Initial update
        updateFn();
        
        return {
            svgContainer,
            dashedCircleElement,
            cornerTextElement,
            dashState,
            wasInsideRadius: false,
            updateFn
        };
    };
    
    // Create overlays for all procedural circles
    proceduralCircles.forEach(({ circle, originalRadius, label }) => {
        const overlay = createCircleOverlay(circle, originalRadius, label);
        circleOverlays.set(circle, overlay);
    });
    
    // Create overlay for center circle
    const centerCircleOverlay = createCircleOverlay(centerCircle, centerCircleRadius, '<i>fig.center</i>\n<b>Center Circle</b>');
    circleOverlays.set(centerCircle, centerCircleOverlay);
    
    // Animate corner text fade-in with 2.5s delay and 3s duration (starts early, before circles finish)
    circleOverlays.forEach((overlay) => {
        gsap.to(overlay.cornerTextElement, {
            opacity: 1,
            duration: 3.0,
            delay: 2.5,
            ease: "power2.inOut"
        });
    });
    
    // Initialize floating states, hover states, and press states for all procedural circles
    proceduralCircles.forEach(({ circle }) => {
        floatingStates.set(circle, createFloatingState());
        circleHoverStates.set(circle, false);
        circlePressStates.set(circle, false);
    });
    
    // Initialize hover state for center circle (no floating for center circle)
    circleHoverStates.set(centerCircle, false);
    circlePressStates.set(centerCircle, false);
    
    
    
    // ===== MAIN UPDATE LOOP =====
    const updateFrame = () => {
        const mouse = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
        
        // Trigger circle entrance animations on first mouse movement
        if (!circleManifestoActivated && mouse.x !== undefined && mouse.y !== undefined) {
            circleManifestoActivated = true;
            startCirclesAnimation();
        }
        
        // Update dynamic blur map with mouse position
        dynamicBlurMap.updateDynamicBlurMap(mouse.x, mouse.y);
        
        // Update link circles to detect links/unlinks (only after animation is complete)
        if (initialAnimationComplete) {
            // Force all procedural circles to link with center circle
            if (centerCircleAnimated) {
                proceduralCircles.forEach(({ circle }) => {
                    // Force bidirectional link if not already linked
                    if (!circle.linked.has(centerCircle)) {
                        circle.linked.add(centerCircle);
                        centerCircle.linked.add(circle);
                    }
                });
            }
            
            lineLinkCircles(container, {
                waistWidth: width,
                fillColor: 0xffffff,
                pulledIntensity: 40,
                minWidthReachThreshold: minWidthReachThreshold
            });
        }
        
        // Update physics for all circles with physics config
        if (mouse.x !== undefined && mouse.y !== undefined) {
            // Update physics for procedural circles
            proceduralCircles.forEach(({ circle }) => {
                const isHovered = circleHoverStates.get(circle) || false;
                circle.updatePhysics(mouse.x, mouse.y, { skipReturnToAnchor: isHovered });
            });
            
            // Update physics for center circle
            const centerCircleHovered = circleHoverStates.get(centerCircle) || false;
            centerCircle.updatePhysics(mouse.x, mouse.y, { skipReturnToAnchor: centerCircleHovered });
        }
        
        // Apply floating animation to all circles
        floatingStates.forEach((state, circle) => {
            // Skip if circle is hovered (pause floating animation)
            const isHovered = circleHoverStates.get(circle) || false;
            if (isHovered) {
                return; // Floating paused - maintains current position
            }
            
            const deltaTime = 0.016; // Assume ~60fps (16ms per frame)
            
            // Update timer and pick new random target when timer expires
            state.changeTimer -= deltaTime;
            if (state.changeTimer <= 0) {
                // Pick a new random target within the floating radius
                const angle = Math.random() * Math.PI * 2;
                const distance = Math.random() * floatingConfig.radius;
                
                state.targetX = Math.cos(angle) * distance;
                state.targetY = Math.sin(angle) * distance;
                
                // Reset timer with some randomness
                state.changeTimer = state.changeInterval + (Math.random() - 0.5);
            }
            
            // Calculate force toward target (spring physics)
            const dx = state.targetX - state.currentX;
            const dy = state.targetY - state.currentY;
            
            // Apply spring force with smoothness factor
            const springForce = floatingConfig.speed / floatingConfig.smoothness;
            state.velocityX += dx * springForce;
            state.velocityY += dy * springForce;
            
            // Apply damping (higher smoothness = more damping = smoother motion)
            const damping = 1.0 - (0.1 / floatingConfig.smoothness);
            state.velocityX *= damping;
            state.velocityY *= damping;
            
            // Update current position with velocity
            state.currentX += state.velocityX;
            state.currentY += state.velocityY;
            
            // Get anchor position and apply floating offset
            const anchor = circle.getAnchor();
            
            // Set circle position (anchor + floating offset)
            circle.x = anchor.x + state.currentX;
            circle.y = anchor.y + state.currentY;
        });
        
        // Update overlays for all circles and check cursor proximity
        circleOverlays.forEach((overlay, circle) => {
            // Get circle's current radius (accounts for hover growth)
            const circleRadius = circle.radius;
            
            // Always sync dashed circle radius to current circle radius + constant offset
            overlay.dashState.radius = circleRadius + dashedCircleConfig.radiusInOffset;
            
            // Calculate distance between circle and mouse cursor
            const dx = mouse.x - circle.x;
            const dy = mouse.y - circle.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
            const isWithinRadius = distance < circle.radius;
            
            // Always update HTML overlay positions every frame (for text tracking)
            requestAnimationFrame(overlay.updateFn);
            
            // Animate dash pattern when entering/exiting the radius (only after animation complete)
            if (overlaysActive && circle.parent !== null && initialAnimationComplete) {
                if (isWithinRadius && !overlay.wasInsideRadius) {
                // Just entered the radius - animate to "in" state
                    gsap.killTweensOf(overlay.dashState);
                    gsap.to(overlay.dashState, {
                        dashLength: dashedCircleConfig.dashLengthIn,
                        gapLength: dashedCircleConfig.gapLengthIn,
                        duration: dashedCircleConfig.animationDuration,
                    ease: "power2.out",
                        onUpdate: () => { requestAnimationFrame(overlay.updateFn); }
                    });
                    overlay.wasInsideRadius = true;
                } else if (!isWithinRadius && overlay.wasInsideRadius) {
                // Just exited the radius - animate to "out" state
                    gsap.killTweensOf(overlay.dashState);
                    gsap.to(overlay.dashState, {
                        dashLength: dashedCircleConfig.dashLengthOut,
                        gapLength: dashedCircleConfig.gapLengthOut,
                        duration: dashedCircleConfig.animationDuration/2,
                    ease: "power2.in",
                        onUpdate: () => { requestAnimationFrame(overlay.updateFn); }
                    });
                    overlay.wasInsideRadius = false;
                }
            }
        });
    };
    
    // Store update functions on container for external access
    container.updateBlurMapPosition = updateFrame;
    
    // ===== INITIALIZATION =====
    
    // Set up initial position
    updateFrame();
    
    // Optional: Add any custom initialization logic here
    
    console.log('🎬 Interdisciplinary idea 2 scene container created with', container.children.length, 'children');
    return container;
}

// ===== SCENE CONFIGURATION =====
// Customize this configuration for your interdisciplinary idea 2 scene's needs
const SCENE_CONFIG: SceneConfig = {
    // Rive and overlay URLs
    riveFileUrl: getAssetUrl('rive/new_landing.riv'),
    overlayImageUrl: getAssetUrl('Seamless_01_CompBW.jpeg'),
    
    // Rendering scales for different passes
    scaleRiveMain: DEFAULT_SCENE_CONFIG.scaleRiveMain,
    scaleRiveShading: DEFAULT_SCENE_CONFIG.scaleRiveShading,
    scaleRiveBlurMap: DEFAULT_SCENE_CONFIG.scaleRiveBlurMap,
    scaleRiveOverlay: 1,
    scaleBlob: DEFAULT_SCENE_CONFIG.scaleBlob,
    scaleBlurred: DEFAULT_SCENE_CONFIG.scaleBlurred,
    scaleBlurMapPixi: DEFAULT_SCENE_CONFIG.scaleBlurMapPixi,
    
    // Layer control flags
    enableRive: false,         // Rive is used for fluid animations
    useRive: true,            // Enable Rive for fluid animations
    usePixi: true,            // Keep Pixi enabled for custom graphics
    riveOnTop: false,
    
    // Animation stage control
    animationStage: DEFAULT_SCENE_CONFIG.animationStage,
    
    // PIXI Application settings
    backgroundColor: DEFAULT_SCENE_CONFIG.backgroundColor,
    powerPreference: DEFAULT_SCENE_CONFIG.powerPreference,
    
// Blob Pass Configuration
blobBlurRadius: 20,
blobBlurQuality: 12,
blobMatteThreshold: 0.25,
blobMatteFeather: 0.01,
    blobDownscale: DEFAULT_SCENE_CONFIG.blobDownscale,
    
   // Wobble Pass Configuration
   wobbleStrengthPx: 0,
   wobbleScale: 0.01,
   wobbleFPS: 0,
    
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
        console.log('🎬 Mounting interdisciplinary idea 2 scene to node:', node);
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
