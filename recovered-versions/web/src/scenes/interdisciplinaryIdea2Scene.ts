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
    
    // ===== ANIMATION STAGE VISIBILITY CONTROL =====
    // Scene is only visible when animationStage === 4
    const currentStage = engine.getAnimationStage();
    const isStage4 = currentStage === 4;
    
    // Create a wrapper container for scene content
    const visibilityWrapper = new PIXI.Container();
    container.addChild(visibilityWrapper);
    
    // Track previous animation stage to detect changes
    let previousAnimationStage = currentStage;
    
    // Store reference to HTML overlay manager for visibility control
    const htmlOverlay = engine.getHtmlOverlayManager();
    
    // ===== SCENE PARAMETERS =====
    // Customize these values to create your landing page scene
    
    // Procedural circle generation parameters
    const numberOfCircles = 7; // Default number of circles to generate
    const circleRadius = 30; // Base radius for all circles
    const centerCircleRadius = 25; // radius for center circle
    const ringRadius = 300; // Radius of the ring to arrange circles on
    
    const width = 6; // waist width
    const unlinkThreshold = 1000;
    const minWidthReachThreshold = 0;
    
    // Circle hover growth parameters
    const circleGrowthRadius = 60; // Target radius when hovering
    
    // Circle hover size pulse parameters
    const sizePulseAmount = 4; // How much to pulse (±px from growth radius)
    const sizePulseDuration = 0.8; // Duration of one pulse cycle (seconds)
    
    // Circle floating animation parameters
    const floatingConfig = {
        radius: 20,           // Maximum distance to float from anchor (in pixels)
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
    
    // Track size pulse tweens for hovered circles
    const circlePulseTweens = new Map<LinkCircle, gsap.core.Tween>();
    
    // Shading pulse state for hovered circles (supports multiple pulses)
    type Pulse = { graphic: PIXI.Graphics; tween?: gsap.core.Tween; firstRun: boolean };
    type ShadingPulseState = { cancelled: boolean; pulses: Pulse[]; colorIndex: number; palette: number[] };
    const shadingPulseStates = new Map<LinkCircle, ShadingPulseState>();
    
    // Generalized pulse configuration
    const pulseConfig = {
        count: 10,                 // number of simultaneous pulses (evenly phase-shifted)
        speedPxPerSec: 200,       // travel speed
        fadeInEndT: 0.2,          // opacity ramp up end (0-1)
        fadeOutStartT: 0.8,       // opacity ramp down start (0-1)
        colorSets: [
            [                 // pulse colors cycled in order
                new PIXI.Color('rgb(77, 60, 60)').toNumber(),
                new PIXI.Color('rgb(99, 91, 68)').toNumber(),
                new PIXI.Color('rgb(145, 137, 111)').toNumber(),
                new PIXI.Color('rgb(202, 158, 119)').toNumber(),
                new PIXI.Color('rgb(236, 187, 187)').toNumber(),
                new PIXI.Color('rgb(248, 154, 125)').toNumber()
            ],
            [                 // pulse colors cycled in order
                new PIXI.Color('rgb(30, 54, 43)').toNumber(),
                new PIXI.Color('rgb(52, 66, 65)').toNumber(),
                new PIXI.Color('rgb(140, 201, 185)').toNumber(),
                new PIXI.Color('rgb(181, 227, 245)').toNumber(),
                new PIXI.Color('rgb(229, 240, 247)').toNumber()
            ],
            [                 // pulse colors cycled in order
                new PIXI.Color('rgb(39, 74, 58)').toNumber(),
                new PIXI.Color('rgb(129, 151, 134)').toNumber(),
                new PIXI.Color('rgb(182, 202, 178)').toNumber(),
                new PIXI.Color('rgb(181, 245, 226)').toNumber(),
                new PIXI.Color('rgb(213, 225, 242)').toNumber()
            ],
            [                 // pulse colors cycled in order
                new PIXI.Color('rgb(3, 34, 20)').toNumber(),
                new PIXI.Color('rgb(6, 25, 59)').toNumber(),
                new PIXI.Color('rgb(3, 43, 37)').toNumber(),
                new PIXI.Color('rgb(3, 78, 55)').toNumber(),
                new PIXI.Color('rgb(6, 30, 64)').toNumber()
            ],
        ] as number[][] // optional: per-circle palettes; loops if fewer than circles
    };

    // Assign a stable palette index per circle
    const circlePaletteIndexMap = new Map<LinkCircle, number>();
    
    const startShadingPulse = (source: LinkCircle) => {
        let state = shadingPulseStates.get(source);
        if (state) {
            state.cancelled = false;
            return;
        }
        // Select palette for this circle: prefer colorSets; fallback to single colors array; default black
        const sets = (pulseConfig.colorSets && pulseConfig.colorSets.length > 0)
            ? pulseConfig.colorSets
            : [[0x000000]];
        const circleIdx = circlePaletteIndexMap.get(source) ?? 0;
        const palette = sets[circleIdx % sets.length];
        state = { cancelled: false, pulses: [], colorIndex: 0, palette };
        shadingPulseStates.set(source, state);

        const cleanupPulse = (st: ShadingPulseState, pulse: Pulse) => {
            if (pulse.tween) pulse.tween.kill();
            if (pulse.graphic.parent) pulse.graphic.parent.removeChild(pulse.graphic);
            pulse.graphic.destroy();
            const idx = st.pulses.indexOf(pulse);
            if (idx >= 0) st.pulses.splice(idx, 1);
            if (st.pulses.length === 0) {
                // Remove state entry when all pulses are cleaned
                for (const [k, v] of shadingPulseStates.entries()) {
                    if (v === st) {
                        shadingPulseStates.delete(k);
                        break;
                    }
                }
            }
        };

        // Helper to run one pulse instance (looping) with optional initial phase delay (fraction of duration)
        const runOnce = (pulse: Pulse, phaseDelay: number) => {
            if (!state || state.cancelled) return;

            // Use GLOBAL positions to ensure correct start/end on first loop, then map to container-local
            const sourceGlobal = (source.body as any)?.getGlobalPosition ? (source.body as any).getGlobalPosition() : source.getGlobalPosition();
            const centerGlobal = (centerCircle.body as any)?.getGlobalPosition ? (centerCircle.body as any).getGlobalPosition() : centerCircle.getGlobalPosition();

            // Direction from center to source (normalized)
            let dirX = sourceGlobal.x - centerGlobal.x;
            let dirY = sourceGlobal.y - centerGlobal.y;
            const dirLen = Math.sqrt(dirX * dirX + dirY * dirY) || 1;
            dirX /= dirLen;
            dirY /= dirLen;

            // Use growth radius for the first loop, then live radius for subsequent loops
            const effectiveSourceRadius = pulse.firstRun ? circleGrowthRadius : source.radius;

            // WORLD start at source circumference farthest from center; WORLD end at center circumference farthest from source
            const startWorld = new PIXI.Point(sourceGlobal.x + dirX * effectiveSourceRadius, sourceGlobal.y + dirY * effectiveSourceRadius);
            const targetWorld = new PIXI.Point(centerGlobal.x - dirX * centerCircle.radius, centerGlobal.y - dirY * centerCircle.radius);

            // Convert WORLD -> visibility wrapper-local for drawing
            const startLocal = visibilityWrapper.toLocal(startWorld);
            const targetLocal = visibilityWrapper.toLocal(targetWorld);

            const startX = startLocal.x;
            const startY = startLocal.y;
            const targetX = targetLocal.x;
            const targetY = targetLocal.y;
            const dx = targetX - startX;
            const dy = targetY - startY;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;

            // Redraw circle to effective source radius with current color
            pulse.graphic.clear();
            const paletteArr = state.palette && state.palette.length > 0 ? state.palette : [0x000000];
            const currentColor = paletteArr[state.colorIndex % paletteArr.length];
            // Advance shared color index for this circle for the next pulse iteration
            state.colorIndex = (state.colorIndex + 1) % paletteArr.length;
            pulse.graphic.beginFill(currentColor);
            pulse.graphic.drawCircle(0, 0, effectiveSourceRadius);
            pulse.graphic.endFill();
            pulse.graphic.position.set(startX, startY);
            pulse.graphic.alpha = 0;

            // Speed-based duration (px/sec)
            const duration = dist / pulseConfig.speedPxPerSec;
            const progress = { t: 0 };
            pulse.tween = gsap.to(progress, {
                t: 1,
                duration,
                ease: 'linear',
                delay: phaseDelay * duration,
                onUpdate: () => {
                    const t = progress.t;
                    pulse.graphic.x = startX + dx * t;
                    pulse.graphic.y = startY + dy * t;
                    // Opacity profile: 0-20% fade in, 20-80% hold, 80-100% fade out
                    if (t <= pulseConfig.fadeInEndT) pulse.graphic.alpha = t / pulseConfig.fadeInEndT;
                    else if (t >= pulseConfig.fadeOutStartT) pulse.graphic.alpha = (1 - t) / (1 - pulseConfig.fadeOutStartT);
                    else pulse.graphic.alpha = 1;
                },
                onComplete: () => {
                    if (!state) return;
                    if (state.cancelled) {
                        cleanupPulse(state, pulse);
                    } else {
                        // Subsequent runs use live radius
                        pulse.firstRun = false;
                        runOnce(pulse, 0);
                    }
                }
            });
        };

        // Create N phase-shifted pulses
        for (let i = 0; i < pulseConfig.count; i++) {
            const graphic = createTaggedGraphics('shading');
            graphic.alpha = 0;
            visibilityWrapper.addChild(graphic);
            const pulse: Pulse = { graphic, firstRun: true };
            state.pulses.push(pulse);
            const phase = i / pulseConfig.count; // evenly spaced [0,1)
            runOnce(pulse, phase);
        }
    };
    
    const stopShadingPulse = (source: LinkCircle) => {
        const state = shadingPulseStates.get(source);
        if (!state) return;
        state.cancelled = true;
        // Cancel pulses that haven't started; let active ones finish and clean themselves
        for (const pulse of [...state.pulses]) {
            const tween = pulse.tween;
            const started = !!tween && ((typeof tween.progress === 'function' && tween.progress() > 0) || (typeof (tween as any).isActive === 'function' && (tween as any).isActive()));
            if (!started) {
                if (tween) tween.kill();
                if (pulse.graphic.parent) pulse.graphic.parent.removeChild(pulse.graphic);
                pulse.graphic.destroy();
                const idx = state.pulses.indexOf(pulse);
                if (idx >= 0) state.pulses.splice(idx, 1);
            }
        }
        if (state.pulses.length === 0) shadingPulseStates.delete(source);
    };
    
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
    visibilityWrapper.addChild(dynamicBlurMap.container);
    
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
        targetX: number;
        targetY: number;
        url?: string;
    }
    
    // Array to store all procedural circles
    const proceduralCircles: ProceduralCircle[] = [];
    
    // Shared physics config for all circles
    const sharedPhysicsConfig: LinkCirclePhysicsConfig = {
        followStrength: 0.15,
        maxOffset: 96, // 60 * 1.6 = 96
        acceleration: 0.08,
        damping: 0.85,
        returnForce: 0.05,
        returnDamping: 0.9
    };
    
    // ===== CREATE LINK CIRCLES =====
    // Set initial radius based on animation stage (0 if not visible, full size if visible)
    const initialCenterRadius = 0;
    const initialCircleRadius = 0;

    // Center circle with physics (gently follows cursor)
    const centerCircle = new LinkCircle(centerX, centerY, initialCenterRadius, 0xffffff, unlinkThreshold, 'Center', sharedPhysicsConfig);
    centerCircle.setAnchor(centerX, centerY, true);
    
    // Generate circles
    for (let i = 0; i < numberOfCircles; i++) {
        const position = generateCirclePosition(i, numberOfCircles);
        const circle = new LinkCircle(
            centerX,
            centerY,
            initialCircleRadius,
            0xffffff,
            unlinkThreshold,
            `Circle${i}`,
            sharedPhysicsConfig
        );
        
        circle.setAnchor(position.x, position.y, true);
        
        proceduralCircles.push({
            circle,
            originalRadius: circleRadius,
            label: `<i>fig.${i + 1}</i>\n<b>Circle ${i + 1}</b>`,
            targetX: position.x,
            targetY: position.y
        });
    }
    
    // First circle is special - it triggers the main animation (like manifesto)
    const mainCircle = proceduralCircles[0];
    
    // Add all circles to visibility wrapper
    proceduralCircles.forEach(({ circle }) => {
        visibilityWrapper.addChild(circle);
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
            
            // Kill any existing pulse tween before starting new hover
            const existingPulse = circlePulseTweens.get(circle);
            if (existingPulse) {
                existingPulse.kill();
                circlePulseTweens.delete(circle);
            }
            
            gsap.to(circle, {
                radius: circleGrowthRadius,
                duration: 0.3,
                ease: "power2.out",
                onUpdate: () => {
                    circle.setRadius(circle.radius);
                },
                onComplete: () => {
                    // Only start pulse if still hovered
                    if (!circleHoverStates.get(circle)) return;
                    
                    // Start sharp pulse animation after growth completes
                    const pulseTween = gsap.to(circle, {
                        radius: circleGrowthRadius + sizePulseAmount,
                        duration: sizePulseDuration / 2,
                        ease: "power4.inOut",
                        yoyo: true,
                        repeat: -1,
                onUpdate: () => {
                    circle.setRadius(circle.radius);
                        }
                    });
                    circlePulseTweens.set(circle, pulseTween);
                }
            });
            
            // Start shading pulse towards center while hovered
            startShadingPulse(circle);
        });
        
        circle.on('pointerout', () => {
            // Don't allow hover out until initial animation is complete
            if (!initialAnimationComplete) return;
            
            // Stop size pulse tween
            const pulseTween = circlePulseTweens.get(circle);
            if (pulseTween) {
                pulseTween.kill();
                circlePulseTweens.delete(circle);
            }
            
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
            
            // Stop shading pulse when hover ends
            stopShadingPulse(circle);
        });
    };
    
    // Add hover growth to all procedural circles and assign palette index per circle
    proceduralCircles.forEach(({ circle, originalRadius }, index) => {
        circlePaletteIndexMap.set(circle, index);
        addHoverGrowth(circle, originalRadius, index === 0); // First circle is main circle
    });
    
    // Add hover growth to center circle (assign palette index as last)
    circlePaletteIndexMap.set(centerCircle, proceduralCircles.length);
    addHoverGrowth(centerCircle, centerCircleRadius, false);
    
    // Override center circle hover behavior to trigger shading for ALL circles
    centerCircle.off('pointerover'); // Remove default handler
    centerCircle.off('pointerout');  // Remove default handler
    
    centerCircle.on('pointerover', () => {
        // Don't allow hover until initial animation is complete
        if (!initialAnimationComplete) return;
        
        // Don't allow hover during press
        if (circlePressStates.get(centerCircle)) return;
        
        // Mark center circle as hovered
        circleHoverStates.set(centerCircle, true);
        
        // Update anchor to current position and reset physics velocity for center circle
        centerCircle.setAnchor(centerCircle.x, centerCircle.y, true);
        
        // Kill any existing pulse tween before starting new hover
        const existingCenterPulse = circlePulseTweens.get(centerCircle);
        if (existingCenterPulse) {
            existingCenterPulse.kill();
            circlePulseTweens.delete(centerCircle);
        }
        
        // Grow center circle
        gsap.to(centerCircle, {
            radius: circleGrowthRadius,
            duration: 0.3,
            ease: "power2.out",
            onUpdate: () => {
                centerCircle.setRadius(centerCircle.radius);
            },
            onComplete: () => {
                // Only start pulse if still hovered
                if (!circleHoverStates.get(centerCircle)) return;
                
                // Start sharp pulse animation after growth completes
                const pulseTween = gsap.to(centerCircle, {
                    radius: circleGrowthRadius + sizePulseAmount,
                    duration: sizePulseDuration / 2,
                    ease: "power4.inOut",
                    yoyo: true,
                    repeat: -1,
                    onUpdate: () => {
                        centerCircle.setRadius(centerCircle.radius);
                    }
                });
                circlePulseTweens.set(centerCircle, pulseTween);
            }
        });
        
        // Start shading pulse for center circle
        startShadingPulse(centerCircle);
        
        // Start shading pulse for ALL procedural circles
        proceduralCircles.forEach(({ circle }) => {
            startShadingPulse(circle);
        });
    });
    
    centerCircle.on('pointerout', () => {
        // Don't allow hover out until initial animation is complete
        if (!initialAnimationComplete) return;
        
        // Stop size pulse tween for center circle
        const pulseTween = circlePulseTweens.get(centerCircle);
        if (pulseTween) {
            pulseTween.kill();
            circlePulseTweens.delete(centerCircle);
        }
        
        // Mark center circle as not hovered
        circleHoverStates.set(centerCircle, false);
        
        // Shrink center circle back
        gsap.to(centerCircle, {
            radius: centerCircleRadius,
            duration: 0.6,
            ease: "power2.inOut",
                                        onUpdate: () => {
                centerCircle.setRadius(centerCircle.radius);
            }
        });
        
        // Stop shading pulse for center circle
        stopShadingPulse(centerCircle);
        
        // Stop shading pulse for ALL procedural circles
        proceduralCircles.forEach(({ circle }) => {
            stopShadingPulse(circle);
        });
    });
    
    // Track if overlays should be active (for corner text)
    let overlaysActive = true;
    
    // Add center circle to visibility wrapper (procedural circles already added)
    visibilityWrapper.addChild(centerCircle);
    
    // ===== ESTABLISH LINKS FROM THE START =====
    // Force all procedural circles to link with center circle immediately
    proceduralCircles.forEach(({ circle }) => {
        circle.linked.add(centerCircle);
        centerCircle.linked.add(circle);
    });
    
    // ===== SCENE INITIALIZATION =====
    // Mark everything as ready since circles are at full size from the start
    let circlesAnimationStarted = false;
    const startCirclesAnimation = () => {
        if (circlesAnimationStarted) return;
        circlesAnimationStarted = true;
        circleManifestoSpawned = true; // Mark as spawned so interactions work
        centerCircleAnimated = true;
        initialAnimationComplete = true;
        console.log('🎬 Scene initialized');
    };
    
    // ===== CREATE GRAPHICS =====
    // Add your fluid graphics here
    
    // ===== CREATE IBM FONT TEXT USING UTILITY =====
    console.log('🔤 Creating IBM font text using utility...');
    
    // Get the Pixi overlay container for components that still need it (like paragraphs)
    const overlayContainer = engine.getOverlayContainer();
    
    if (!overlayContainer) {
        console.warn('⚠️ Overlay container not available from engine');
    }

    // ===== CORNER TEXT SYSTEM =====
    
    // Configuration for corner text (shared by all circles)
    const cornerTextConfig = {
        cornerTextPadding: 0,       // Distance from circle edge to text
        cornerText: '(click)',       // Text to display
        fontSize: '16px',            // Font size for corner text
        lineHeight: '1.2',           // Line height for corner text (1.2x)
        fontFamily: '"EB Garamond", serif',
        textColor: '#000000',        // Text color
    };
    
    // Interface for circle overlay data
    interface CircleOverlay {
        cornerTextElement: HTMLDivElement;
        updateFn: () => void;
    }
    
    // Storage for all circle overlays
    const circleOverlays = new Map<LinkCircle, CircleOverlay>();
    
    // Helper function to create corner text for a circle
    const createCircleOverlay = (circle: LinkCircle, circleRadius: number, cornerText: string): CircleOverlay => {
        // Create corner text element
        const cornerTextElement = document.createElement('div');
        cornerTextElement.innerHTML = cornerText.replace(/\n/g, '<br>');
        cornerTextElement.style.position = 'absolute';
        cornerTextElement.style.fontFamily = cornerTextConfig.fontFamily;
        cornerTextElement.style.fontSize = cornerTextConfig.fontSize;
        cornerTextElement.style.lineHeight = cornerTextConfig.lineHeight;
        cornerTextElement.style.color = cornerTextConfig.textColor;
        cornerTextElement.style.pointerEvents = 'none';
        cornerTextElement.style.whiteSpace = 'pre';
        cornerTextElement.style.opacity = '0'; // Hidden initially, will fade in via GSAP
        
        htmlOverlay.overlayElement.appendChild(cornerTextElement);
        
        // Update function for this circle's overlay
        const updateFn = () => {
            queueOverlayUpdate(htmlOverlay, () => {
                // Update corner text position (dynamic based on circle radius)
                // Position is at radius distance right and down from center, plus padding
                const currentCircleRadius = circle.radius;
                const textOffsetDistance = currentCircleRadius + cornerTextConfig.cornerTextPadding;
                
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
            cornerTextElement,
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
    
    // Set initial corner text opacity based on animation stage
    circleOverlays.forEach((overlay) => {
        overlay.cornerTextElement.style.opacity = '0';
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
    
    let entranceTimeline: gsap.core.Timeline | null = null;
    let collapseTimeline: gsap.core.Timeline | null = null;

    const cancelEntrance = () => {
        if (entranceTimeline) {
            entranceTimeline.kill();
            entranceTimeline = null;
        }
    };

    const cancelCollapse = () => {
        if (collapseTimeline) {
            collapseTimeline.kill();
            collapseTimeline = null;
        }
    };

    const collapseCircles = ({ animate, updateOverlays }: { animate: boolean; updateOverlays: boolean }) => {
        cancelEntrance();
        cancelCollapse();

        if (!animate) {
            initialAnimationComplete = false;
            centerCircle.setRadius(0);
            centerCircle.x = centerX;
            centerCircle.y = centerY;

            proceduralCircles.forEach(({ circle }) => {
                circle.setRadius(0);
                circle.x = centerX;
                circle.y = centerY;
            });

            if (updateOverlays) {
                circleOverlays.forEach((overlay) => {
                    overlay.cornerTextElement.style.opacity = '0';
                });
            }
            return;
        }

        const timeline = gsap.timeline({ defaults: { ease: "power2.inOut" } });
        collapseTimeline = timeline;

        timeline.to(centerCircle, {
            radius: 0,
            x: centerX,
            y: centerY,
            duration: 0.6,
            onUpdate: () => centerCircle.setRadius(centerCircle.radius)
        }, 0);

        proceduralCircles.forEach(({ circle }, index) => {
            timeline.to(circle, {
                radius: 0,
                x: centerX,
                y: centerY,
                duration: 0.6,
                onUpdate: () => circle.setRadius(circle.radius)
            }, index * 0.05);
        });

        if (updateOverlays) {
            timeline.call(() => {
                circleOverlays.forEach((overlay) => {
                    overlay.cornerTextElement.style.opacity = '0';
                });
            });
        }

        timeline.call(() => {
            initialAnimationComplete = false;
            collapseTimeline = null;
        });
    };

    const expandCircles = ({ animate, updateOverlays, resumeFloating }: { animate: boolean; updateOverlays: boolean; resumeFloating: boolean }) => {
        cancelCollapse();
        cancelEntrance();

        if (!animate) {
            const anchor = centerCircle.getAnchor();
            centerCircle.setRadius(centerCircleRadius);
            centerCircle.x = anchor.x;
            centerCircle.y = anchor.y;

            proceduralCircles.forEach(({ circle, originalRadius, targetX, targetY }) => {
                circle.setRadius(originalRadius);
                circle.x = targetX;
                circle.y = targetY;
            });

            if (updateOverlays) {
                circleOverlays.forEach((overlay) => {
                    overlay.cornerTextElement.style.opacity = '1';
                });
            }

            initialAnimationComplete = resumeFloating;
            return;
        }

        const timeline = gsap.timeline({ defaults: { ease: "power2.out" } });
        entranceTimeline = timeline;

        const centerAnchor = centerCircle.getAnchor();
        centerCircle.x = centerX;
        centerCircle.y = centerY;
        centerCircle.setRadius(0);

        proceduralCircles.forEach(({ circle }) => {
            circle.x = centerX;
            circle.y = centerY;
            circle.setRadius(0);
        });

        timeline.to(centerCircle, {
            radius: centerCircleRadius,
            duration: 0.6,
            onUpdate: () => centerCircle.setRadius(centerCircle.radius)
        }, 0);

        proceduralCircles.forEach(({ circle, originalRadius }, index) => {
            timeline.to(circle, {
                radius: originalRadius,
                duration: 0.6,
                onUpdate: () => circle.setRadius(circle.radius)
            }, 0.1 + index * 0.05);
        });

        proceduralCircles.forEach(({ circle, targetX, targetY }, index) => {
            timeline.to(circle, {
                x: targetX,
                y: targetY,
                duration: 1.0,
                ease: "power3.out"
            }, 0.45 + index * 0.08);
        });

        timeline.to(centerCircle, {
            x: centerAnchor.x,
            y: centerAnchor.y,
            duration: 1.0,
            ease: "power3.out"
        }, 0.45 + proceduralCircles.length * 0.08);

        if (updateOverlays) {
            timeline.call(() => {
                circleOverlays.forEach((overlay) => {
                    overlay.cornerTextElement.style.opacity = '1';
                });
            });
        }

        timeline.call(() => {
            initialAnimationComplete = resumeFloating;
            entranceTimeline = null;
        });
    };

    const ensureStateForStage = (stage: number, animate: boolean) => {
        if (stage === 4) {
            expandCircles({ animate, updateOverlays: true, resumeFloating: true });
        } else {
            collapseCircles({ animate, updateOverlays: true });
        }
    };

    // Ensure initial state
    ensureStateForStage(currentStage, false);
    
    // ===== MAIN UPDATE LOOP =====
    const updateFrame = () => {
        // Monitor animation stage changes and animate visibility
        const currentAnimationStage = engine.getAnimationStage();
        if (currentAnimationStage !== previousAnimationStage) {
            previousAnimationStage = currentAnimationStage;
            console.log(`🎬 Animation stage changed to ${currentAnimationStage}, ${currentAnimationStage === 4 ? 'showing' : 'hiding'} scene`);
            ensureStateForStage(currentAnimationStage, true);
        }
        
        const mouse = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
        
        // Trigger circle entrance animations on first mouse movement
        if (!circleManifestoActivated && mouse.x !== undefined && mouse.y !== undefined) {
            circleManifestoActivated = true;
            startCirclesAnimation();
        }
        
        // Update dynamic blur map with mouse position
        dynamicBlurMap.updateDynamicBlurMap(mouse.x, mouse.y);
        
        // Keep links established between all circles and center
                proceduralCircles.forEach(({ circle }) => {
                    if (!circle.linked.has(centerCircle)) {
                        circle.linked.add(centerCircle);
                        centerCircle.linked.add(circle);
                    }
                });
            
        // Draw link connections (from the beginning)
        if (initialAnimationComplete) {
            lineLinkCircles(visibilityWrapper, {
                waistWidth: width,
                fillColor: 0xffffff,
                pulledIntensity: 40,
                minWidthReachThreshold: minWidthReachThreshold,
                onlyLinkCircles: [centerCircle, ...proceduralCircles.map(p => p.circle)]
            });
        }
        
        // Update physics for all circles with physics config (only when hovered)
        if (mouse.x !== undefined && mouse.y !== undefined) {
            // Update physics for procedural circles (only when hovered)
            proceduralCircles.forEach(({ circle }) => {
                const isHovered = circleHoverStates.get(circle) || false;
                const skipReturn = isHovered || !initialAnimationComplete;
                circle.updatePhysics(mouse.x, mouse.y, { skipReturnToAnchor: skipReturn });
            });
            
            // Update physics for center circle
            const centerCircleHovered = circleHoverStates.get(centerCircle) || false;
            const centerSkip = centerCircleHovered || !initialAnimationComplete;
            centerCircle.updatePhysics(mouse.x, mouse.y, { skipReturnToAnchor: centerSkip });
        }
        
        // Apply floating animation to all circles
        floatingStates.forEach((state, circle) => {
            // Skip if circle is hovered (pause floating animation) or entrance sequence not completed
            const isHovered = circleHoverStates.get(circle) || false;
            if (isHovered || !initialAnimationComplete) {
                const anchor = circle.getAnchor();
                circle.x = anchor.x;
                circle.y = anchor.y;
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
        
        // Update overlays for all circles (text positioning only)
        circleOverlays.forEach((overlay, circle) => {
            // Always update HTML overlay positions every frame (for text tracking)
            requestAnimationFrame(overlay.updateFn);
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
    blurredStrength: 20,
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
    shadingCloudColors: [
		new PIXI.Color('rgb(30, 35, 33)').toNumber(),
		new PIXI.Color('rgb(111, 119, 115)').toNumber(),
		new PIXI.Color('rgb(186, 196, 189)').toNumber(),
		new PIXI.Color('rgb(175, 188, 179)').toNumber(),
		new PIXI.Color('rgb(176, 187, 189)').toNumber(),
		new PIXI.Color('rgb(212,221,223)').toNumber()
	],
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
