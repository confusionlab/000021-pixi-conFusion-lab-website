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
import { LinkCircle, lineLinkCircles, type LinkCirclePhysicsConfig } from '../pixiGraphicComponents/linkCircle';
import { createVideoSprite, type VideoSpriteInstance } from '../pixiGraphicComponents/videoSprite';
import { queueOverlayUpdate } from '../pipeline/htmlOverlayManager';
import { gsap } from 'gsap';
import { interpolate } from 'polymorph-js';
import { parseSVG, makeAbsolute } from 'svg-path-parser';

// Helper function to split text into spans and animate them in
function animateTextIn(element: HTMLElement, options: { duration?: number; stagger?: number; delay?: number; ease?: string } = {}) {
    const { duration = 0.8, stagger = 0.02, delay = 0, ease = 'power2.out' } = options;
    
    // Check if already split (has data-split attribute)
    if (element.dataset.textSplit === 'true') {
        // Already split, just animate existing spans
        const existingSpans = element.querySelectorAll('span[data-word]');
        gsap.set(existingSpans, { opacity: 0, y: 10 });
        
        // Make container visible before animating words
        element.style.opacity = '1';
        
        gsap.to(existingSpans, {
            opacity: 1,
            y: 0,
            duration: duration,
            stagger: stagger,
            delay: delay,
            ease: ease
        });
        return Array.from(existingSpans) as HTMLElement[];
    }
    
    // Mark as split
    element.dataset.textSplit = 'true';
    
    // Hide container while splitting to prevent flash
    const originalOpacity = element.style.opacity;
    element.style.opacity = '0';
    
    // Find all text nodes and wrap them in spans
    const textNodes: Node[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, null);
    let node: Node | null;
    
    while (node = walker.nextNode()) {
        if (node.textContent && node.textContent.trim()) {
            textNodes.push(node);
        }
    }
    
    // Split text into words and wrap in spans
    const wordSpans: HTMLElement[] = [];
    textNodes.forEach(textNode => {
        if (!textNode.textContent || !textNode.parentElement) return;
        
        const words = textNode.textContent.split(/(\s+)/); // Keep whitespace
        const fragment = document.createDocumentFragment();
        
        words.forEach(word => {
            if (word.match(/\s+/)) {
                // Preserve whitespace
                fragment.appendChild(document.createTextNode(word));
            } else if (word.length > 0) {
                // Wrap word in span
                const span = document.createElement('span');
                span.textContent = word;
                span.style.display = 'inline-block';
                span.style.opacity = '0';
                span.style.transform = 'translateY(10px)';
                span.dataset.word = 'true';
                fragment.appendChild(span);
                wordSpans.push(span);
            }
        });
        
        textNode.parentElement.replaceChild(fragment, textNode);
    });
    
    // Now that text is split and hidden, make container visible
    element.style.opacity = '1';
    
    // Animate all word spans in
    gsap.to(wordSpans, {
        opacity: 1,
        y: 0,
        duration: duration,
        stagger: stagger,
        delay: delay,
        ease: ease
    });
    
    return wordSpans;
}

declare const __DEV__: boolean;

/**
 * ===== LANDING PAGE SCENE - HYBRID CLICK + SCROLL ANIMATION OVERVIEW =====
 * 
 * STAGE 1 (Initial - Non-Scrolling):
 * - Traditional click-based interaction (NO scroll sections yet)
 * - 5 circles grow from scale 0 to 1 with stagger animation
 * - All circles have physics, floating animation, hover growth, and linking
 * - CircleCursor follows mouse and can link to circles
 * - Dashed circle overlays and corner text appear on interaction
 * - Click CircleManifesto to advance to Stage 2
 * 
 * STAGE 2+ (Scroll-Driven):
 * - When manifesto is clicked: scroll system initializes
 * - Canvas and overlay become FIXED at 100vh/100vw
 * - 5 scroll sections created for stages 2-6 (100vh each)
 * - Sections added to document.body with IntersectionObserver
 * - Whichever section is MOST visible becomes the active stage
 * 
 * SCROLL SECTIONS (Created on Stage 2 entry):
 * - Stage 2 (Green): Video & Cursor System - Video plays with physics cursor
 * - Stage 3 (Blue): Grid System - Grid of circles with proximity effects
 * - Stage 4 (Yellow): Ring Scene - Procedural ring with center circle + text block
 * - Stage 5 (Magenta): Morph Scene - Shape morphing with hover zones
 * - Stage 6 (White): Ending - "ConFusion Lab™" centered text
 * 
 * STAGE 2 (Video & Cursor System):
 * - Triggered by: Clicking manifesto OR scrolling to stage-2-video section
 * - Manifesto animates out, video shows and plays
 * - Custom physics cursor system activates
 * - Paragraph images animate with random positioning (11s delay from stage 1)
 * - Scroll down to advance to Stage 3
 * 
 * STAGE 3 (Grid System):
 * - Triggered by: Scrolling to stage-3-grid section
 * - Grid of circles with mouse proximity scaling
 * - Movable circle follows cursor and links to grid
 * - Grid info text displays in blank area
 * - Scroll down to advance to Stage 4
 * 
 * STAGE 4 (Ring Scene):
 * - Triggered by: Scrolling to stage-4-ring section
 * - Procedural circles arranged in ring with center circle
 * - Left text block with "Interdisciplinary Fusion" content (64px left padding)
 * - Hover growth, shading pulses, floating animation
 * - Text overlays fade in with circle movement
 * - Scroll down to advance to Stage 5
 * 
 * STAGE 5 (Morph Scene):
 * - Triggered by: Scrolling to stage-5-outro section
 * - Shape morphing with hover zones
 * - Dynamic blur based on hover state
 * - Centered text block with "Technological Reinvention" content
 * 
 * STAGE 6 (Ending):
 * - Triggered by: Scrolling to stage-6-ending section
 * - Stage 5 elements animate out
 * - Simple centered text: "ConFusion Lab™"
 * - Clean ending screen
 * 
 * ================================================
 */
function createScene(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    console.log('🎬 Creating landing page scene with renderer size:', app.renderer.width, 'x', app.renderer.height);
    const container = createTaggedContainer('landing-page-scene');
    
    // ===== SCROLL SYSTEM (CREATED ON DEMAND) =====
    // Scroll sections and listener are created when transitioning to Stage 2
    let scrollSections: HTMLDivElement[] = [];
    let scrollSystemInitialized = false;
    let currentScrollStage = 2;
    let scrollListenerCleanup: (() => void) | null = null;
    
    // Function to initialize scroll system (called when entering Stage 2)
    const initializeScrollSystem = () => {
        if (scrollSystemInitialized) return;
        scrollSystemInitialized = true;
        
        console.log('📜 Initializing scroll system for stages 2-6');
        
        // Disable scroll behavior temporarily while setting up sections
        document.body.style.scrollBehavior = 'auto';
        document.documentElement.style.scrollBehavior = 'auto';
        
        // Setup body for scrolling (without snap initially)
        document.body.style.margin = '0';
        document.body.style.padding = '0';
        document.body.style.overflow = 'auto';
        document.body.style.position = 'relative';
        // Disable snap initially to prevent auto-scrolling when sections are added
        document.body.style.scrollSnapType = 'none';
        (document.documentElement as any).style.scrollSnapType = 'none';
        
        // Create scroll sections for stages 2-6
        const sectionData = [
            { stage: 2, minHeight: '130vh', id: 'stage-2-video', color: 'rgba(0, 255, 0, 0)' },     // Green
            { stage: 3, minHeight: '100vh', id: 'stage-3-grid', color: 'rgba(0, 0, 255, 0)' },      // Blue
            { stage: 4, minHeight: '100vh', id: 'stage-4-ring', color: 'rgba(255, 255, 0, 0)' },    // Yellow
            { stage: 5, minHeight: '100vh', id: 'stage-5-outro', color: 'rgba(255, 0, 255, 0)' },   // Magenta
            { stage: 6, minHeight: '100vh', id: 'stage-6-ending', color: 'rgba(255, 255, 255, 0)' } // White
        ];
        
        sectionData.forEach(({ stage, minHeight, id, color }) => {
            const section = document.createElement('div');
            section.id = id;
            section.dataset.stage = stage.toString();
            section.style.minHeight = minHeight;
            section.style.width = '100%';
            section.style.position = 'relative';
            section.style.pointerEvents = 'none'; // Allow interaction to pass through to canvas
            section.style.zIndex = '10000'; // Above canvas for visual debugging
            section.style.backgroundColor = color; // Visual debugging: distinct color per section
            // Strict scroll snapping settings
            section.style.height = minHeight; // Ensure exact viewport height for snap calculations
            section.style.scrollSnapAlign = 'start'; // Snap to start of viewport
            (section.style as any).scrollSnapStop = 'always'; // Ensure it stops on each section
            document.body.appendChild(section);
            scrollSections.push(section);
            console.log(`📜 Created scroll section for stage ${stage}: ${minHeight} (${color})`);
            
            // Append stage 2 text to stage 2 section
            if (stage === 2) {
                section.appendChild(stage2TextElement);
                console.log('📜 Stage 2 text appended to stage-2-video section');
            }
            
            // Append grid gap text to stage 3 section
            if (stage === 3) {
                section.appendChild(gridGapTextElement);
                console.log('📜 Grid gap text appended to stage-3-grid section');
            }
            
            // Append stage 4 text block to stage 4 section
            if (stage === 4) {
                section.appendChild(stage4TextBlock);
                console.log('📜 Stage 4 text block appended to stage-4-ring section');
            }
            
            // Append stage 5 text block to stage 5 section
            if (stage === 5) {
                section.appendChild(stage5TextBlock);
                console.log('📜 Stage 5 text block appended to stage-5-outro section');
            }
            
            // Append stage 6 text block to stage 6 section
            if (stage === 6) {
                section.appendChild(stage6TextBlock);
                console.log('📜 Stage 6 text block appended to stage-6-ending section');
            }
        });
        
        // Setup scroll listener - checks if section top has crossed 50vh mark
        const handleScroll = () => {
            const viewportMiddle = window.innerHeight / 2; // 50vh in pixels
            
            // Find which section's top is closest to but below 50vh
            // Loop from end to start to find the last section whose top has passed 50vh
            let newStage = 2; // Default to stage 2 (first section)
            
            for (let i = scrollSections.length - 1; i >= 0; i--) {
                const section = scrollSections[i];
                const rect = section.getBoundingClientRect();
                const sectionTop = rect.top;
                
                // If section top is above or at 50vh, this section is active
                if (sectionTop <= viewportMiddle) {
                    newStage = parseInt(section.dataset.stage || '2');
                    break;
                }
            }
            
            // Update stage if changed
            if (newStage !== currentScrollStage) {
                currentScrollStage = newStage;
                console.log(`📜 Scroll detected: stage ${newStage} top crossed 50vh`);
                engine.setAnimationStage(newStage);
            }
        };
        
        // Add scroll listener with throttling for performance
        let scrollTimeout: number | null = null;
        const throttledScroll = () => {
            if (scrollTimeout === null) {
                scrollTimeout = window.setTimeout(() => {
                    handleScroll();
                    scrollTimeout = null;
                }, 50); // Check every 50ms max
            }
        };
        
        window.addEventListener('scroll', throttledScroll, { passive: true });
        
        // Store cleanup function
        scrollListenerCleanup = () => {
            window.removeEventListener('scroll', throttledScroll);
            if (scrollTimeout !== null) {
                clearTimeout(scrollTimeout);
            }
        };
        
        // Ensure we stay at the top (Stage 2) after adding sections
        window.scrollTo({ top: 0, behavior: 'auto' });
        
        // Force current stage to stay at 2
        currentScrollStage = 2;
        
        // Re-enable smooth scrolling and snap after sections are in place
        requestAnimationFrame(() => {
            // Re-enable smooth scrolling
            document.body.style.scrollBehavior = 'smooth';
            document.documentElement.style.scrollBehavior = 'smooth';
            
            // Enable scroll snap after a short delay to prevent auto-snapping
            setTimeout(() => {
                document.body.style.scrollSnapType = 'y mandatory';
                (document.documentElement as any).style.scrollSnapType = 'y mandatory';
                console.log('📜 Scroll snap enabled');
            }, 500);
            
            console.log('📜 Smooth scrolling re-enabled');
        });
        
        // Initial check (should confirm we're at stage 2)
        handleScroll();
        
        console.log('📜 Scroll listener initialized for', scrollSections.length, 'sections (stages 2-6)');
        
        // ===== SETUP INTERSECTION OBSERVER FOR TEXT ANIMATIONS =====
        // Trigger text split animations when sections scroll into view
        const textAnimationObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting && entry.intersectionRatio > 0.2) {
                    const section = entry.target as HTMLElement;
                    const textElements = section.querySelectorAll('[data-animate-text]');
                    
                    console.log('📝 Section visible:', section.id, 'text elements found:', textElements.length);
                    
                    textElements.forEach((textEl) => {
                        const htmlEl = textEl as HTMLElement;
                        if (htmlEl.dataset.textAnimated !== 'true') {
                            htmlEl.dataset.textAnimated = 'true';
                            console.log('📝 Animating text for section:', section.id, htmlEl.tagName);
                            animateTextIn(htmlEl, { duration: 1.2, stagger: 0.02, delay: 0.4, ease: 'power2.inOut' });
                        } else {
                            console.log('📝 Text already animated for section:', section.id);
                        }
                    });
                }
            });
        }, {
            threshold: [0, 0.2, 0.5, 0.7, 1.0], // Trigger at various visibility levels
            rootMargin: '0px 0px 0px 0px' // No margin for better visibility detection
        });
        
        // Observe all scroll sections
        scrollSections.forEach(section => {
            textAnimationObserver.observe(section);
        });
        
        console.log('📝 Text animation observer set up for', scrollSections.length, 'sections');
    };
    
    // ===== PREFETCH NAVIGATION LINKS =====
    // Prefetch pages that users might navigate to for faster load times
    const prefetchUrls = [
        'https://www.confusionlab.com/projects',
        'https://www.confusionlab.com/experiments',
        'https://www.confusionlab.com/jounrals',
        'https://www.confusionlab.com/collaborate'
    ];
    
    prefetchUrls.forEach(url => {
        const link = document.createElement('link');
        link.rel = 'prefetch';
        link.href = url;
        link.as = 'document';
        document.head.appendChild(link);
    });
    console.log('🔗 Prefetching navigation links:', prefetchUrls);
    
    // ===== DYNAMIC STAGE PARAMETER ANIMATION SYSTEM =====
    // Centralized configuration for parameters that change per animation stage
    // Stage index: 1-based (1,2,3,4,...). Shorter arrays clamp to last value.
    const dynamicStageParams = {
        blurred: {              // -> engine.updateBlurredParams
            blurStrength: [45, 45, 20, 20, 20],
        },
        blob: {
            // Stage 1-4 use dynamic values; Stage 5 is overridden by hover logic
            blurRadius: [20, 20, 20, 20, 45],
        },
        // Add more domains as needed:
        // composite: { overlayStrength: [0.6, 0.6, 0.3, 0.3] },
        // shading: { blurRadius: [36, 36, 24, 24] },
        // wobble: { strengthPx: [0, 0, 0.7, 0.7], fps: [0, 0, 4, 4] },
    } as const;
    
    // Map domain names to engine update methods
    // Blob updater is guarded to avoid conflicts with Stage 5's hover-driven override
    let stage5BlobOverride = false;
    const paramUpdaters = {
        blurred: (vals: any) => engine.updateBlurredParams(vals),
        composite: (vals: any) => engine.updateCompositeParams(vals),
        shading: (vals: any) => engine.updateShadingParams(vals),
        wobble: (vals: any) => engine.updateWobbleParams(vals),
        blob: (vals: any) => { if (!stage5BlobOverride) engine.updateBlobParams(vals); },
    } as const;
    
    // Cache current param values per domain
    let currentParamCache: Record<string, Record<string, number>> = {};
    
    // Helper: Get target value for a stage (clamps to array bounds)
    const getTargetForStage = (arr: readonly number[], stage: number): number => {
        const idx = Math.max(0, Math.min(arr.length - 1, stage - 1));
        return arr[idx];
    };
    
    // Main animator: Smoothly interpolates all changed params to target stage
    const animateParamsToStage = (stage: number, opts?: { duration?: number; ease?: string }) => {
        const tl = gsap.timeline({ 
            defaults: { 
                duration: opts?.duration ?? 1.0, 
                ease: opts?.ease ?? 'power2.inOut' 
            } 
        });
        
        Object.entries(dynamicStageParams).forEach(([domain, params]) => {
            const updater = paramUpdaters[domain as keyof typeof paramUpdaters];
            if (!updater) return;
            
            const current = currentParamCache[domain] ?? {};
            const target = Object.fromEntries(
                Object.entries(params).map(([k, arr]) => [k, getTargetForStage(arr as readonly number[], stage)])
            );
            
            // Only animate if any key differs
            const needsUpdate = Object.keys(target).some(k => current[k] !== target[k]);
            if (!needsUpdate) return;
            
            // Create mutable tween object with current values as starting point
            const tweenObj = { ...current, ...Object.fromEntries(Object.keys(target).map(k => [k, current[k] ?? target[k]])) };
            
            tl.to(tweenObj, {
                ...target,
                onUpdate: () => updater(tweenObj),
                onComplete: () => { currentParamCache[domain] = { ...target }; },
            }, 0);
        });
        
        return tl;
    };
    
    // Initialize cache with Stage 1 values
    Object.entries(dynamicStageParams).forEach(([domain, params]) => {
        currentParamCache[domain] = Object.fromEntries(
            Object.entries(params).map(([k, arr]) => [k, getTargetForStage(arr as readonly number[], 1)])
        );
    });
    console.log('🎬 Initialized dynamic params for Stage 1:', currentParamCache);
    
    // Get renderer center for positioning
    const centerX = app.renderer.width / 2;
    const centerY = app.renderer.height / 2;
    
    // ===== SCENE PARAMETERS =====
    // Customize these values to create your landing page scene
    
    // LinkCircle demo parameters (from linkCircleDemoScene)
    const circleManifestoRadius = 60; // radius for manifesto circle (final size)
    const circleManifestoPosition = { x: centerX, y: centerY };
    const circleCursorRadius = 20; // radius for cursor circle (80% of original size)
    const circleCursorPosition = { x: centerX + 500, y: centerY }; // initial position for cursor circle
    
    // Additional circles with percentage-based positioning (0,0 = top left, 1,1 = bottom right)
    const circleProjectsRadius = 40;
    const circleProjectsPositionPercent = { x: 0.2, y: 0.2 }; // To be edited
    const circleProjectsPosition = { 
        x: circleProjectsPositionPercent.x * app.renderer.width, 
        y: circleProjectsPositionPercent.y * app.renderer.height 
    };
    
    const circleExperimentRadius = 40;
    const circleExperimentPositionPercent = { x: 0.7, y: 0.15 }; // To be edited
    const circleExperimentPosition = { 
        x: circleExperimentPositionPercent.x * app.renderer.width, 
        y: circleExperimentPositionPercent.y * app.renderer.height 
    };
    
    const circleJournalRadius = 40;
    const circleJournalPositionPercent = { x: 0.2, y: 0.7 }; // To be edited
    const circleJournalPosition = { 
        x: circleJournalPositionPercent.x * app.renderer.width, 
        y: circleJournalPositionPercent.y * app.renderer.height 
    };
    
    const circleCollaborateRadius = 40;
    const circleCollaboratePositionPercent = { x: 0.8, y: 0.8 }; // To be edited
    const circleCollaboratePosition = { 
        x: circleCollaboratePositionPercent.x * app.renderer.width, 
        y: circleCollaboratePositionPercent.y * app.renderer.height 
    };
    
    const width = 8; // waist width
    const unlinkThreshold = 100;
    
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
    
    // CircleManifesto activation parameters
    let circleManifestoActivated = false; // Track if circleManifesto has been activated
    let circleManifestoSpawned = false; // Track if circleManifesto has been spawned (after 2-second delay)
    let initialAnimationComplete = false; // Track if initial entrance animation is complete
    let cursorCircleAnimated = false; // Track if cursor circle has been animated in
    let cursorCircleDelayPassed = false; // Track if the 2.5s delay for cursor circle has passed
    
    // ===== AUDIO SETUP =====
    // Create audio elements for intro and loop
    const audioIntro = new Audio(getAssetUrl('audio/intro.mp3'));
    audioIntro.preload = 'auto';
    audioIntro.volume = 1.0;
    
    // Use Web Audio API for gapless loop playback
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    let loopAudioBuffer: AudioBuffer | null = null;
    let loopSource: AudioBufferSourceNode | null = null;
    let loopGainNode: GainNode | null = null;
    // Precise loop points (seconds)
    let loopStartSec: number = 0;
    let loopEndSec: number = 0;
    
    // Load loop audio using Web Audio API
    fetch(getAssetUrl('audio/loop.mp3'))
        .then(response => response.arrayBuffer())
        .then(arrayBuffer => audioContext.decodeAudioData(arrayBuffer))
        .then(audioBuffer => {
            loopAudioBuffer = audioBuffer;
            // Compute trimmed loop points to avoid encoder padding
            const LOOP_TRIM_S = 0.05; // 50ms safety trim on both ends
            const minLoopLen = 0.1; // ensure positive loop window
            loopStartSec = Math.max(0, LOOP_TRIM_S);
            loopEndSec = Math.max(loopStartSec + minLoopLen, audioBuffer.duration - LOOP_TRIM_S);
            console.log('🎵 Loop audio loaded (Web Audio API), duration:', audioBuffer.duration.toFixed(3), 's', '| loopStart:', loopStartSec.toFixed(3), 'loopEnd:', loopEndSec.toFixed(3));
        })
        .catch(err => console.error('🎵 Failed to load loop audio:', err));
    
    let audioIntroPlayed = false;
    let audioLoopStarted = false;
    
    // Function to start gapless loop
    const startGaplessLoop = (fadeIn = false) => {
        if (!loopAudioBuffer || !audioContext) {
            console.warn('🎵 Loop buffer not ready');
            return;
        }
        
        // Create source and gain node
        loopSource = audioContext.createBufferSource();
        loopSource.buffer = loopAudioBuffer;
        loopSource.loop = true; // Perfect gapless loop in Web Audio API
        // Apply precise loop points to avoid encoder padding
        loopSource.loopStart = loopStartSec;
        loopSource.loopEnd = loopEndSec;
        
        loopGainNode = audioContext.createGain();
        loopGainNode.gain.value = fadeIn ? 0 : 1;
        
        // Connect: source -> gain -> destination
        loopSource.connect(loopGainNode);
        loopGainNode.connect(audioContext.destination);
        
        // Start playback at loopStart for stable cycle
        loopSource.start(0, loopStartSec);
        console.log('🎵 Gapless loop started via Web Audio API');
        
        return { source: loopSource, gain: loopGainNode };
    };
    
    // Crossfade parameters
    const CROSSFADE_DURATION = 0.5; // seconds
    const CROSSFADE_START_BEFORE_END = 0.3; // Start crossfade this long before effective end
    const INTRO_TRIM_END_S = 0.05; // Trim the last 50ms of the intro to avoid tail/padding
    
    // Monitor intro playback and start loop with crossfade before intro ends
    audioIntro.addEventListener('timeupdate', () => {
        if (!audioIntroPlayed || audioLoopStarted) return;
        // Effective remaining time (account for trimming tail)
        const timeRemaining = (audioIntro.duration - INTRO_TRIM_END_S) - audioIntro.currentTime;
        
        // Start loop slightly before intro ends for gapless transition
        if (timeRemaining <= CROSSFADE_START_BEFORE_END && timeRemaining > 0) {
            audioLoopStarted = true;
            console.log('🎵 Starting loop with crossfade (', timeRemaining.toFixed(3), 's remaining)');
            
            // Start Web Audio API loop with volume 0
            const loopNodes = startGaplessLoop(true);
            if (!loopNodes) return;
            
            // Crossfade: fade out intro, fade in loop
            const fadeOutIntro = { volume: 1 };
            const fadeInLoop = { volume: 0 };
            
            gsap.to(fadeOutIntro, {
                volume: 0,
                duration: CROSSFADE_DURATION,
                ease: 'linear',
                onUpdate: () => {
                    audioIntro.volume = fadeOutIntro.volume;
                },
                onComplete: () => {
                    // Stop intro slightly before the actual end to avoid tail
                    try {
                        audioIntro.pause();
                    } catch {}
                }
            });
            
            gsap.to(fadeInLoop, {
                volume: 1,
                duration: CROSSFADE_DURATION,
                ease: 'linear',
                onUpdate: () => {
                    if (loopNodes.gain) {
                        loopNodes.gain.gain.value = fadeInLoop.volume;
                    }
                },
                onComplete: () => {
                    console.log('🎵 Crossfade complete, loop at full volume');
                }
            });
        }
    });
    
    console.log('🎵 Audio elements created: intro (HTML5) + loop (Web Audio API for gapless playback)');
    
    // ===== VIDEO SETUP =====
    // Create video sprite using the reusable component (hidden until stage 2)
    const video = createVideoSprite({
        videoPath: 'video/animation.mp4',
        x: centerX,
        y: centerY,
        fitWidth: app.renderer.width,
        fitHeight: app.renderer.height,
        fitMode: 'cover', // Fill entire area (vs 'contain' which fits within bounds)
        scale: 1,
        centerAnchor: true,
        loop: true,
        muted: true,
        autoplay: false, // Don't autoplay - will be started at stage 2
        tag: 'main', // Flows through rtMainPixi -> pipeline
        onLoaded: (videoEl) => {
            console.log('🎥 Video ready:', videoEl.videoWidth, 'x', videoEl.videoHeight);
            // Explicitly pause the video after it loads
            video.pause();
        },
        onError: (error) => {
            console.error('🎥 Video failed to load:', error);
        }
    });
    
    // Ensure video is paused and hidden initially
    video.pause(); // Paused until stage 2
    video.hide(); // Hidden until stage 2
    container.addChild(video.sprite);
    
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
    
    // ===== GET HTML OVERLAY MANAGER (used by multiple stages) =====
    // Get the HTML overlay manager from the engine (full resolution rendering)
    const htmlOverlay = engine.getHtmlOverlayManager();
    
    // ===== CREATE LINK CIRCLE GRID (for stage 3) =====
    // Grid configuration - invisible grid covering full viewport
    const GRID_COLUMNS = 14;                    // Number of columns (determines cell width)
    const GRID_CIRCLE_SCALE = 0.20;            // Circle as percentage of grid cell size
    
    // Calculate grid dimensions (full viewport coverage, square cells)
    const cellWidth = app.renderer.width / GRID_COLUMNS;
    const cellHeight = cellWidth;               // Cells are always square
    const gridRows = Math.ceil(app.renderer.height / cellHeight);
    
    // Generate grid positions - all circles placed at cell centers
    interface GridPoint {
        x: number;
        y: number;
        col: number;
        row: number;
    }
    
    const gridPoints: GridPoint[] = [];
    for (let row = 0; row <= gridRows; row++) {
        for (let col = 0; col <= GRID_COLUMNS; col++) {
            gridPoints.push({
                x: col * cellWidth,              // Grid intersection point (left edge)
                y: row * cellHeight,             // Grid intersection point (top edge)
                col,
                row
            });
        }
    }
    
    const GRID_CIRCLE_SIZE = cellWidth * GRID_CIRCLE_SCALE;  // Circle radius (30% of cell)
    const GRID_UNLINK_THRESHOLD = 50;                          // Distance threshold for unlinking
    
    // Blank space configuration (grid-based targeting)
    const BLANK_MARGIN_BOTTOM = 3;  // Leave 2 rows from bottom edge
    const BLANK_MARGIN_RIGHT = 2;   // Leave 2 columns from right edge
    const BLANK_SIZE_ROWS = 4;      // Remove 4 rows worth
    const BLANK_SIZE_COLS = 4;      // Remove 4 columns worth
    
    // Calculate blank area boundaries (in grid coordinates)
    const blankRowStart = gridRows - BLANK_MARGIN_BOTTOM - BLANK_SIZE_ROWS + 1;
    const blankRowEnd = gridRows - BLANK_MARGIN_BOTTOM;
    const blankColStart = GRID_COLUMNS - BLANK_MARGIN_RIGHT - BLANK_SIZE_COLS + 1;
    const blankColEnd = GRID_COLUMNS - BLANK_MARGIN_RIGHT;
    
    console.log(`🔵 Blank area: rows [${blankRowStart}, ${blankRowEnd}], cols [${blankColStart}, ${blankColEnd}]`);
    
    // Mouse proximity modulation parameters
    const GRID_PROXIMITY_INFLUENCE_RADIUS = 200;  // Distance within which circles are affected
    const GRID_PROXIMITY_FALLOFF_STRENGTH = 0.8;  // How strong the falloff effect is (0-1)
    const GRID_PROXIMITY_SIZE_MULTIPLIER = 2.0;   // How much larger circles get at max proximity

    console.log('🔵 Grid configuration:');
    console.log(`🔵   Columns: ${GRID_COLUMNS}, Cell size: ${cellWidth.toFixed(0)}px (square)`);
    console.log(`🔵   Rows: ${gridRows}, Total cells: ${gridPoints.length}`);
    console.log(`🔵   Circle size (30% of cell): ${GRID_CIRCLE_SIZE.toFixed(0)}px radius`);
    console.log(`🔵   Proximity radius: ${GRID_PROXIMITY_INFLUENCE_RADIUS}px, multiplier: ${GRID_PROXIMITY_SIZE_MULTIPLIER}x`);
    
    // ===== CREATE GRID OF LINK CIRCLES =====
    // Create a container for stage 3 grid circles to isolate linking
    const stage3GridContainer = createTaggedContainer('stage3-grid');
    container.addChild(stage3GridContainer);
    
    const gridCircles: LinkCircle[] = [];

    for (let row = 0; row <= gridRows; row++) {
        for (let col = 0; col <= GRID_COLUMNS; col++) {
            // Skip circles in blank area (4x4 square with separate bottom and right margins)
            const inBlankArea = row >= blankRowStart && row <= blankRowEnd && 
                                col >= blankColStart && col <= blankColEnd;
            if (inBlankArea) continue;
            
            const x = gridPoints[row * (GRID_COLUMNS + 1) + col].x;
            const y = gridPoints[row * (GRID_COLUMNS + 1) + col].y;

            // Create circle with unique ID for debugging
            const gridCircle = new LinkCircle(
                x,
                y,
                GRID_CIRCLE_SIZE,
                0xffffff,
                GRID_UNLINK_THRESHOLD,
                `grid_circle_${row}_${col}`
            );
            
            // Start with scale 0 (will animate in at stage 3)
            gridCircle.scale.set(0);

            gridCircles.push(gridCircle);
            stage3GridContainer.addChild(gridCircle);
        }
    }

    const expectedBlankCircles = BLANK_SIZE_ROWS * BLANK_SIZE_COLS;
    console.log(`🔵 Created ${gridCircles.length} grid circles (${expectedBlankCircles} skipped for blank area)`);
    
    // ===== CREATE MOVABLE LINK CIRCLE (follows cursor in stage 3) =====
    const gridMovableCircle = new LinkCircle(
        app.renderer.width / 2,  // Start at center
        app.renderer.height / 2,
        GRID_CIRCLE_SIZE * 1.2,  // Slightly larger than grid circles
        0xffffff,                // White color to match other circles
        GRID_UNLINK_THRESHOLD,
        'grid_movable_circle'
    );
    
    // Start hidden (will be shown at stage 3)
    gridMovableCircle.scale.set(0);
    stage3GridContainer.addChild(gridMovableCircle);
    
    // Track grid state
    let gridActive = false;
    let gridCirclesAnimated = false;
    
    // ===== CREATE STAGE 2 TEXT =====
    // Display stage 2 information
    const stage2TextElement = document.createElement('div');
    stage2TextElement.innerHTML = `
    <div style="display: flex; width: 100%; height: 100%; flex-direction: column; padding-left: 30%; align-items: center;">
    <h1 style="text-align: left; font-size: 80px; font-weight: normal;">To move— </br>is to be moved.</h1>
    <p style="text-align: left; margin-left: 80px; font-size: 20px; max-width: 350px;">
    Only when we're actively a part of a movement do we feel the "e-" in motion. For far too long, technology has just gone through the motions of predefined algorithms. But now, it has begun to reciprocate our gestures. Our digital interactions grow more intimate each day— yet invention alone doesn't move us. It's in the fusion of art and technology that culture moves forward.
    </br>As designers, we need to craft interactions that are present and vulnerable, empathetic and playful.
    </br>We are here to reinvent the body language of digital technology, to embody it with such palpable humanity you'd want to dance with it.
    </p>
    </div>
    `;
    stage2TextElement.style.position = 'absolute';
    stage2TextElement.style.display = 'flex';
    stage2TextElement.style.fontFamily = '"EB Garamond", serif';
    stage2TextElement.style.fontSize = '18px';
    stage2TextElement.style.lineHeight = '1.4';
    stage2TextElement.style.color = '#000000';
    stage2TextElement.style.pointerEvents = 'none';
    stage2TextElement.style.opacity = '0';
    stage2TextElement.style.zIndex = '10001'; // Above scroll sections
    stage2TextElement.dataset.animateText = 'true'; // Enable scroll-triggered animation
    stage2TextElement.style.width = '100vw';
    stage2TextElement.style.height = '100vh';
    stage2TextElement.style.justifyContent = 'flex-end';
    stage2TextElement.style.alignItems = 'center';
    // stage2TextElement.style.paddingRight= '100px';
    stage2TextElement.style.bottom= '0px';

    
    
    console.log('🎬 Stage 2 text created (will be added to stage-2 section)');
    
    // ===== CREATE GRID INFO TEXT =====
    // Display grid configuration information
    const gridGapTextElement = document.createElement('div');
    gridGapTextElement.innerHTML = `
    <h1>Methodical Confusion</h1>
    Mannerism is a plague.
Confusion is our antidote—
not a slogan, but a methodology built into our schedule.

Each day, we craft a catalogue of eclectic prototypes:
experiments with no fixed destination,
unlocking wild opportunities untethered from today’s market.

We don’t just welcome the unknown.
We engineer it.
Every day, we pour ourselves a cup of methodical confusion.`;
    gridGapTextElement.style.position = 'absolute'; // Fixed to maintain position while scrolling
    gridGapTextElement.style.fontFamily = '"EB Garamond", serif';
    gridGapTextElement.style.fontSize = '18px';
    gridGapTextElement.style.lineHeight = '1.4';
    gridGapTextElement.style.color = '#000000';
    gridGapTextElement.style.pointerEvents = 'none';
    gridGapTextElement.style.opacity = '0';
    gridGapTextElement.style.zIndex = '10001'; // Above scroll sections
    gridGapTextElement.dataset.animateText = 'true'; // Enable scroll-triggered animation
    // gridGapTextElement.style.padding = '12px 16px';
    
    // Calculate center position of blank area (in Pixi space)
    const blankCenterRow = (blankRowStart + blankRowEnd) / 2;
    const blankCenterCol = (blankColStart + blankColEnd) / 2;
    const blankCenterX = blankCenterCol * cellWidth;
    const blankCenterY = blankCenterRow * cellHeight;
    
    // Position text in center of blank area
    const updateGridGapTextPosition = () => {
        // Convert Pixi coordinates to viewport coordinates (fixed position)
            const viewportX = (blankCenterX / app.renderer.width) * window.innerWidth;
            const viewportY = (blankCenterY / app.renderer.height) * window.innerHeight;
            
            gridGapTextElement.style.left = `${viewportX}px`;
            gridGapTextElement.style.top = `${viewportY}px`;
            gridGapTextElement.style.transform = 'translate(-50%, -50%)';
    };
    
    // Note: Will be appended to stage-3-grid section when scroll system initializes
    updateGridGapTextPosition();
    
    console.log(`🔵 Grid info text created (will be added to stage-3 section)`);
    console.log(`🔵 Grid blank center: (${blankCenterX.toFixed(0)}, ${blankCenterY.toFixed(0)})`);
    
    // ===== CREATE STAGE 5 TEXT BLOCK =====
    const stage5TextBlock = document.createElement('div');
    stage5TextBlock.style.position = 'absolute';
    stage5TextBlock.style.fontFamily = '"EB Garamond", serif';
    stage5TextBlock.style.fontSize = '18px';
    stage5TextBlock.style.lineHeight = '1.6';
    stage5TextBlock.style.color = '#000000';
    stage5TextBlock.style.opacity = '0';
    stage5TextBlock.style.pointerEvents = 'none';
    stage5TextBlock.style.boxSizing = 'border-box';
    stage5TextBlock.style.zIndex = '10001'; // Above scroll sections
    stage5TextBlock.style.textAlign = 'left';
    stage5TextBlock.style.maxWidth = '600px';
    stage5TextBlock.dataset.animateText = 'true'; // Enable scroll-triggered animation
    stage5TextBlock.innerHTML = `
        <h1 style="font-size: 32px; margin: 0 0 24px 0; font-weight: 600;">Technological Reinvention</h1>
        <p style="margin: 0 0 16px 0;">
            Every technology is born twice.<br>
            First, when it's invented.<br>
            Second, when it's hacked.
        </p>
        <p style="margin: 0 0 16px 0;">
            Ingenuity is bending tools beyond their purpose.<br>
            As a team of the nerdiest artists, we see technology differently:<br>
            in functions, we find language.<br>
            In systems, we find stories.
        </p>
        <p style="margin: 0;">
            We are technological nomads—<br>
            scavenging the bleeding edge and the seemingly mundane,<br>
            reinventing technology upside down.
        </p>
    `;
    
    // Position text block at center of viewport
    const updateStage5TextPosition = () => {
        const viewportX = window.innerWidth / 2;
        const viewportY = window.innerHeight / 2;
        
        stage5TextBlock.style.left = `${viewportX}px`;
        stage5TextBlock.style.top = `${viewportY}px`;
        stage5TextBlock.style.transform = 'translate(-50%, -50%)';
    };
    
    // Initial position update
    updateStage5TextPosition();
    
    console.log('🟢 Stage 5 text block created (will be added to stage-5 section)');
    
    // ===== CREATE STAGE 6 TEXT BLOCK =====
    const stage6TextBlock = document.createElement('div');
    stage6TextBlock.style.position = 'absolute';
    stage6TextBlock.style.fontFamily = '"EB Garamond", serif';
    stage6TextBlock.style.fontSize = '24px';
    stage6TextBlock.style.fontWeight = '600';
    stage6TextBlock.style.color = '#000000';
    stage6TextBlock.style.opacity = '0';
    stage6TextBlock.style.pointerEvents = 'none';
    stage6TextBlock.style.zIndex = '10001'; // Above scroll sections
    stage6TextBlock.style.textAlign = 'center';
    stage6TextBlock.style.fontWeight = 'normal';
    stage6TextBlock.innerHTML = `ConFusion Lab™`;
    
    // Position text block at center of viewport
    const updateStage6TextPosition = () => {
        const viewportX = window.innerWidth / 2;
        const viewportY = window.innerHeight / 2;
        
        stage6TextBlock.style.left = `${viewportX}px`;
        stage6TextBlock.style.top = `${viewportY}px`;
        stage6TextBlock.style.transform = 'translate(-50%, -50%)';
    };
    
    // Initial position update
    updateStage6TextPosition();
    
    console.log('⚪ Stage 6 text block created (will be added to stage-6 section)');
    
    // ===== CREATE GRID RECTANGLE OVERLAYS =====
    // Define rectangles as [imageUrl, startCol, startRow, endCol, endRow] (grid indices)
    const gridRectangles: [string, number, number, number, number][] = [
        ['grid/4x2.png', 2, 2, 5, 3],
        ['grid/1x3.png', 3, 3, 3, 5],
        ['grid/2x2.png', 6, 6, 7, 7],
        ['grid/2x2-L.png', 9, 1, 10, 2],
    ];
    
    // Create bordered div elements for each rectangle
    const rectangleElements: HTMLDivElement[] = [];
    
    gridRectangles.forEach((rect, index) => {
        const [imageUrl, startCol, startRow, endCol, endRow] = rect;
        
        // Calculate pixel positions from grid indices (offset by 0.5 to center between vertices)
        const rectX = (startCol - 0.5) * cellWidth;
        const rectY = (startRow - 0.5) * cellHeight;
        const rectWidth = (endCol - startCol + 1) * cellWidth;
        const rectHeight = (endRow - startRow + 1) * cellHeight;
        
        // Create div element
        const rectElement = document.createElement('div');
        rectElement.style.position = 'absolute';
        rectElement.style.pointerEvents = 'none';
        rectElement.style.boxSizing = 'border-box';
        rectElement.style.opacity = '0'; // Hidden initially, will be shown at stage 3
        rectElement.style.backgroundImage = `url(${getAssetUrl(imageUrl)})`;
        rectElement.style.backgroundSize = '100% 100%';
        rectElement.style.backgroundPosition = 'center';
        rectElement.style.backgroundRepeat = 'no-repeat';
        rectElement.style.overflow = 'show';
        
        // Position and size the rectangle
        const updateRectPosition = () => {
            queueOverlayUpdate(htmlOverlay, () => {
                // Convert Pixi coordinates to viewport coordinates
                const viewportX = (rectX / app.renderer.width) * window.innerWidth;
                const viewportY = (rectY / app.renderer.height) * window.innerHeight;
                const viewportWidth = (rectWidth / app.renderer.width) * window.innerWidth;
                const viewportHeight = (rectHeight / app.renderer.height) * window.innerHeight;
                
                rectElement.style.left = `${viewportX}px`;
                rectElement.style.top = `${viewportY}px`;
                rectElement.style.width = `${viewportWidth}px`;
                rectElement.style.height = `${viewportHeight}px`;
            });
        };
        
        htmlOverlay.overlayElement.appendChild(rectElement);
        updateRectPosition();
        rectangleElements.push(rectElement);
        
        console.log(`🔵 Created rectangle ${index}: "${imageUrl}" at grid[${startCol},${startRow}] to [${endCol},${endRow}], pixels(${rectX.toFixed(0)},${rectY.toFixed(0)}) size ${rectWidth.toFixed(0)}×${rectHeight.toFixed(0)}`);
    });

    // Function to calculate proximity-based radius for a grid circle
    const calculateGridProximityRadius = (circle: LinkCircle, mouseX: number, mouseY: number): number => {
        const dx = circle.x - mouseX;
        const dy = circle.y - mouseY;
        const distance = Math.sqrt(dx * dx + dy * dy);

        // If outside influence radius, return base size
        if (distance >= GRID_PROXIMITY_INFLUENCE_RADIUS) {
            return GRID_CIRCLE_SIZE;
        }

        // Calculate normalized distance (0 = at mouse, 1 = at edge of influence)
        const normalizedDistance = distance / GRID_PROXIMITY_INFLUENCE_RADIUS;

        // Apply smooth falloff using power function for more natural curve
        const falloffFactor = Math.pow(normalizedDistance, GRID_PROXIMITY_FALLOFF_STRENGTH);

        // Interpolate between base size and max size
        const targetSize = GRID_CIRCLE_SIZE * GRID_PROXIMITY_SIZE_MULTIPLIER;
        const interpolatedSize = GRID_CIRCLE_SIZE + (targetSize - GRID_CIRCLE_SIZE) * (1 - falloffFactor);

        return interpolatedSize;
    };
    
    // ===== STAGE 4: INTERDISCIPLINARY RING SCENE =====
    // Procedural circles arranged in a ring pattern with center circle
    // Scene is only visible when animationStage === 4
    
    // Stage 4 scene parameters
    const stage4NumberOfCircles = 7; // Number of circles in the ring
    const stage4CircleRadius = 30; // Base radius for ring circles
    const stage4CenterCircleRadius = 25; // Radius for center circle
    const stage4RingRadius = 300; // Radius of the ring to arrange circles on
    const stage4CircleGrowthRadius = 60; // Target radius when hovering
    
    // Calculate the bounding diameter of the ring (ring radius + largest circle radius)
    const stage4ContentDiameter = (stage4RingRadius + stage4CircleGrowthRadius) * 2;
    
    // Calculate vertical padding to center the content
    const stage4VerticalPadding = (app.renderer.height - stage4ContentDiameter) / 2;
    
    // Use same padding horizontally, but right-align the content
    const stage4HorizontalPadding = stage4VerticalPadding;
    
    // Calculate center position for right-aligned layout
    const stage4CenterX = app.renderer.width - stage4HorizontalPadding - (stage4ContentDiameter / 2);
    const stage4CenterY = app.renderer.height / 2;
    
    console.log('🟣 Stage 4 layout:', {
        screenSize: `${app.renderer.width}x${app.renderer.height}`,
        contentDiameter: stage4ContentDiameter,
        padding: { vertical: stage4VerticalPadding, horizontal: stage4HorizontalPadding },
        center: { x: stage4CenterX, y: stage4CenterY }
    });
    
    // Create a wrapper container for stage 4 scene (for opacity control)
    const stage4VisibilityWrapper = new PIXI.Container();
    stage4VisibilityWrapper.alpha = 0; // Start hidden
    container.addChild(stage4VisibilityWrapper);
    
    // ===== STAGE 4: CREATE LEFT TEXT BLOCK =====
    // Calculate dimensions for the left text block
    const stage4TextBlockGap = 0; // Gap between text block and ring
    const stage4TextBlockWidth = app.renderer.width - stage4ContentDiameter - (2 * stage4HorizontalPadding) - stage4TextBlockGap;
    const stage4TextBlockHeight = stage4ContentDiameter;
    
    // Create HTML text block element
    const stage4TextBlock = document.createElement('div');
    stage4TextBlock.style.position = 'absolute'; // Fixed to maintain position while scrolling
    stage4TextBlock.style.fontFamily = '"EB Garamond", serif';
    stage4TextBlock.style.fontSize = '18px';
    stage4TextBlock.style.lineHeight = '1.6';
    stage4TextBlock.style.color = '#000000';
    stage4TextBlock.style.opacity = '0';
    stage4TextBlock.style.boxSizing = 'border-box';
    stage4TextBlock.style.zIndex = '10001'; // Above scroll sections
    stage4TextBlock.dataset.animateText = 'true'; // Enable scroll-triggered animation
    stage4TextBlock.innerHTML = `
        <h2 style="font-size: 32px; margin: 0 0 24px 0; font-weight: 600;">Interdisciplinary Fusion</h2>
        <p style="margin: 0 0 16px 0;">
           We are creative nuclear fusion—
not just stitching disciplines together,
but merging them at the atomic level,
where each carries its own grammar and methodology.

We collaborate with poets and engineers, executives and pirates.
We fuse what the status quo deems incompatible,
igniting collisions that spark uncanny opportunity.
        </p>
    `;
    
    // Note: Will be appended to stage-4-ring section when scroll system initializes
    
    // Update function for text block positioning
    const updateStage4TextBlock = () => {
        // Convert Pixi coordinates to viewport coordinates (fixed position)
        const pixiX = stage4HorizontalPadding;
        const pixiY = stage4VerticalPadding;
        
        const viewportPos = {
            x: (pixiX / app.renderer.width) * window.innerWidth,
            y: (pixiY / app.renderer.height) * window.innerHeight
        };
        
        const viewportWidth = (stage4TextBlockWidth / app.renderer.width) * window.innerWidth;
        const viewportHeight = (stage4TextBlockHeight / app.renderer.height) * window.innerHeight;
        
        stage4TextBlock.style.left = `${viewportPos.x}px`;
        stage4TextBlock.style.top = `${viewportPos.y}px`;
        stage4TextBlock.style.width = `${viewportWidth}px`;
        stage4TextBlock.style.height = `${viewportHeight}px`;
        stage4TextBlock.style.paddingLeft = '64px';
        stage4TextBlock.style.display = 'flex';
        stage4TextBlock.style.flexDirection = 'column';
        stage4TextBlock.style.justifyContent = 'center';
    };
    
    // Initial position update
    updateStage4TextBlock();
    
    console.log('🟣 Stage 4 text block created (will be added to stage-4 section):', {
        width: stage4TextBlockWidth,
        height: stage4TextBlockHeight,
        gap: stage4TextBlockGap
    });
    
    // Track previous animation stage for stage 4
    let stage4PreviousAnimationStage = 0;
    
    // Stage 4 additional parameters
    const stage4WaistWidth = 6;
    const stage4UnlinkThreshold = 1000;
    const stage4MinWidthReachThreshold = 0;
    
    // Circle hover size pulse parameters
    const stage4SizePulseAmount = 4; // How much to pulse (±px from growth radius)
    const stage4SizePulseDuration = 0.8; // Duration of one pulse cycle (seconds)
    
    // Stage 4 floating config (separate from stage 1 floating)
    const stage4FloatingConfig = {
        radius: 20,
        speed: 0.02,
        smoothness: 50
    };
    
    // Stage 4 floating state interface
    interface Stage4FloatingState {
        targetX: number;
        targetY: number;
        currentX: number;
        currentY: number;
        velocityX: number;
        velocityY: number;
        changeTimer: number;
        changeInterval: number;
        interpolation: number; // 0-1 value: strength/influence of floating
    }
    
    const stage4FloatingStates = new Map<LinkCircle, Stage4FloatingState>();
    
    // Helper to create stage 4 floating state
    const createStage4FloatingState = (): Stage4FloatingState => ({
        targetX: (Math.random() - 0.5) * 2 * stage4FloatingConfig.radius,
        targetY: (Math.random() - 0.5) * 2 * stage4FloatingConfig.radius,
        currentX: 0,
        currentY: 0,
        velocityX: 0,
        velocityY: 0,
        changeTimer: Math.random() * 3,
        changeInterval: 2 + Math.random() * 2,
        interpolation: 0 // Start with no floating (will animate to 1)
    });
    
    // Track hover/press states for stage 4 circles
    const stage4CircleHoverStates = new Map<LinkCircle, boolean>();
    const stage4CirclePressStates = new Map<LinkCircle, boolean>();
    const stage4CirclePulseTweens = new Map<LinkCircle, gsap.core.Tween>();
    
    // Shading pulse system for stage 4
    type Stage4Pulse = { graphic: PIXI.Graphics; tween?: gsap.core.Tween; firstRun: boolean };
    type Stage4ShadingPulseState = { cancelled: boolean; pulses: Stage4Pulse[]; colorIndex: number; palette: number[] };
    const stage4ShadingPulseStates = new Map<LinkCircle, Stage4ShadingPulseState>();
    
    // Pulse configuration
    const stage4PulseConfig = {
        count: 10,
        speedPxPerSec: 200,
        fadeInEndT: 0.2,
        fadeOutStartT: 0.8,
        colorSets: [
            [
                new PIXI.Color('rgb(77, 60, 60)').toNumber(),
                new PIXI.Color('rgb(99, 91, 68)').toNumber(),
                new PIXI.Color('rgb(145, 137, 111)').toNumber(),
                new PIXI.Color('rgb(202, 158, 119)').toNumber(),
                new PIXI.Color('rgb(236, 187, 187)').toNumber(),
                new PIXI.Color('rgb(248, 154, 125)').toNumber()
            ],
            [
                new PIXI.Color('rgb(30, 54, 43)').toNumber(),
                new PIXI.Color('rgb(52, 66, 65)').toNumber(),
                new PIXI.Color('rgb(140, 201, 185)').toNumber(),
                new PIXI.Color('rgb(181, 227, 245)').toNumber(),
                new PIXI.Color('rgb(229, 240, 247)').toNumber()
            ],
            [
                new PIXI.Color('rgb(39, 74, 58)').toNumber(),
                new PIXI.Color('rgb(129, 151, 134)').toNumber(),
                new PIXI.Color('rgb(182, 202, 178)').toNumber(),
                new PIXI.Color('rgb(181, 245, 226)').toNumber(),
                new PIXI.Color('rgb(213, 225, 242)').toNumber()
            ],
            [
                new PIXI.Color('rgb(3, 34, 20)').toNumber(),
                new PIXI.Color('rgb(6, 25, 59)').toNumber(),
                new PIXI.Color('rgb(3, 43, 37)').toNumber(),
                new PIXI.Color('rgb(3, 78, 55)').toNumber(),
                new PIXI.Color('rgb(6, 30, 64)').toNumber()
            ]
        ] as number[][]
    };
    
    // Assign palette index per circle
    const stage4CirclePaletteIndexMap = new Map<LinkCircle, number>();
    
    // Stage 4 scene state tracking
    let stage4CircleManifestoSpawned = false;
    let stage4InitialAnimationComplete = false;
    let stage4CenterCircleAnimated = false;
    
    // Declare stage 4 center circle early (needed for pulse functions)
    let stage4CenterCircle: LinkCircle;
    
    // Shading pulse functions for stage 4
    const startStage4ShadingPulse = (source: LinkCircle) => {
        let state = stage4ShadingPulseStates.get(source);
        let isNewState = false;
        
        if (!state) {
            const sets = (stage4PulseConfig.colorSets && stage4PulseConfig.colorSets.length > 0)
                ? stage4PulseConfig.colorSets
                : [[0x000000]];
            const circleIdx = stage4CirclePaletteIndexMap.get(source) ?? 0;
            const palette = sets[circleIdx % sets.length];
            state = { cancelled: false, pulses: [], colorIndex: 0, palette };
            stage4ShadingPulseStates.set(source, state);
            isNewState = true;
        } else {
            state.cancelled = false;
        }
        
        const cleanupPulse = (st: Stage4ShadingPulseState, pulse: Stage4Pulse) => {
            if (pulse.tween) pulse.tween.kill();
            if (pulse.graphic.parent) pulse.graphic.parent.removeChild(pulse.graphic);
            pulse.graphic.destroy();
            const idx = st.pulses.indexOf(pulse);
            if (idx >= 0) st.pulses.splice(idx, 1);
            if (st.pulses.length === 0) {
                for (const [k, v] of stage4ShadingPulseStates.entries()) {
                    if (v === st) {
                        stage4ShadingPulseStates.delete(k);
                        break;
                    }
                }
            }
        };
        
        const runOnce = (pulse: Stage4Pulse, phaseDelay: number) => {
            if (!state || state.cancelled) return;
            
            const sourceGlobal = (source.body as any)?.getGlobalPosition ? (source.body as any).getGlobalPosition() : source.getGlobalPosition();
            const centerGlobal = (stage4CenterCircle.body as any)?.getGlobalPosition ? (stage4CenterCircle.body as any).getGlobalPosition() : stage4CenterCircle.getGlobalPosition();
            
            let dirX = sourceGlobal.x - centerGlobal.x;
            let dirY = sourceGlobal.y - centerGlobal.y;
            const dirLen = Math.sqrt(dirX * dirX + dirY * dirY) || 1;
            dirX /= dirLen;
            dirY /= dirLen;
            
            const effectiveSourceRadius = pulse.firstRun ? stage4CircleGrowthRadius : source.radius;
            
            const startWorld = new PIXI.Point(sourceGlobal.x + dirX * effectiveSourceRadius, sourceGlobal.y + dirY * effectiveSourceRadius);
            const targetWorld = new PIXI.Point(centerGlobal.x - dirX * stage4CenterCircle.radius, centerGlobal.y - dirY * stage4CenterCircle.radius);
            
            const startLocal = stage4VisibilityWrapper.toLocal(startWorld);
            const targetLocal = stage4VisibilityWrapper.toLocal(targetWorld);
            
            const startX = startLocal.x;
            const startY = startLocal.y;
            const targetX = targetLocal.x;
            const targetY = targetLocal.y;
            const dx = targetX - startX;
            const dy = targetY - startY;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            
            pulse.graphic.clear();
            const paletteArr = state.palette && state.palette.length > 0 ? state.palette : [0x000000];
            const currentColor = paletteArr[state.colorIndex % paletteArr.length];
            state.colorIndex = (state.colorIndex + 1) % paletteArr.length;
            pulse.graphic.beginFill(currentColor);
            pulse.graphic.drawCircle(0, 0, effectiveSourceRadius);
            pulse.graphic.endFill();
            pulse.graphic.position.set(startX, startY);
            pulse.graphic.alpha = 0;
            
            const duration = dist / stage4PulseConfig.speedPxPerSec;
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
                    if (t <= stage4PulseConfig.fadeInEndT) pulse.graphic.alpha = t / stage4PulseConfig.fadeInEndT;
                    else if (t >= stage4PulseConfig.fadeOutStartT) pulse.graphic.alpha = (1 - t) / (1 - stage4PulseConfig.fadeOutStartT);
                    else pulse.graphic.alpha = 1;
                },
                onComplete: () => {
                    if (!state) return;
                    if (state.cancelled) {
                        cleanupPulse(state, pulse);
                    } else {
                        pulse.firstRun = false;
                        runOnce(pulse, 0);
                    }
                }
            });
        };
        
        const currentPulseCount = state.pulses.length;
        const pulsesToCreate = stage4PulseConfig.count - currentPulseCount;
        
        if (isNewState) {
            for (let i = 0; i < stage4PulseConfig.count; i++) {
                const graphic = createTaggedGraphics('shading');
                graphic.alpha = 0;
                stage4VisibilityWrapper.addChild(graphic);
                const pulse: Stage4Pulse = { graphic, firstRun: true };
                state.pulses.push(pulse);
                const phase = i / stage4PulseConfig.count;
                runOnce(pulse, phase);
            }
        } else if (pulsesToCreate > 0) {
            for (let i = 0; i < pulsesToCreate; i++) {
                const graphic = createTaggedGraphics('shading');
                graphic.alpha = 0;
                stage4VisibilityWrapper.addChild(graphic);
                const pulse: Stage4Pulse = { graphic, firstRun: true };
                state.pulses.push(pulse);
                const phase = i / pulsesToCreate;
                runOnce(pulse, phase);
            }
        }
    };
    
    const stopStage4ShadingPulse = (source: LinkCircle) => {
        const state = stage4ShadingPulseStates.get(source);
        if (!state) return;
        state.cancelled = true;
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
        if (state.pulses.length === 0) stage4ShadingPulseStates.delete(source);
    };
    
    // Helper function to generate ring positions
    const generateStage4CirclePosition = (index: number, total: number): { x: number; y: number } => {
        const angle = (index / total) * Math.PI * 2;
        return {
            x: stage4CenterX + Math.cos(angle) * stage4RingRadius,
            y: stage4CenterY + Math.sin(angle) * stage4RingRadius
        };
    };
    
    // Interface for stage 4 procedural circles
    interface Stage4ProceduralCircle {
        circle: LinkCircle;
        originalRadius: number;
        label: string;
        targetPosition?: { x: number; y: number };
    }
    
    const stage4ProceduralCircles: Stage4ProceduralCircle[] = [];
    
    // Shared physics config for stage 4 circles
    const stage4SharedPhysicsConfig: LinkCirclePhysicsConfig = {
        followStrength: 0.15,
        maxOffset: 96,
        acceleration: 0.08,
        damping: 0.85,
        returnForce: 0.05,
        returnDamping: 0.9
    };
    
    // Create stage 4 center circle (start at center with 0 radius)
    stage4CenterCircle = new LinkCircle(stage4CenterX, stage4CenterY, 0, 0xffffff, stage4UnlinkThreshold, 'Stage4Center', stage4SharedPhysicsConfig);
    
    // Define discipline labels for ring circles
    const stage4DisciplineLabels = [
        'Software',
        'Psychology',
        'Game',
        'Education',
        'Marketing',
        'Motion Picture',
        'Sociology'
    ];
    
    // Generate stage 4 ring circles
    for (let i = 0; i < stage4NumberOfCircles; i++) {
        const position = generateStage4CirclePosition(i, stage4NumberOfCircles);
        const circle = new LinkCircle(
            stage4CenterX,
            stage4CenterY,
            0,
            0xffffff,
            stage4UnlinkThreshold,
            `Stage4Circle${i}`,
            stage4SharedPhysicsConfig
        );
        
        stage4ProceduralCircles.push({
            circle,
            originalRadius: stage4CircleRadius,
            label: `<i>fig.${i + 2}</i>\n<b>${stage4DisciplineLabels[i]}</b>`,
            targetPosition: position
        });
    }
    
    // Add all stage 4 circles to visibility wrapper
    stage4ProceduralCircles.forEach(({ circle }) => {
        stage4VisibilityWrapper.addChild(circle);
    });
    stage4VisibilityWrapper.addChild(stage4CenterCircle);
    
    console.log(`🟣 Created ${stage4ProceduralCircles.length} stage 4 ring circles with discipline labels`);
    
    // ===== STAGE 4: SETUP HOVER GROWTH & INTERACTIONS =====
    // Helper function to add hover growth behavior to stage 4 circles
    const addStage4HoverGrowth = (circle: LinkCircle, originalRadius: number) => {
        circle.enableInteractive();
        
        circle.on('pointerover', () => {
            if (!stage4InitialAnimationComplete) return;
            if (stage4CirclePressStates.get(circle)) return;
            
            stage4CircleHoverStates.set(circle, true);
            
            const floatingState = stage4FloatingStates.get(circle);
            let trueAnchorX = circle.x;
            let trueAnchorY = circle.y;
            if (floatingState) {
                trueAnchorX = circle.x - floatingState.currentX;
                trueAnchorY = circle.y - floatingState.currentY;
            }
            
            circle.setAnchor(trueAnchorX, trueAnchorY, true);
            
            if (floatingState) {
                floatingState.currentX = 0;
                floatingState.currentY = 0;
                floatingState.velocityX = 0;
                floatingState.velocityY = 0;
            }
            
            const existingPulse = stage4CirclePulseTweens.get(circle);
            if (existingPulse) {
                existingPulse.kill();
                stage4CirclePulseTweens.delete(circle);
            }
            
            gsap.to(circle, {
                radius: stage4CircleGrowthRadius,
                duration: 0.3,
                ease: "power2.out",
                onUpdate: () => {
                    circle.setRadius(circle.radius);
                },
                onComplete: () => {
                    if (!stage4CircleHoverStates.get(circle)) return;
                    
                    const pulseTween = gsap.to(circle, {
                        radius: stage4CircleGrowthRadius + stage4SizePulseAmount,
                        duration: stage4SizePulseDuration / 2,
                        ease: "power4.inOut",
                        yoyo: true,
                        repeat: -1,
                        onUpdate: () => {
                            circle.setRadius(circle.radius);
                        }
                    });
                    stage4CirclePulseTweens.set(circle, pulseTween);
                }
            });
            
            startStage4ShadingPulse(circle);
        });
        
        circle.on('pointerout', () => {
            if (!stage4InitialAnimationComplete) return;
            
            const pulseTween = stage4CirclePulseTweens.get(circle);
            if (pulseTween) {
                pulseTween.kill();
                stage4CirclePulseTweens.delete(circle);
            }
            
            const floatingState = stage4FloatingStates.get(circle);
            if (floatingState) {
                const anchor = circle.getAnchor();
                floatingState.currentX = circle.x - anchor.x;
                floatingState.currentY = circle.y - anchor.y;
                floatingState.velocityX = 0;
                floatingState.velocityY = 0;
            }
            
            stage4CircleHoverStates.set(circle, false);
            
            gsap.to(circle, {
                radius: originalRadius,
                duration: 0.6,
                ease: "power2.inOut",
                onUpdate: () => {
                    circle.setRadius(circle.radius);
                }
            });
            
            stopStage4ShadingPulse(circle);
        });
    };
    
    // Add hover growth to all stage 4 procedural circles
    stage4ProceduralCircles.forEach(({ circle, originalRadius }, index) => {
        stage4CirclePaletteIndexMap.set(circle, index);
        addStage4HoverGrowth(circle, originalRadius);
    });
    
    // Add hover growth to stage 4 center circle with special behavior
    stage4CirclePaletteIndexMap.set(stage4CenterCircle, stage4ProceduralCircles.length);
    stage4CenterCircle.enableInteractive();
    
    stage4CenterCircle.on('pointerover', () => {
        if (!stage4InitialAnimationComplete) return;
        if (stage4CirclePressStates.get(stage4CenterCircle)) return;
        
        stage4CircleHoverStates.set(stage4CenterCircle, true);
        stage4CenterCircle.setAnchor(stage4CenterCircle.x, stage4CenterCircle.y, true);
        
        const existingCenterPulse = stage4CirclePulseTweens.get(stage4CenterCircle);
        if (existingCenterPulse) {
            existingCenterPulse.kill();
            stage4CirclePulseTweens.delete(stage4CenterCircle);
        }
        
        gsap.to(stage4CenterCircle, {
            radius: stage4CircleGrowthRadius,
            duration: 0.3,
            ease: "power2.out",
            onUpdate: () => {
                stage4CenterCircle.setRadius(stage4CenterCircle.radius);
            },
            onComplete: () => {
                if (!stage4CircleHoverStates.get(stage4CenterCircle)) return;
                
                const pulseTween = gsap.to(stage4CenterCircle, {
                    radius: stage4CircleGrowthRadius + stage4SizePulseAmount,
                    duration: stage4SizePulseDuration / 2,
                    ease: "power4.inOut",
                    yoyo: true,
                    repeat: -1,
                    onUpdate: () => {
                        stage4CenterCircle.setRadius(stage4CenterCircle.radius);
                    }
                });
                stage4CirclePulseTweens.set(stage4CenterCircle, pulseTween);
            }
        });
        
        startStage4ShadingPulse(stage4CenterCircle);
        stage4ProceduralCircles.forEach(({ circle }) => {
            startStage4ShadingPulse(circle);
        });
    });
    
    stage4CenterCircle.on('pointerout', () => {
        if (!stage4InitialAnimationComplete) return;
        
        const pulseTween = stage4CirclePulseTweens.get(stage4CenterCircle);
        if (pulseTween) {
            pulseTween.kill();
            stage4CirclePulseTweens.delete(stage4CenterCircle);
        }
        
        stage4CircleHoverStates.set(stage4CenterCircle, false);
        
        gsap.to(stage4CenterCircle, {
            radius: stage4CenterCircleRadius,
            duration: 0.6,
            ease: "power2.inOut",
            onUpdate: () => {
                stage4CenterCircle.setRadius(stage4CenterCircle.radius);
            }
        });
        
        stopStage4ShadingPulse(stage4CenterCircle);
        stage4ProceduralCircles.forEach(({ circle }) => {
            stopStage4ShadingPulse(circle);
        });
    });
    
    // ===== STAGE 4: ESTABLISH LINKS =====
    stage4ProceduralCircles.forEach(({ circle }) => {
        circle.linked.add(stage4CenterCircle);
        stage4CenterCircle.linked.add(circle);
    });
    
    // ===== STAGE 4: INITIALIZE STATES =====
    stage4ProceduralCircles.forEach(({ circle }) => {
        stage4FloatingStates.set(circle, createStage4FloatingState());
        stage4CircleHoverStates.set(circle, false);
        stage4CirclePressStates.set(circle, false);
    });
    
    stage4CircleHoverStates.set(stage4CenterCircle, false);
    stage4CirclePressStates.set(stage4CenterCircle, false);
    
    // ===== STAGE 4: CREATE CORNER TEXT OVERLAYS =====
    interface Stage4CircleOverlay {
        cornerTextElement: HTMLDivElement;
        updateFn: () => void;
    }
    
    const stage4CircleOverlays = new Map<LinkCircle, Stage4CircleOverlay>();
    
    const createStage4CircleOverlay = (circle: LinkCircle, circleRadius: number, cornerText: string): Stage4CircleOverlay => {
        const cornerTextElement = document.createElement('div');
        cornerTextElement.innerHTML = cornerText.replace(/\n/g, '<br>');
        cornerTextElement.style.position = 'absolute';
        cornerTextElement.style.fontFamily = '"EB Garamond", serif';
        cornerTextElement.style.fontSize = '16px';
        cornerTextElement.style.lineHeight = '1.2';
        cornerTextElement.style.color = '#000000';
        cornerTextElement.style.pointerEvents = 'none';
        cornerTextElement.style.whiteSpace = 'pre';
        cornerTextElement.style.opacity = '0';
        
        htmlOverlay.overlayElement.appendChild(cornerTextElement);
        
        const updateFn = () => {
            queueOverlayUpdate(htmlOverlay, () => {
                const currentCircleRadius = circle.radius;
                const textOffsetDistance = currentCircleRadius;
                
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
        
        updateFn();
        
        return {
            cornerTextElement,
            updateFn
        };
    };
    
    // Create overlays for all stage 4 circles
    stage4ProceduralCircles.forEach(({ circle, originalRadius, label }) => {
        const overlay = createStage4CircleOverlay(circle, originalRadius, label);
        stage4CircleOverlays.set(circle, overlay);
    });
    
    const stage4CenterCircleOverlay = createStage4CircleOverlay(stage4CenterCircle, stage4CenterCircleRadius, '<i>fig.1</i>\n<b>ConFusion Lab</b>');
    stage4CircleOverlays.set(stage4CenterCircle, stage4CenterCircleOverlay);
    
    console.log('🟣 Stage 4 text overlays created');
    
    // ===== STAGE 4: CREATE ENTRANCE/EXIT TIMELINE =====
    // Set initial anchors at center
    stage4CenterCircle.setAnchor(stage4CenterX, stage4CenterY, true);
    stage4ProceduralCircles.forEach(({ circle }) => {
        circle.setAnchor(stage4CenterX, stage4CenterY, true);
    });
    
    // Create timeline (paused by default)
    const stage4EntranceTimeline = gsap.timeline({
        paused: true,
        onStart: () => {
            stage4InitialAnimationComplete = false;
        },
        onComplete: () => {
            if (stage4EntranceTimeline.progress() === 1) {
                stage4CircleManifestoSpawned = true;
                stage4CenterCircleAnimated = true;
                stage4InitialAnimationComplete = true;
                console.log('🟣 Stage 4 entrance animation complete');
            }
        },
        onReverseComplete: () => {
            console.log('🟣 Stage 4 exit animation complete');
            stage4CircleManifestoSpawned = false;
            stage4CenterCircleAnimated = false;
            stage4InitialAnimationComplete = false;
            
            stage4CenterCircle.setAnchor(stage4CenterX, stage4CenterY, true);
            stage4ProceduralCircles.forEach(({ circle }, index) => {
                circle.setAnchor(stage4CenterX, stage4CenterY, true);
                
                const gsapAnchor = stage4CircleAnchors[index];
                if (gsapAnchor) {
                    gsapAnchor.x = stage4CenterX;
                    gsapAnchor.y = stage4CenterY;
                }
                
                const floatingState = stage4FloatingStates.get(circle);
                if (floatingState) {
                    floatingState.interpolation = 0;
                }
            });
            
            stage4VisibilityWrapper.alpha = 0;
            stage4CircleOverlays.forEach((overlay) => {
                overlay.cornerTextElement.style.opacity = '0';
            });
            // Keep stage 4 text visible (don't hide)
        }
    });
    
    // Step 1: Grow all circles from 0 to target radius
    stage4EntranceTimeline.to(stage4CenterCircle, {
        radius: stage4CenterCircleRadius,
        duration: 0.8,
        ease: "power2.out",
        onUpdate: () => {
            stage4CenterCircle.setRadius(stage4CenterCircle.radius);
        }
    }, 0);
    
    // Animate center circle text overlay as it grows
    const centerOverlay = stage4CircleOverlays.get(stage4CenterCircle);
    if (centerOverlay) {
        const centerOpacityProxy = { value: 0 };
        stage4EntranceTimeline.to(centerOpacityProxy, {
            value: 1,
            duration: 0.8,
            ease: "power2.out",
            onUpdate: () => {
                centerOverlay.cornerTextElement.style.opacity = centerOpacityProxy.value.toString();
            }
        }, 0);
    }
    
    // Animate left text block in (word animation triggered by scroll observer)
    const textBlockOpacityProxy = { value: 0 };
    stage4EntranceTimeline.to(textBlockOpacityProxy, {
        value: 1,
        duration: 1.0,
        ease: "power2.out",
        onUpdate: () => {
            stage4TextBlock.style.opacity = textBlockOpacityProxy.value.toString();
        }
    }, 0);
    
    stage4ProceduralCircles.forEach(({ circle, originalRadius }) => {
        stage4EntranceTimeline.to(circle, {
            radius: originalRadius,
            duration: 0.8,
            ease: "power2.out",
            onUpdate: () => {
                circle.setRadius(circle.radius);
            }
        }, 0);
    });
    
    // Step 2: Move outer circles to their target positions with stagger
    const stage4CircleAnchors = stage4ProceduralCircles.map(({ circle, targetPosition }) => {
        const anchor = { x: stage4CenterX, y: stage4CenterY };
        
        if (targetPosition) {
            const startTime = 0.8 + stage4ProceduralCircles.indexOf(stage4ProceduralCircles.find(p => p.circle === circle)!) * 0.1;
            
            stage4EntranceTimeline.to(anchor, {
                x: targetPosition.x,
                y: targetPosition.y,
                duration: 1.2,
                ease: "power2.inOut",
                onUpdate: () => {
                    circle.setAnchor(anchor.x, anchor.y, false);
                }
            }, startTime);
            
            const floatingState = stage4FloatingStates.get(circle);
            if (floatingState) {
                stage4EntranceTimeline.to(floatingState, {
                    interpolation: 1,
                    duration: 1.2,
                    ease: "power2.out"
                }, startTime);
            }
            
            // Animate text overlay opacity in sync with circle movement
            const overlay = stage4CircleOverlays.get(circle);
            if (overlay) {
                const opacityProxy = { value: 0 };
                stage4EntranceTimeline.to(opacityProxy, {
                    value: 1,
                    duration: 1.2,
                    ease: "power2.inOut",
                    onUpdate: () => {
                        overlay.cornerTextElement.style.opacity = opacityProxy.value.toString();
                    }
                }, startTime);
            }
        }
        
        return anchor;
    });
    
    // ===== CREATE LINK CIRCLES (STAGE 1) =====
    // Create a container for stage 1 circles to isolate linking
    const stage1Container = createTaggedContainer('stage1-circles');
    container.addChild(stage1Container);
    
    // CircleManifesto with physics config for pull behavior
    const circleManifestoPhysicsConfig: LinkCirclePhysicsConfig = {
        followStrength: 0.15,
        maxOffset: 60,
        acceleration: 0.08,
        damping: 0.85,
        returnForce: 0.05,
        returnDamping: 0.9
    };
    const circleManifesto = new LinkCircle(
        circleManifestoPosition.x,
        circleManifestoPosition.y,
        circleManifestoRadius,
        0xffffff,
        unlinkThreshold,
        'Manifesto',
        circleManifestoPhysicsConfig
    );
    
    // Other circles - circleCursor without physics, the rest with shared physics config
    const circleCursor = new LinkCircle(circleCursorPosition.x, circleCursorPosition.y, circleCursorRadius, 0xffffff, unlinkThreshold, 'Cursor');
    circleCursor.eventMode = 'none'; // Disable pointer events on cursor circle so it doesn't block other circles
    const circleProjects = new LinkCircle(circleProjectsPosition.x, circleProjectsPosition.y, circleProjectsRadius, 0xffffff, unlinkThreshold, 'Projects', circleManifestoPhysicsConfig);
    const circleExperiment = new LinkCircle(circleExperimentPosition.x, circleExperimentPosition.y, circleExperimentRadius, 0xffffff, unlinkThreshold, 'Experiment', circleManifestoPhysicsConfig);
    const circleJournal = new LinkCircle(circleJournalPosition.x, circleJournalPosition.y, circleJournalRadius, 0xffffff, unlinkThreshold, 'Journal', circleManifestoPhysicsConfig);
    const circleCollaborate = new LinkCircle(circleCollaboratePosition.x, circleCollaboratePosition.y, circleCollaborateRadius, 0xffffff, unlinkThreshold, 'Collaborate', circleManifestoPhysicsConfig);
    
    // Remove shading from circleCursor (using custom shading system instead)
    
    // Limit circleCursor to only link to one circle at a time
    circleCursor.maxSimultaneousLinks = 1;
    
    // ===== SETUP HOVER GROWTH FOR ALL 5 CIRCLES =====
    // Helper function to add hover growth behavior to a circle
    const addHoverGrowth = (circle: LinkCircle, originalRadius: number) => {
        const growthScale = circleGrowthRadius / originalRadius;
        
        circle.enableInteractive();
        
        circle.on('pointerover', () => {
            // Don't allow hover until initial animation is complete
            if (!initialAnimationComplete) return;
            
            // Don't allow hover during press
            if (circlePressStates.get(circle)) return;
            
            // Don't allow hover for manifesto when it's animating to center
            if (circle === circleManifesto && manifestoAnimatingToCenter) return;
            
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
            
            // Animate custom shading circle to this circle
            animateShadingToCircle(circle);
            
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
            
            // Animate custom shading circle back to cursor
            animateShadingToCursor();
            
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
    
    // Add hover growth to all 5 circles with physics
    addHoverGrowth(circleManifesto, circleManifestoRadius);
    addHoverGrowth(circleProjects, circleProjectsRadius);
    addHoverGrowth(circleExperiment, circleExperimentRadius);
    addHoverGrowth(circleJournal, circleJournalRadius);
    addHoverGrowth(circleCollaborate, circleCollaborateRadius);
    
    // Track if manifesto is animating to center
    let manifestoAnimatingToCenter = false;
    
    // Track if any circle is animating out
    let circlesAnimatingOut = false;
    
    // Track if overlays should be active (for dashed circles and corner text)
    let overlaysActive = true;
    
    // Reusable function to disable overlays (dashed circles and corner text)
    const disableOverlays = () => {
        overlaysActive = false;
        
        // Animate all circle overlays to "out" state
        circleOverlays.forEach((overlay) => {
            if (overlay.wasInsideRadius) {
                gsap.to(overlay.dashState, {
                    dashLength: dashedCircleConfig.dashLengthOut,
                    gapLength: dashedCircleConfig.gapLengthOut,
                    duration: dashedCircleConfig.animationDuration,
                    ease: "power2.in",
                    onUpdate: overlay.updateFn
                });
                overlay.wasInsideRadius = false;
            }
            
            // Fade out corner text
            overlay.cornerTextElement.style.opacity = '0';
        });
    };
    
    // Add click handler to circleManifesto (in addition to hover)
    let manifestoPressState = {
        isPressed: false,
        originalScaleX: 1,
        originalScaleY: 1,
        pressRadius: 0
    };
    
    circleManifesto.on('pointerdown', (event: PIXI.FederatedPointerEvent) => {
        // Only allow click after initial entrance animation is complete
        if (!initialAnimationComplete) {
            console.log('🎬 Circle Manifesto click ignored - initial animation still in progress');
            return;
        }
        
        // Prevent multiple clicks while animating
        if (manifestoAnimatingToCenter || circlesAnimatingOut) {
            console.log('🎬 Circle Manifesto click ignored - already animating');
            return;
        }
        
        // Stop propagation so the click doesn't bubble up
        event.stopPropagation();
        
        // Mark circle as being pressed (prevents hover)
        circlePressStates.set(circleManifesto, true);
        
        // Store current state
        manifestoPressState.isPressed = true;
        manifestoPressState.originalScaleX = circleManifesto.scale.x;
        manifestoPressState.originalScaleY = circleManifesto.scale.y;
        manifestoPressState.pressRadius = circleManifesto.radius;
        
        // Ensure no conflicting scale tweens
        gsap.killTweensOf(circleManifesto.scale);
        // Scale down to 90% (10% smaller)
        gsap.to(circleManifesto.scale, {
            x: manifestoPressState.originalScaleX * 0.9,
            y: manifestoPressState.originalScaleY * 0.9,
            duration: 0.1,
            ease: "power2.out"
        });
    });
    
    circleManifesto.on('pointerup', (event: PIXI.FederatedPointerEvent) => {
        if (!manifestoPressState.isPressed) return;
        
        // Convert pointer to container-local coordinates
        const local = container.toLocal(new PIXI.Point(event.global.x, event.global.y));
        const circleDx = local.x - circleManifesto.x;
        const circleDy = local.y - circleManifesto.y;
        const circleDistance = Math.sqrt(circleDx * circleDx + circleDy * circleDy);
        
        manifestoPressState.isPressed = false;
        circlePressStates.set(circleManifesto, false);
        
        if (circleDistance <= manifestoPressState.pressRadius) {
            // Valid click - start animation to center
            manifestoAnimatingToCenter = true;
            console.log('🎬 Circle Manifesto clicked - animating to center from:', 
                       `x=${circleManifesto.x.toFixed(1)}, y=${circleManifesto.y.toFixed(1)}, scale=${circleManifesto.scale.x.toFixed(2)}`);
            
            // Stop propagation
            event.stopPropagation();
            
            // Disable overlays (dashed circles and corner text)
            disableOverlays();
            
            // Disable hover and floating for this circle
            circleHoverStates.set(circleManifesto, false);
            
            // Lock anchor at current position (prevents physics from moving it)
            circleManifesto.setAnchor(circleManifesto.x, circleManifesto.y, true);
            
            // Reset floating state to prevent drift
            const floatingState = floatingStates.get(circleManifesto);
            if (floatingState) {
                floatingState.currentX = 0;
                floatingState.currentY = 0;
                floatingState.velocityX = 0;
                floatingState.velocityY = 0;
            }
            
            // Kill all existing animations (position, scale, radius)
            gsap.killTweensOf(circleManifesto);
            gsap.killTweensOf(circleManifesto.scale);
            
            // Calculate center position
            const centerX = app.renderer.width / 2;
            const centerY = app.renderer.height / 2;
            
            // --- Calculate Circle Manifesto Target Scale ---
            // Match the circle in the video (141px radius in 1512x982 video)
            const videoWidth = 1512;
            const videoHeight = 982;
            const videoCircleRadius = 141;
            
            // Calculate video scale factor (cover mode = max scale to fill screen)
            const videoScaleX = app.renderer.width / videoWidth;
            const videoScaleY = app.renderer.height / videoHeight;
            const videoScale = Math.max(videoScaleX, videoScaleY);
            
            // Calculate target radius for circleManifesto to match video circle
            const targetCircleRadius = videoCircleRadius * videoScale;
            
            console.log('🎬 Video scale:', videoScale.toFixed(3), 
                       '| Target circle radius:', targetCircleRadius.toFixed(1));
            
            // Animate all other circles out immediately (start right away)
            console.log('🎬 Animating other circles to scale 0');
            gsap.to(circleCursor.scale, {
                x: 0,
                y: 0,
                duration: 1.0,
                ease: "power2.inOut"
            });
            
            gsap.to(circleProjects.scale, {
                x: 0,
                y: 0,
                duration: 1.0,
                ease: "power2.inOut"
            });
            
            gsap.to(circleExperiment.scale, {
                x: 0,
                y: 0,
                duration: 1.0,
                ease: "power2.inOut"
            });
            
            gsap.to(circleJournal.scale, {
                x: 0,
                y: 0,
                duration: 1.0,
                ease: "power2.inOut"
            });
            
            gsap.to(circleCollaborate.scale, {
                x: 0,
                y: 0,
                duration: 1.0,
                ease: "power2.inOut"
            });
            
            // Create a timeline to ensure ALL animations complete before advancing to stage 2
            const manifestoTimeline = gsap.timeline({
                onComplete: () => {
                    console.log('🎬 Circle Manifesto animation complete - advancing to stage 2');
                    // Only advance to stage 2 after ALL animations are complete
                    engine.setAnimationStage(engine.getAnimationStage() + 1);
                }
            });
            
            // Add all animations to timeline (they run in parallel with same duration)
            // Position and radius animation - animate to center and target radius
            manifestoTimeline.to(circleManifesto, {
                x: centerX,
                y: centerY,
                radius: targetCircleRadius,
                duration: 0.5,
                ease: "power2.inOut",
                onUpdate: () => {
                    circleManifesto.setRadius(circleManifesto.radius);
                }
            }, 0); // Start at time 0
            
            // Scale animation (back to 1.0, removing any hover growth)
            manifestoTimeline.to(circleManifesto.scale, {
                x: 1,
                y: 1,
                duration: 0.5,
                ease: "power2.inOut"
            }, 0); // Start at time 0 (parallel with position)
            
        } else {
            // Outside radius - just restore scale
            gsap.killTweensOf(circleManifesto.scale);
            gsap.to(circleManifesto.scale, {
                x: manifestoPressState.originalScaleX,
                y: manifestoPressState.originalScaleY,
                duration: 0.1,
                ease: "power2.out"
            });
        }
    });

    // Cancel press if pointer released outside or leaves the circle
    circleManifesto.on('pointerupoutside', () => {
        if (!manifestoPressState.isPressed) return;
        manifestoPressState.isPressed = false;
        circlePressStates.set(circleManifesto, false);
        gsap.killTweensOf(circleManifesto.scale);
        gsap.to(circleManifesto.scale, {
            x: manifestoPressState.originalScaleX,
            y: manifestoPressState.originalScaleY,
            duration: 0.1,
            ease: "power2.out"
        });
    });
    circleManifesto.on('pointerout', () => {
        if (!manifestoPressState.isPressed) return;
        manifestoPressState.isPressed = false;
        circlePressStates.set(circleManifesto, false);
        gsap.killTweensOf(circleManifesto.scale);
        gsap.to(circleManifesto.scale, {
            x: manifestoPressState.originalScaleX,
            y: manifestoPressState.originalScaleY,
            duration: 0.1,
            ease: "power2.out"
        });
    });
    
    circleManifesto.on('pointermove', (event: PIXI.FederatedPointerEvent) => {
        if (!manifestoPressState.isPressed) return;
        
        // Check if pointer moved outside the circle's current radius (use container-local coords)
        const local = container.toLocal(new PIXI.Point(event.global.x, event.global.y));
        const dx = local.x - circleManifesto.x;
        const dy = local.y - circleManifesto.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        // Use current circle radius, not the press radius
        if (distance > circleManifesto.radius) {
            // Moved outside - restore scale and cancel press
            manifestoPressState.isPressed = false;
            circlePressStates.set(circleManifesto, false);
            gsap.to(circleManifesto.scale, {
                x: manifestoPressState.originalScaleX,
                y: manifestoPressState.originalScaleY,
                duration: 0.1,
                ease: "power2.out"
            });
        }
    });
    
    // Helper function to animate all circles out (without advancing to stage 2)
    const animateAllCirclesOut = (navigateToUrl?: string) => {
        console.log('🎬 Animating all circles to scale 0');
        
        // Disable overlays (dashed circles and corner text)
        disableOverlays();
        
        gsap.to(circleManifesto.scale, {
            x: 0,
            y: 0,
            duration: 1.0,
            ease: "power2.inOut"
        });
        
        gsap.to(circleCursor.scale, {
            x: 0,
            y: 0,
            duration: 1.0,
            ease: "power2.inOut"
        });
        
        gsap.to(circleProjects.scale, {
            x: 0,
            y: 0,
            duration: 1.0,
            ease: "power2.inOut"
        });
        
        gsap.to(circleExperiment.scale, {
            x: 0,
            y: 0,
            duration: 1.0,
            ease: "power2.inOut"
        });
        
        gsap.to(circleJournal.scale, {
            x: 0,
            y: 0,
            duration: 1.0,
            ease: "power2.inOut"
        });
        
        gsap.to(circleCollaborate.scale, {
            x: 0,
            y: 0,
            duration: 1.0,
            ease: "power2.inOut",
            onComplete: () => {
                // Navigate to URL after animation completes (if provided)
                if (navigateToUrl) {
                    try {
                        // Hide Pixi canvas before navigating
                        const pixiCanvas = app.view as HTMLCanvasElement | undefined;
                        if (pixiCanvas && pixiCanvas.style) {
                            pixiCanvas.style.display = 'none';
                        }
                    } catch (e) {
                        console.warn('⚠️ Failed to hide Pixi canvas before navigation', e);
                    }
                    console.log('🎬 Navigating to:', navigateToUrl);
                    window.location.href = navigateToUrl;
                }
            }
        });
    };
    
    // Helper function to add click handler to non-manifesto circles
    const addNonManifestoClickHandler = (circle: LinkCircle, circleName: string, navigateToUrl: string) => {
        const pressState = {
            isPressed: false,
            originalScaleX: 1,
            originalScaleY: 1,
            pressRadius: 0
        };
        
        circle.on('pointerdown', (event: PIXI.FederatedPointerEvent) => {
            // Only allow click after initial entrance animation is complete
            if (!initialAnimationComplete) {
                console.log(`🎬 ${circleName} click ignored - initial animation still in progress`);
                return;
            }
            
            // Prevent multiple clicks while animating
            if (manifestoAnimatingToCenter || circlesAnimatingOut) {
                console.log(`🎬 ${circleName} click ignored - already animating`);
                return;
            }
            
            // Stop propagation so the click doesn't bubble up
            event.stopPropagation();
            
            // Mark circle as being pressed (prevents hover)
            circlePressStates.set(circle, true);
            
            // Store current state
            pressState.isPressed = true;
            pressState.originalScaleX = circle.scale.x;
            pressState.originalScaleY = circle.scale.y;
            pressState.pressRadius = circle.radius;
            
            // Ensure no conflicting scale tweens
            gsap.killTweensOf(circle.scale);
            // Scale down to 90% (10% smaller)
            gsap.to(circle.scale, {
                x: pressState.originalScaleX * 0.9,
                y: pressState.originalScaleY * 0.9,
                duration: 0.1,
                ease: "power2.out"
            });
        });
        
        circle.on('pointerup', (event: PIXI.FederatedPointerEvent) => {
            if (!pressState.isPressed) return;
            
            // Convert to container-local coordinates
            const local = container.toLocal(new PIXI.Point(event.global.x, event.global.y));
            const dx = local.x - circle.x;
            const dy = local.y - circle.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            pressState.isPressed = false;
            circlePressStates.set(circle, false);
            
            if (distance <= pressState.pressRadius) {
                // Valid click - execute action
                circlesAnimatingOut = true;
                console.log(`🎬 ${circleName} clicked - animating all circles out`);
                
                // Stop propagation
                event.stopPropagation();
                
                // Restore scale first
                gsap.killTweensOf(circle.scale);
                gsap.to(circle.scale, {
                    x: pressState.originalScaleX,
                    y: pressState.originalScaleY,
                    duration: 0.1,
                    ease: "power2.out"
                });
                
                // Animate all circles to scale 0 (without advancing to stage 2)
                animateAllCirclesOut(navigateToUrl);
            } else {
                // Outside radius - just restore scale
                gsap.killTweensOf(circle.scale);
                gsap.to(circle.scale, {
                    x: pressState.originalScaleX,
                    y: pressState.originalScaleY,
                    duration: 0.1,
                    ease: "power2.out"
                });
            }
        });
        
        circle.on('pointermove', (event: PIXI.FederatedPointerEvent) => {
            if (!pressState.isPressed) return;
            
            // Check if pointer moved outside the circle's current radius (use container-local coords)
            const local = container.toLocal(new PIXI.Point(event.global.x, event.global.y));
            const dx = local.x - circle.x;
            const dy = local.y - circle.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            // Use current circle radius, not the press radius
            if (distance > circle.radius) {
                // Moved outside - restore scale and cancel press
                pressState.isPressed = false;
                circlePressStates.set(circle, false);
                gsap.killTweensOf(circle.scale);
                gsap.to(circle.scale, {
                    x: pressState.originalScaleX,
                    y: pressState.originalScaleY,
                    duration: 0.1,
                    ease: "power2.out"
                });
            }
        });

        // Also handle leaving or releasing outside
        circle.on('pointerupoutside', () => {
            if (!pressState.isPressed) return;
            pressState.isPressed = false;
            circlePressStates.set(circle, false);
            gsap.killTweensOf(circle.scale);
            gsap.to(circle.scale, {
                x: pressState.originalScaleX,
                y: pressState.originalScaleY,
                duration: 0.1,
                ease: "power2.out"
            });
        });
        circle.on('pointerout', () => {
            if (!pressState.isPressed) return;
            pressState.isPressed = false;
            circlePressStates.set(circle, false);
            gsap.killTweensOf(circle.scale);
            gsap.to(circle.scale, {
                x: pressState.originalScaleX,
                y: pressState.originalScaleY,
                duration: 0.1,
                ease: "power2.out"
            });
        });
    };
    
    // Add click handlers to all non-manifesto circles
    addNonManifestoClickHandler(circleProjects, 'Circle Projects', 'https://www.confusionlab.com/projects');
    addNonManifestoClickHandler(circleExperiment, 'Circle Experiment', 'https://www.confusionlab.com/experiments');
    addNonManifestoClickHandler(circleJournal, 'Circle Journal', 'https://www.confusionlab.com/jounrals');
    addNonManifestoClickHandler(circleCollaborate, 'Circle Collaborate', 'https://www.confusionlab.com/collaborate');
    
    // Set initial scale to 0 for all circles
    circleManifesto.scale.set(0, 0);
    circleCursor.scale.set(0, 0);
    circleProjects.scale.set(0, 0);
    circleExperiment.scale.set(0, 0);
    circleJournal.scale.set(0, 0);
    circleCollaborate.scale.set(0, 0);
    
    // Add circles to stage 1 container (isolated linking)
    stage1Container.addChild(circleManifesto);
    stage1Container.addChild(circleCursor);
    stage1Container.addChild(circleProjects);
    stage1Container.addChild(circleExperiment);
    stage1Container.addChild(circleJournal);
    stage1Container.addChild(circleCollaborate);
    
    // ===== CUSTOM SHADING SYSTEM =====
    // Create instant cursor shading circle (always follows cursor, no delay)
    const instantCursorShading = createTaggedGraphics('shading');
    instantCursorShading.beginFill(0x000000); // Black
    instantCursorShading.drawCircle(0, 0, circleCursorRadius*2); // Same size as cursor
    instantCursorShading.endFill();
    instantCursorShading.alpha = 0; // Start at 0, will animate in
    instantCursorShading.eventMode = 'none'; // Disable pointer events
    stage1Container.addChild(instantCursorShading);
    
    // Create custom shading circle that follows cursor normally, animates to hovered circles
    const customShadingCircle = createTaggedGraphics('shading');
    customShadingCircle.beginFill(0x1e2321); // rgba(30, 35, 33)
    customShadingCircle.drawCircle(0, 0, circleCursorRadius * 2.0); // 2x cursor radius
    customShadingCircle.endFill();
    customShadingCircle.alpha = 0; // Start at 0, will animate in
    customShadingCircle.eventMode = 'none'; // Disable pointer events
    stage1Container.addChild(customShadingCircle);
    
    // Track current target for shading circle
    const shadingHoverLerpSpeed = 0.2; // Lerp speed when hovering or transitioning (0-1, lower = slower/smoother)
    let shadingTarget: LinkCircle | null = null;
    let shadingCurrentRadius = circleCursorRadius * 2.0; // 2x cursor radius
    let shadingLerpValue = { value: 1.0 }; // Use object for GSAP animation
    
    // Function to animate shading circle to a target circle
    const animateShadingToCircle = (targetCircle: LinkCircle) => {
        // Set target; per-frame lerp will handle smooth motion
        shadingTarget = targetCircle;
        
        // Kill any ongoing lerp animations
        gsap.killTweensOf(shadingLerpValue);
        
        // Instantly set lerp to slow speed when entering hover
        shadingLerpValue.value = shadingHoverLerpSpeed;
    };
    
    // Function to animate shading circle back to cursor
    const animateShadingToCursor = () => {
        // Clear target; per-frame lerp will handle smooth motion back to cursor
        shadingTarget = null;
        
        // Kill any ongoing lerp animations
        gsap.killTweensOf(shadingLerpValue);
        
        // Stay at 0.05 for 0.5s, then ramp to 1.0 over 0.5s
        gsap.to(shadingLerpValue, {
            value: 1.0,
            duration: 0.2,
            delay: 0.2,
            ease: "power2.out"
        });
    };
    
    // Set initial position to cursor
    instantCursorShading.x = circleCursor.x + circleCursor.body.x;
    instantCursorShading.y = circleCursor.y + circleCursor.body.y;
    customShadingCircle.x = circleCursor.x + circleCursor.body.x;
    customShadingCircle.y = circleCursor.y + circleCursor.body.y;
    
    // ===== CIRCLE ENTRANCE ANIMATIONS =====
    // Animate 5 circles to scale 1 (grow from center) with 0.3s stagger
    // CircleCursor animates in separately on first mouse movement
    // Total animation sequence: 1.5s of staggers + 3s duration = completes at 4.5s
    
    let circlesAnimationStarted = false;
    const startCirclesAnimation = () => {
        if (circlesAnimationStarted) return;
        circlesAnimationStarted = true;
        circleManifestoSpawned = true; // Mark as spawned so interactions work
        
        console.log('🎬 Starting all circle entrance animations with 1s base delay + 0.3s stagger');
        
        // Circle 1: CircleManifesto (delay: 1s)
        gsap.to(circleManifesto.scale, {
            x: 1,
            y: 1,
            duration: 3.0,
            ease: "power2.inOut",
            delay: 0.3
        });
        
        // CircleCursor is not animated here - it will animate in on first mouse movement
        
        // Circle 3: CircleProjects (delay: 1.6s)
        gsap.to(circleProjects.scale, {
            x: 1,
            y: 1,
            duration: 3.0,
            ease: "power2.inOut",
            delay: 0.9
        });
        
        // Circle 4: CircleExperiment (delay: 1.9s)
        gsap.to(circleExperiment.scale, {
            x: 1,
            y: 1,
            duration: 3.0,
            ease: "power2.inOut",
            delay: 1.2
        });
        
        // Circle 5: CircleJournal (delay: 2.2s)
        gsap.to(circleJournal.scale, {
            x: 1,
            y: 1,
            duration: 3.0,
            ease: "power2.inOut",
            delay: 1.5
        });
        
        // Circle 6: CircleCollaborate (delay: 2.5s)
        gsap.to(circleCollaborate.scale, {
            x: 1,
            y: 1,
            duration: 3.0,
            ease: "power2.inOut",
            delay: 1.8,
            onComplete: () => {
                // Mark animation complete when the last circle finishes
                initialAnimationComplete = true;
                console.log('🎬 All circle entrance animations complete');
                
                // Check if cursor is already inside any circles and trigger hover manually
                // Only do this AFTER real pointer movement (avoid default center hover)
                if (cursorCircleAnimated) {
                const mouse = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
                if (mouse.x !== undefined && mouse.y !== undefined) {
                    const circlesToCheck = [
                        { circle: circleManifesto, originalRadius: circleManifestoRadius },
                        { circle: circleProjects, originalRadius: circleProjectsRadius },
                        { circle: circleExperiment, originalRadius: circleExperimentRadius },
                        { circle: circleJournal, originalRadius: circleJournalRadius },
                        { circle: circleCollaborate, originalRadius: circleCollaborateRadius }
                    ];
                    
                    circlesToCheck.forEach(({ circle, originalRadius }) => {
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
                }
            }
        });
    };
    
    // ===== CREATE IBM FONT TEXT USING UTILITY =====
    console.log('🔤 Creating IBM font text using utility...');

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
    
    // Create overlays for all 5 circles with physics
    const circleManifestoOverlay = createCircleOverlay(circleManifesto, circleManifestoRadius, '<i>fig.1</i>\n<b>Confusion Lab\nManifesto</b>');
    const circleProjectsOverlay = createCircleOverlay(circleProjects, circleProjectsRadius, '<i>fig.2</i>\n<b>Projects</b>');
    const circleExperimentOverlay = createCircleOverlay(circleExperiment, circleExperimentRadius, '<i>fig.3</i>\n<b>Experiments</b>');
    const circleJournalOverlay = createCircleOverlay(circleJournal, circleJournalRadius, '<i>fig.4</i>\n<b>Journals</b>');
    const circleCollaborateOverlay = createCircleOverlay(circleCollaborate, circleCollaborateRadius, '<i>fig.5</i>\n<b>Collaborate</b>');
    
    // Store in map for easy access
    circleOverlays.set(circleManifesto, circleManifestoOverlay);
    circleOverlays.set(circleProjects, circleProjectsOverlay);
    circleOverlays.set(circleExperiment, circleExperimentOverlay);
    circleOverlays.set(circleJournal, circleJournalOverlay);
    circleOverlays.set(circleCollaborate, circleCollaborateOverlay);
    
    // Animate corner text fade-in with 2.5s delay and 3s duration (starts early, before circles finish)
    circleOverlays.forEach((overlay) => {
        gsap.to(overlay.cornerTextElement, {
            opacity: 1,
            duration: 3.0,
            delay: 2.5,
            ease: "power2.inOut"
        });
    });
    
    // Set cursor circle delay flag after 3s (same as text fade-in)
    setTimeout(() => {
        cursorCircleDelayPassed = true;
        console.log('🎬 Cursor circle delay passed - waiting for mouse movement');
    }, 3000);
    
    // Initialize floating states for all circles with physics (except circleCursor)
    floatingStates.set(circleManifesto, createFloatingState());
    floatingStates.set(circleProjects, createFloatingState());
    floatingStates.set(circleExperiment, createFloatingState());
    floatingStates.set(circleJournal, createFloatingState());
    floatingStates.set(circleCollaborate, createFloatingState());
    
    // Initialize hover states (all start as not hovered)
    circleHoverStates.set(circleManifesto, false);
    circleHoverStates.set(circleProjects, false);
    circleHoverStates.set(circleExperiment, false);
    circleHoverStates.set(circleJournal, false);
    circleHoverStates.set(circleCollaborate, false);
    
    // Initialize press states (all start as not pressed)
    circlePressStates.set(circleManifesto, false);
    circlePressStates.set(circleProjects, false);
    circlePressStates.set(circleExperiment, false);
    circlePressStates.set(circleJournal, false);
    circlePressStates.set(circleCollaborate, false);
    
    // ===== CREATE PARAGRAPH IMAGES (HTML-BASED) =====
    // Load and display paragraph images with random positioning animation
    const paragraphImagePaths = [
        'paragraphs/paragraph-1.png',
        'paragraphs/paragraph-2.png',
        'paragraphs/paragraph-3.png',
        'paragraphs/paragraph-4.png',
        'paragraphs/paragraph-5.png',
        'paragraphs/paragraph-6.png'
    ];
    
    // Configuration for paragraph animations
    const paragraphConfig = {
        changeIntervalSeconds: 1.0, // Base interval for position changes
        randomTimingVariation: 0.5, // Random variation in seconds (±0.3s means each paragraph changes at slightly different times)
        padding: -100, // Keep paragraphs this many pixels away from screen edges (in Pixi space)
        scale: 0.7, // Scale multiplier for paragraph images
        clusterStrength: 0.3, // 0-1: Probability of clustering near another paragraph (0 = fully random, 1 = always cluster)
        clusterRadius: 100, // Maximum distance from target paragraph when clustering (in Pixi space)
        edgeSnapStrength: 0.7, // 0-1: Probability of positioning near screen edges (0 = no edge bias, 1 = always near edges)
        edgeSnapMargin: 100 // Distance from edge to consider as "near edge" (in Pixi space)
    };
    
    // Interface for paragraph data (position in Pixi space, HTML element, dimensions)
    interface ParagraphData {
        element: HTMLImageElement;
        pixiX: number;
        pixiY: number;
        pixiWidth: number;
        pixiHeight: number;
        loaded: boolean;
    }
    
    // Array to store paragraph data
    const paragraphElements: ParagraphData[] = [];
    
    // Track if paragraphs have been removed
    let paragraphsRemoved = false;
    
    // Helper function to sample pixel color from composite texture and determine if background is dark
    const isBackgroundDark = (pixiX: number, pixiY: number): boolean => {
        const compositeTexture = engine.getCompositeTexture();
        if (!compositeTexture) return true; // Default to dark if no texture yet
        
        // Get the renderer to extract pixels
        const pixels = app.renderer.extract.pixels(compositeTexture);
        
        // Calculate pixel index (texture coordinates to pixel array index)
        const width = compositeTexture.width;
        const height = compositeTexture.height;
        
        // Clamp coordinates to texture bounds (samples closest edge if outside)
        // This ensures paragraphs outside the render area still get proper color
        const px = Math.floor(Math.max(0, Math.min(width - 1, pixiX)));
        const py = Math.floor(Math.max(0, Math.min(height - 1, pixiY)));
        
        // Get RGBA values (pixels is Uint8Array with RGBA data)
        const index = (py * width + px) * 4;
        const r = pixels[index] / 255;
        const g = pixels[index + 1] / 255;
        const b = pixels[index + 2] / 255;
        
        // Calculate relative luminance (perceptual brightness)
        // Using sRGB formula: Y = 0.2126*R + 0.7152*G + 0.0722*B
        const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        
        // Return true if dark (luminance below 0.65), false if light
        // More generous threshold: backgrounds up to 65% brightness are considered "dark" and get white text
        return luminance < 0.65;
    };
    
    // Helper function to update paragraph color based on background or cluster target
    const updateParagraphColor = (paragraph: ParagraphData, clusterTarget?: ParagraphData) => {
        // If clustering near another paragraph, inherit its color
        if (clusterTarget && clusterTarget.element.style.filter) {
            paragraph.element.style.filter = clusterTarget.element.style.filter;
            return;
        }
        
        // Otherwise, determine color based on background
        const isDark = isBackgroundDark(paragraph.pixiX, paragraph.pixiY);
        
        // Use CSS filter for color inversion
        if (isDark) {
            // Dark background -> white text (invert to white)
            paragraph.element.style.filter = 'invert(1) brightness(1)';
        } else {
            // Light background -> black text (no inversion)
            paragraph.element.style.filter = 'invert(0) brightness(1)';
        }
    };
    
    // Function to get random position within screen bounds (accounting for paragraph size and padding)
    // Note: Position is centered, so paragraph extends half its size in all directions
    // Supports clustering and edge snapping: positions can be biased towards other paragraphs or screen edges
    // Returns: { x, y, clusterTarget?: ParagraphData } (coordinates in Pixi space)
    const getRandomPosition = (paragraph: ParagraphData): { x: number; y: number; clusterTarget?: ParagraphData } => {
        const padding = paragraphConfig.padding;
        const halfWidth = paragraph.pixiWidth / 2;
        const halfHeight = paragraph.pixiHeight / 2;
        
        const minX = padding + halfWidth;
        const maxX = app.renderer.width - padding - halfWidth;
        const minY = padding + halfHeight;
        const maxY = app.renderer.height - padding - halfHeight;
        
        // First, check if we should snap to edge (highest priority)
        const shouldSnapToEdge = Math.random() < paragraphConfig.edgeSnapStrength;
        
        if (shouldSnapToEdge) {
            // Choose a random edge: 0=top, 1=right, 2=bottom, 3=left
            const edge = Math.floor(Math.random() * 4);
            const margin = paragraphConfig.edgeSnapMargin;
            
            let edgeX: number, edgeY: number;
            
            switch (edge) {
                case 0: // Top edge
                    edgeX = minX + Math.random() * (maxX - minX);
                    edgeY = minY + Math.random() * Math.min(margin, maxY - minY);
                    break;
                case 1: // Right edge
                    edgeX = maxX - Math.random() * Math.min(margin, maxX - minX);
                    edgeY = minY + Math.random() * (maxY - minY);
                    break;
                case 2: // Bottom edge
                    edgeX = minX + Math.random() * (maxX - minX);
                    edgeY = maxY - Math.random() * Math.min(margin, maxY - minY);
                    break;
                case 3: // Left edge
                default:
                    edgeX = minX + Math.random() * Math.min(margin, maxX - minX);
                    edgeY = minY + Math.random() * (maxY - minY);
                    break;
            }
            
            return { x: edgeX, y: edgeY };
        }
        
        // Second, check if we should cluster near another paragraph
        const shouldCluster = Math.random() < paragraphConfig.clusterStrength;
        
        if (shouldCluster && paragraphElements.length > 0) {
            // Pick a random other paragraph to cluster near
            const otherParagraphs = paragraphElements.filter(p => p !== paragraph && p.loaded && p.pixiWidth > 0);
            
            if (otherParagraphs.length > 0) {
                const targetParagraph = otherParagraphs[Math.floor(Math.random() * otherParagraphs.length)];
                
                // Generate random offset within cluster radius
                const angle = Math.random() * Math.PI * 2;
                const distance = Math.random() * paragraphConfig.clusterRadius;
                
                let clusterX = targetParagraph.pixiX + Math.cos(angle) * distance;
                let clusterY = targetParagraph.pixiY + Math.sin(angle) * distance;
                
                // Clamp to screen bounds
                clusterX = Math.max(minX, Math.min(maxX, clusterX));
                clusterY = Math.max(minY, Math.min(maxY, clusterY));
                
                // Return with cluster target so color can be inherited
                return { x: clusterX, y: clusterY, clusterTarget: targetParagraph };
            }
        }
        
        // Default: fully random position
        return {
            x: minX + Math.random() * (maxX - minX),
            y: minY + Math.random() * (maxY - minY)
        };
    };
    
    // Helper function to update paragraph HTML element position (queued for sync)
    const updateParagraphPosition = (paragraph: ParagraphData) => {
        queueOverlayUpdate(htmlOverlay, () => {
            // Convert Pixi space to viewport space
            const viewportX = (paragraph.pixiX / app.renderer.width) * window.innerWidth;
            const viewportY = (paragraph.pixiY / app.renderer.height) * window.innerHeight;
            
            // Apply scale to dimensions
            const viewportScale = (window.innerWidth / app.renderer.width);
            const scaledWidth = paragraph.pixiWidth * viewportScale;
            const scaledHeight = paragraph.pixiHeight * viewportScale;
            
            // Position is centered, so offset by half width/height
            paragraph.element.style.left = `${viewportX - scaledWidth / 2}px`;
            paragraph.element.style.top = `${viewportY - scaledHeight / 2}px`;
            paragraph.element.style.width = `${scaledWidth}px`;
            paragraph.element.style.height = `${scaledHeight}px`;
        });
    };
    
    // Load paragraph images as HTML elements
    paragraphImagePaths.forEach((path, index) => {
        // Create HTML img element
        const imgElement = document.createElement('img');
        imgElement.src = getAssetUrl(path);
        imgElement.style.position = 'absolute';
        imgElement.style.pointerEvents = 'none';
        imgElement.style.opacity = '0'; // Hidden initially - will be shown at animation stage 2
        imgElement.style.transition = 'opacity 0.3s';
        imgElement.style.objectFit = 'contain';
        
        // Create paragraph data object
        const paragraphData: ParagraphData = {
            element: imgElement,
            pixiX: 0,
            pixiY: 0,
            pixiWidth: 0,
            pixiHeight: 0,
            loaded: false
        };
        
        // Wait for image to load to get proper dimensions
        imgElement.onload = () => {
            // Calculate dimensions in Pixi space (natural size * scale)
            paragraphData.pixiWidth = imgElement.naturalWidth * paragraphConfig.scale;
            paragraphData.pixiHeight = imgElement.naturalHeight * paragraphConfig.scale;
            paragraphData.loaded = true;
            
            console.log(`📄 Paragraph ${index + 1} loaded:`, paragraphData.pixiWidth, 'x', paragraphData.pixiHeight);
            
            // Set initial random position (in Pixi space)
            const positionResult = getRandomPosition(paragraphData);
            paragraphData.pixiX = positionResult.x;
            paragraphData.pixiY = positionResult.y;
            
            // Update HTML element position
            updateParagraphPosition(paragraphData);
            
            // Update color based on background or cluster target (after position is set)
            updateParagraphColor(paragraphData, positionResult.clusterTarget);
        };
        
        // Add to HTML overlay
        htmlOverlay.overlayElement.appendChild(imgElement);
        
        // Store reference
        paragraphElements.push(paragraphData);
    });
    
    // Function to instantly move paragraph to new random position
    const jumpParagraphToNewPosition = (paragraph: ParagraphData) => {
        if (!paragraph.loaded) return; // Skip if not loaded yet
        
        const positionResult = getRandomPosition(paragraph);
        paragraph.pixiX = positionResult.x;
        paragraph.pixiY = positionResult.y;
        
        // Update HTML element position
        updateParagraphPosition(paragraph);
        
        // Update color based on new background position or cluster target
        updateParagraphColor(paragraph, positionResult.clusterTarget);
    };
    
    // Array to store all paragraph animation intervals for cleanup
    const paragraphAnimationIntervals: number[] = [];
    
    const startParagraphAnimation = () => {
        // Clear any existing intervals
        paragraphAnimationIntervals.forEach(intervalId => clearInterval(intervalId));
        paragraphAnimationIntervals.length = 0;
        
        // Set up individual interval for each paragraph with random timing
        paragraphElements.forEach((paragraph, index) => {
            // Calculate random interval for this paragraph
            // Base interval ± random variation
            const randomVariation = (Math.random() - 0.5) * 2 * paragraphConfig.randomTimingVariation;
            const intervalSeconds = paragraphConfig.changeIntervalSeconds + randomVariation;
            const intervalMs = Math.max(100, intervalSeconds * 1000); // Minimum 100ms to prevent issues
            
            console.log(`📄 Paragraph ${index + 1} interval: ${intervalSeconds.toFixed(3)}s`);
            
            // Create interval for this paragraph
            const intervalId = window.setInterval(() => {
                jumpParagraphToNewPosition(paragraph);
            }, intervalMs);
            
            paragraphAnimationIntervals.push(intervalId);
        });
    };
    
    // Note: Paragraph animation is now started in animation stage 2 handler
    // (previously auto-started after 2 seconds)
    
    // ===== CREATE CURSOR SYSTEM (from cursorScene) =====
    // Circle radius variables
    const cursorCircleRadius = 6; // 80% of original size (rounded from 5.6)
    const physicsCircleRadius = 12;
    
    // Line thickness variable
    const lineThickness = 5;
    
    // Shading circle variables
    const shadingCircleColor = 0x14171c;
    const shadingCircleSize = 1.5; // Size multiplier relative to cursor circle
    
    // Physics variables
    const springForce = 0.02; // How strong the pull towards cursor is
    const damping = 0.9; // Damping factor (0-1, closer to 1 = less damping)
    const maxVelocity = 100; // Maximum velocity to prevent extreme speeds
    
    // Create cursor-following circle (instant)
    const cursorCircle = createTaggedGraphics('main');
    cursorCircle.beginFill(0xffffff); // White color
    cursorCircle.drawCircle(0, 0, cursorCircleRadius);
    cursorCircle.endFill();
    cursorCircle.visible = false; // Hidden initially, shown at stage 2
    container.addChild(cursorCircle);
    
    // Create shading circle (must be at container level for proper layer rendering)
    const shadingCircle = createTaggedGraphics('shading');
    shadingCircle.beginFill(shadingCircleColor);
    shadingCircle.drawCircle(0, 0, cursorCircleRadius * shadingCircleSize);
    shadingCircle.endFill();
    shadingCircle.visible = false; // Hidden initially, shown at stage 2
    container.addChild(shadingCircle);
    
    // Create physics circle (with momentum/inertia)
    const physicsCircle = createTaggedGraphics('main');
    physicsCircle.beginFill(0xffffff); // White color
    physicsCircle.drawCircle(0, 0, physicsCircleRadius);
    physicsCircle.endFill();
    physicsCircle.visible = false; // Hidden initially, shown at stage 2
    container.addChild(physicsCircle);
    
    // Create line graphics to connect the circles
    const connectionLine = createTaggedGraphics('main');
    connectionLine.lineStyle(lineThickness, 0xffffff, 1); // White line
    connectionLine.visible = false; // Hidden initially, shown at stage 2
    container.addChild(connectionLine);
    
    // Physics state
    let physicsVelocity = { x: 0, y: 0 };
    const initialMouse = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
    let physicsPosition = { x: initialMouse.x, y: initialMouse.y };
    
    // Set initial position of physics circle
    physicsCircle.x = physicsPosition.x;
    physicsCircle.y = physicsPosition.y;
    
    // Cursor active flag
    let cursorSystemActive = false;
    // Track last mouse position to detect real movement before animating cursor circle
    let lastMouseX: number | undefined = undefined;
    let lastMouseY: number | undefined = undefined;
    
    // Update function for cursor circle (instant following)
    const updateCursorPosition = () => {
        if (!cursorSystemActive) return;
        
        const mousePos = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
        cursorCircle.x = mousePos.x;
        cursorCircle.y = mousePos.y;
        // Also update shading circle position
        shadingCircle.x = mousePos.x;
        shadingCircle.y = mousePos.y;
    };
    
    // Update function for physics circle and connection line
    const updateCursorPhysics = () => {
        if (!cursorSystemActive) return;
        
        const mousePos = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
        
        // Calculate distance and direction to cursor
        const dx = mousePos.x - physicsPosition.x;
        const dy = mousePos.y - physicsPosition.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        // Avoid division by zero (and NaN) when distance is zero
        if (distance < 1e-6) {
            // Still update the connection line for first frame correctness
            connectionLine.clear();
            connectionLine.lineStyle(lineThickness, 0xffffff, 1);
            connectionLine.moveTo(cursorCircle.x, cursorCircle.y);
            connectionLine.lineTo(physicsPosition.x, physicsPosition.y);
            // Maintain current physics position/velocity
            physicsCircle.x = physicsPosition.x;
            physicsCircle.y = physicsPosition.y;
            return;
        }
        
        // Calculate spring force (stronger when further away)
        const forceMultiplier = Math.min(distance * springForce, maxVelocity);
        const invDist = 1 / distance;
        const forceX = dx * invDist * forceMultiplier;
        const forceY = dy * invDist * forceMultiplier;
        
        // Apply force to velocity
        physicsVelocity.x += forceX;
        physicsVelocity.y += forceY;
        
        // Apply damping
        physicsVelocity.x *= damping;
        physicsVelocity.y *= damping;
        
        // Update position
        physicsPosition.x += physicsVelocity.x;
        physicsPosition.y += physicsVelocity.y;
        
        // Update physics circle position
        physicsCircle.x = physicsPosition.x;
        physicsCircle.y = physicsPosition.y;
        
        // Update connection line
        connectionLine.clear();
        connectionLine.lineStyle(lineThickness, 0xffffff, 1);
        connectionLine.moveTo(cursorCircle.x, cursorCircle.y);
        connectionLine.lineTo(physicsCircle.x, physicsCircle.y);
    };
    
    // ===== ANIMATION AND INTERACTION =====
    
    // Track previous animation stage to detect changes
    let prevAnimationStage = engine.getAnimationStage();
    
    // ===== MAIN UPDATE LOOP =====
    const updateFrame = () => {
        // ===================================================================
        // ANIMATION STAGE TRACKING & TRANSITIONS
        // ===================================================================
        const currentAnimationStage = engine.getAnimationStage();
        const animationStageChanged = currentAnimationStage !== prevAnimationStage;
        
        // Handle stage transitions (cleanup when leaving stage 1)
        if (animationStageChanged && currentAnimationStage !== 1) {
            // Disable overlays when leaving stage 1
            disableOverlays();
        }
        
        prevAnimationStage = currentAnimationStage;
        const mouse = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
        
        
        // ===================================================================
        // STAGE 0: INITIAL STATE - Circle Entrance Animation
        // ===================================================================
        // All circles grow from center with stagger
        
        if (!circleManifestoActivated && mouse.x !== undefined && mouse.y !== undefined) {
            // Trigger all circle entrance animations
            circleManifestoActivated = true;
            startCirclesAnimation();
        }
        
        
        // ===================================================================
        // STAGE 1: CIRCLE INTERACTION PHASE
        // ===================================================================
        // CircleManifesto and CircleCursor interact, with linking, dashed circle overlay, and corner text
        // ACTIVE: After initial entrance animation completes AND before manifesto click
        // SYSTEMS: Physics, floating, hover growth, link detection, dashed circles, corner text
        
        // --- Always Update: Core Systems ---
        // These run regardless of stage (but may be stage-aware internally)
        
        // Update dynamic blur map with mouse position
        dynamicBlurMap.updateDynamicBlurMap(mouse.x, mouse.y);
        
        // Make circleCursor follow mouse cursor, but only animate in after delay AND actual movement
        if (mouse.x !== undefined && mouse.y !== undefined) {
            // Detect movement only after we have a previous sample
            const hasPrev = lastMouseX !== undefined && lastMouseY !== undefined;
            const moved = hasPrev && (Math.abs(mouse.x - (lastMouseX as number)) > 0.5 || Math.abs(mouse.y - (lastMouseY as number)) > 0.5);

            if (!cursorCircleAnimated) {
                // Require BOTH conditions: delay passed AND mouse moved
                if (cursorCircleDelayPassed && moved) {
                    // Position at current mouse, then animate in
            circleCursor.x = mouse.x;
            circleCursor.y = mouse.y;
                    cursorCircleAnimated = true;
                    console.log('🎬 Delay passed + mouse movement detected - animating cursor circle and shading in');
                    gsap.to(circleCursor.scale, {
                        x: 1,
                        y: 1,
                        duration: 0.6,
                        ease: "power2.out"
                    });
                    
                    // Animate shading circles in with the cursor
                    gsap.to(instantCursorShading, {
                        alpha: 1.0,
                        duration: 0.6,
                        ease: "power2.out"
                    });
                    gsap.to(customShadingCircle, {
                        alpha: 0.6,
                        duration: 0.6,
                        ease: "power2.out"
                    });
                }
            } else {
                // Already visible: follow mouse normally
                circleCursor.x = mouse.x;
                circleCursor.y = mouse.y;
            }

            // Update instant cursor shading (always follows cursor with no delay)
            instantCursorShading.x = circleCursor.x + circleCursor.body.x;
            instantCursorShading.y = circleCursor.y + circleCursor.body.y;
            
            // Smoothly move custom shading circle toward target (hovered circle or cursor) with per-frame lerp
            const targetX = (shadingTarget ? shadingTarget.x + shadingTarget.body.x : circleCursor.x + circleCursor.body.x);
            const targetY = (shadingTarget ? shadingTarget.y + shadingTarget.body.y : circleCursor.y + circleCursor.body.y);
            const targetRadius = shadingTarget ? shadingTarget.radius * 1.5 : circleCursorRadius * 2.0;

            // Position smoothing - use hover lerp when targeting a circle, otherwise use animated lerp value
            const positionLerp = shadingTarget ? shadingHoverLerpSpeed : shadingLerpValue.value;
            customShadingCircle.x += (targetX - customShadingCircle.x) * positionLerp;
            customShadingCircle.y += (targetY - customShadingCircle.y) * positionLerp;

            // Radius smoothing - use hover lerp when targeting a circle, otherwise use animated lerp value
            const radiusLerp = shadingTarget ? shadingHoverLerpSpeed : shadingLerpValue.value;
            shadingCurrentRadius += (targetRadius - shadingCurrentRadius) * radiusLerp;
            
            // Redraw only if radius changed meaningfully
            customShadingCircle.clear();
            customShadingCircle.beginFill(0x1e2321);
            customShadingCircle.drawCircle(0, 0, shadingCurrentRadius);
            customShadingCircle.endFill();
            

            // Update last sample
            lastMouseX = mouse.x;
            lastMouseY = mouse.y;
        }
        
        // Update link circles to detect links/unlinks (only after animation is complete)
        // Use stage1Container to isolate Stage 1 circle linking
        if (initialAnimationComplete) {
            lineLinkCircles(stage1Container, {
                waistWidth: width,
                fillColor: 0xffffff,
                pulledIntensity: 40,
            });
        }
        
        // --- Physics Update for All Circles with Physics Enabled ---
        // Update physics for all circles with physics config
        // When hovered, skip return-to-anchor but keep pulling physics active
        if (mouse.x !== undefined && mouse.y !== undefined) {
            // CircleManifesto (only after spawned, and not animating to center)
            if (circleManifestoSpawned && !manifestoAnimatingToCenter) {
                const isHovered = circleHoverStates.get(circleManifesto) || false;
                circleManifesto.updatePhysics(mouse.x, mouse.y, { skipReturnToAnchor: isHovered });
            }
            
            // Other circles with physics
            circleProjects.updatePhysics(mouse.x, mouse.y, { skipReturnToAnchor: circleHoverStates.get(circleProjects) || false });
            circleExperiment.updatePhysics(mouse.x, mouse.y, { skipReturnToAnchor: circleHoverStates.get(circleExperiment) || false });
            circleJournal.updatePhysics(mouse.x, mouse.y, { skipReturnToAnchor: circleHoverStates.get(circleJournal) || false });
            circleCollaborate.updatePhysics(mouse.x, mouse.y, { skipReturnToAnchor: circleHoverStates.get(circleCollaborate) || false });
        }
        
        // --- Floating Animation for All Circles (Except CircleCursor) ---
        // Apply gentle floating motion to circles with floating states (organic random-walk)
        floatingStates.forEach((state, circle) => {
            // Skip if circle not in scene yet
            if (circle === circleManifesto && !circleManifestoSpawned) {
                return;
            }
            
            // Skip if manifesto is animating to center
            if (circle === circleManifesto && manifestoAnimatingToCenter) {
                return; // No floating during transition to center
            }
            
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
        
        // --- Stage 1 Only: Dashed Circle & Corner Text Animation ---
        // Update overlays for all circles and check cursor proximity
        
        circleOverlays.forEach((overlay, circle) => {
            // Skip circleManifesto if not spawned yet
            if (circle === circleManifesto && !circleManifestoSpawned) {
                return;
            }
            
            // Get circle's current radius (accounts for hover growth)
            const circleRadius = circle.radius;
            
            // Always sync dashed circle radius to current circle radius + constant offset
            overlay.dashState.radius = circleRadius + dashedCircleConfig.radiusInOffset;
            
            // Calculate distance between circle and circleCursor
            const dx = circleCursor.x - circle.x;
            const dy = circleCursor.y - circle.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
            const isWithinRadius = distance < circle.radius;
            
            // Always update HTML overlay positions every frame (for text tracking)
            requestAnimationFrame(overlay.updateFn);
            
            // Animate dash pattern when entering/exiting the radius (only after animation complete)
            if (overlaysActive && circle.parent !== null && initialAnimationComplete) {
                if (isWithinRadius && !overlay.wasInsideRadius) {
                // Just entered the radius - animate to "in" state
                    // Kill any in-progress tweens to prevent conflicts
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
                    // Kill any in-progress tweens to prevent conflicts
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
        
        
        // ===================================================================
        // STAGE 3: GRID SYSTEM PHASE
        // ===================================================================
        // Grid of circles with proximity hover effects and movable cursor circle
        // ACTIVE: After stage 2 elements fade out and grid animates in
        // SYSTEMS: Grid circles with proximity scaling, movable circle follows cursor, linking
        
        // --- Grid Circle Updates (if active) ---
        if (gridActive && mouse.x !== undefined && mouse.y !== undefined) {
            // Update movable circle position to follow mouse
            gridMovableCircle.x = mouse.x;
            gridMovableCircle.y = mouse.y;
            
            // Update grid circle sizes based on mouse proximity
            gridCircles.forEach(circle => {
                const newRadius = calculateGridProximityRadius(circle, mouse.x, mouse.y);
                circle.setRadius(newRadius);
            });

            // Update linking between grid circles (movable circle only links to grid)
            // Use stage3GridContainer to isolate Stage 3 circle linking
            lineLinkCircles(stage3GridContainer, {
                waistWidth: 8,
                fillColor: 0xffffff,
                straightLinePercentage: 0.2,
                unlinkAnimateSeconds: 0.3,
                pulledIntensity: 35,
                pullDamping: 0.8,
                onlyLinkCircles: [gridMovableCircle]
            });
        }
        
        
        // ===================================================================
        // STAGE 4: RING SCENE PHASE
        // ===================================================================
        // Procedural circles in ring pattern with center circle
        // ACTIVE: When animation stage === 4
        // SYSTEMS: Entrance/exit timeline, floating, hover growth, shading pulses, linking
        
        // Monitor animation stage changes for stage 4 and trigger entrance/exit animations
        if (currentAnimationStage !== stage4PreviousAnimationStage) {
            stage4PreviousAnimationStage = currentAnimationStage;
            const shouldBeVisible = currentAnimationStage === 4;
            
            console.log(`🟣 Stage 4: Animation stage changed to ${currentAnimationStage}, ${shouldBeVisible ? 'showing' : 'hiding'} scene`);
            
            if (shouldBeVisible) {
                // Animate all dynamic params to Stage 4 targets
                animateParamsToStage(4);
                console.log('🎬 Animating dynamic params to Stage 4');
                
                // Show immediately before playing entrance animation
                stage4VisibilityWrapper.alpha = 1;
                // Note: Text overlays will fade in via timeline as circles move to positions
                
                console.log('🟣 Playing stage 4 entrance animation');
                stage4EntranceTimeline.play();
            } else {
                // Animate dynamic params to new stage when leaving Stage 4
                animateParamsToStage(currentAnimationStage);
                console.log(`🎬 Animating dynamic params to Stage ${currentAnimationStage}`);
                
                // Reverse the timeline when leaving stage 4
                if (stage4EntranceTimeline.progress() > 0) {
                    // Before reversing: sync GSAP proxies to real anchors and resync floating
                    stage4ProceduralCircles.forEach(({ circle }, index) => {
                        const anchor = circle.getAnchor();
                        
                        const gsapAnchor = stage4CircleAnchors[index];
                        if (gsapAnchor) {
                            gsapAnchor.x = anchor.x;
                            gsapAnchor.y = anchor.y;
                        }
                        
                        const currentWorldX = circle.x;
                        const currentWorldY = circle.y;
                        const state = stage4FloatingStates.get(circle);
                        if (state) {
                            state.currentX = currentWorldX - anchor.x;
                            state.currentY = currentWorldY - anchor.y;
                            state.velocityX = 0;
                            state.velocityY = 0;
                        }
                    });
                    
                    console.log('🟣 Reversing stage 4 entrance animation');
                    stage4EntranceTimeline.reverse();
                }
            }
        }
        
        // Stage 4 update logic (runs when timeline is animating OR stage is active)
        // Optimized: Only runs when needed (during animations or when visible)
        if ((stage4EntranceTimeline.isActive() || currentAnimationStage === 4) && mouse.x !== undefined && mouse.y !== undefined) {
            // Keep links established between all circles and center
            stage4ProceduralCircles.forEach(({ circle }) => {
                if (!circle.linked.has(stage4CenterCircle)) {
                    circle.linked.add(stage4CenterCircle);
                    stage4CenterCircle.linked.add(circle);
                }
            });
            
            // Draw link connections
            lineLinkCircles(stage4VisibilityWrapper, {
                waistWidth: stage4WaistWidth,
                fillColor: 0xffffff,
                pulledIntensity: 40,
                minWidthReachThreshold: stage4MinWidthReachThreshold,
                onlyLinkCircles: [stage4CenterCircle]
            });
            
            // Update physics for procedural circles (only when hovered)
            stage4ProceduralCircles.forEach(({ circle }) => {
                const isHovered = stage4CircleHoverStates.get(circle) || false;
                if (isHovered) {
                    circle.updatePhysics(mouse.x, mouse.y, { skipReturnToAnchor: true });
                }
            });
            
            // Update physics for center circle (only when hovered)
            const centerCircleHovered = stage4CircleHoverStates.get(stage4CenterCircle) || false;
            if (centerCircleHovered) {
                stage4CenterCircle.updatePhysics(mouse.x, mouse.y, { skipReturnToAnchor: true });
            }
            
            // Apply floating animation to all procedural circles
            stage4FloatingStates.forEach((state, circle) => {
                const isHovered = stage4CircleHoverStates.get(circle) || false;
                if (isHovered) {
                    return; // Floating paused
                }
                
                const deltaTime = 0.016;
                
                state.changeTimer -= deltaTime;
                if (state.changeTimer <= 0) {
                    const angle = Math.random() * Math.PI * 2;
                    const distance = Math.random() * stage4FloatingConfig.radius;
                    
                    state.targetX = Math.cos(angle) * distance;
                    state.targetY = Math.sin(angle) * distance;
                    
                    state.changeTimer = state.changeInterval + (Math.random() - 0.5);
                }
                
                const dx = state.targetX - state.currentX;
                const dy = state.targetY - state.currentY;
                
                const springForce = stage4FloatingConfig.speed / stage4FloatingConfig.smoothness;
                state.velocityX += dx * springForce;
                state.velocityY += dy * springForce;
                
                const damping = 1.0 - (0.1 / stage4FloatingConfig.smoothness);
                state.velocityX *= damping;
                state.velocityY *= damping;
                
                state.currentX += state.velocityX;
                state.currentY += state.velocityY;
                
                const anchor = circle.getAnchor();
                
                const modulatedOffsetX = state.currentX * state.interpolation;
                const modulatedOffsetY = state.currentY * state.interpolation;
                
                circle.x = anchor.x + modulatedOffsetX;
                circle.y = anchor.y + modulatedOffsetY;
            });
            
            // Update overlays for all stage 4 circles
            stage4CircleOverlays.forEach((overlay, circle) => {
                requestAnimationFrame(overlay.updateFn);
            });
            
            // Update text block position (on window resize)
            requestAnimationFrame(updateStage4TextBlock);
        }
        
        
        // ===================================================================
        // STAGE 2: CURSOR SYSTEM PHASE
        // ===================================================================
        // Custom cursor with physics follows the mouse
        // ACTIVE: After manifesto animation completes and stage advances
        // SYSTEMS: Instant cursor circle, physics circle, connection line, shading
        
        updateCursorPosition();
        updateCursorPhysics();
    };
    
    // Store update functions on container for external access
    container.updateBlurMapPosition = updateFrame;
    
    // ===== CLEANUP FUNCTION =====
    // Clean up intervals and resources
    const cleanup = () => {
        paragraphAnimationIntervals.forEach(intervalId => clearInterval(intervalId));
        paragraphAnimationIntervals.length = 0;
        console.log('📄 Cleaned up all paragraph animation intervals');
        
        // Clean up scroll listener if it exists
        if (scrollListenerCleanup) {
            scrollListenerCleanup();
            console.log('📜 Removed scroll listener');
        }
        
        // Remove scroll sections from DOM
        scrollSections.forEach(section => {
            if (section.parentElement) {
                section.parentElement.removeChild(section);
            }
        });
        console.log('📜 Removed scroll sections from DOM');
        
        // Stop and clean up audio
        try {
            audioIntro.pause();
            if (loopSource) {
                loopSource.stop();
                loopSource.disconnect();
            }
            if (loopGainNode) {
                loopGainNode.disconnect();
            }
            console.log('🎵 Stopped all audio');
        } catch (err) {
            console.warn('🎵 Error stopping audio:', err);
        }
    };
    
    // Store cleanup function on container for external access
    container.cleanup = cleanup;
    
    // ===== INDEPENDENT STAGE TOGGLERS (2/3) =====
    let stage2Active = false;
    const ensureStage2Active = () => {
        if (stage2Active) return;
        stage2Active = true;
        console.log('🎬 ensureStage2Active');
        // Show and play video (idempotent)
        try { video.show(); } catch {}
        try { video.play(); } catch {}
        // Play intro audio (only once)
        if (!audioIntroPlayed) {
            audioIntroPlayed = true;
            console.log('🎵 Playing intro audio');
            audioIntro.currentTime = 0;
            audioIntro.play().catch(err => console.warn('🎵 Intro play failed:', err));
        }
        // Make cursor system active and visible
        cursorSystemActive = true;
        cursorCircle.visible = true; shadingCircle.visible = true; physicsCircle.visible = true; connectionLine.visible = true;
        gsap.to([cursorCircle, shadingCircle, physicsCircle, connectionLine], { alpha: 1, duration: 0.4, ease: 'power2.out' });
        // Show stage 2 text (animation triggered by scroll observer)
        // Note: opacity handled by animateTextIn to prevent flash
        // Optionally reveal paragraphs if they were hidden (and not removed)
        if (!paragraphsRemoved) {
            paragraphElements.forEach((paragraph) => { paragraph.element.style.display = 'block'; });
        }
    };
    const ensureStage2Inactive = () => {
        if (!stage2Active && !cursorSystemActive) return;
        stage2Active = false;
        console.log('🎬 ensureStage2Inactive');
        // Stop cursor system updates (prevents physics calculations)
        cursorSystemActive = false;
        // Stop paragraph animations (prevent interval overhead)
        paragraphAnimationIntervals.forEach(intervalId => clearInterval(intervalId));
        paragraphAnimationIntervals.length = 0;
        // Keep stage 2 text visible (don't fade out)
        // Fade out and hide video (stops rendering cost)
        gsap.to(video.sprite, {
            alpha: 0,
            duration: 0.6,
            ease: 'power2.inOut',
            onComplete: () => { try { video.pause(); video.hide(); } catch {} }
        });
        // Fade out and hide paragraphs (only if not already removed)
        if (!paragraphsRemoved) {
            paragraphElements.forEach((paragraph) => {
                gsap.to(paragraph.element, {
                    opacity: 0,
                    duration: 0.6,
                    ease: 'power2.inOut',
                    onComplete: () => { paragraph.element.style.display = 'none'; }
                });
            });
        }
        // Fade out and hide cursor system elements
        gsap.to(cursorCircle, { alpha: 0, duration: 0.6, ease: 'power2.inOut', onComplete: () => { cursorCircle.visible = false; } });
        gsap.to(shadingCircle, { alpha: 0, duration: 0.6, ease: 'power2.inOut', onComplete: () => { shadingCircle.visible = false; } });
        gsap.to(physicsCircle, { alpha: 0, duration: 0.6, ease: 'power2.inOut', onComplete: () => { physicsCircle.visible = false; } });
        gsap.to(connectionLine, { alpha: 0, duration: 0.6, ease: 'power2.inOut', onComplete: () => { connectionLine.visible = false; } });
    };

    let gridExitInProgress = false;
    const ensureStage3Active = () => {
        if (gridActive) return;
        console.log('🔵 ensureStage3Active');
        gridActive = true;
        gridCirclesAnimated = false; // allow re-entrance animation
        animateParamsToStage(3);
        // Show grid overlays
        // Text opacity is handled by scroll observer animation
        // If already animated, make sure it's visible
        if (gridGapTextElement.dataset.textAnimated === 'true') {
            gridGapTextElement.style.opacity = '1';
            console.log('🔵 Grid text already animated, showing immediately');
        } else {
            console.log('🔵 Grid text not yet animated, waiting for scroll observer');
        }
        rectangleElements.forEach((rectElement) => { gsap.to(rectElement, { opacity: 1, duration: 0.6, ease: 'power2.inOut' }); });
        // Animate movable circle in
        gsap.to(gridMovableCircle.scale, { x: 1, y: 1, duration: 0.6, ease: 'power2.out' });
        // Animate circles in
        if (!gridCirclesAnimated) {
            gridCirclesAnimated = true;
            gridCircles.forEach((circle) => {
                gsap.to(circle.scale, { x: 1, y: 1, duration: 1.0, delay: 0.2 + Math.random() * 0.5, ease: 'power2.out' });
            });
        }
    };
    const ensureStage3Inactive = () => {
        if (!gridActive && !gridCirclesAnimated && gridExitInProgress === false) return;
        if (gridExitInProgress) return;
        gridExitInProgress = true;
        console.log('🔵 ensureStage3Inactive');
        // Deactivate grid system and animate out regardless of target stage
        gridActive = false;
        // Keep grid text visible, only hide rectangles
        rectangleElements.forEach((rectElement) => { gsap.to(rectElement, { opacity: 0, duration: 0.6, ease: 'power2.inOut' }); });
        // Clear all links and remove link graphics
        gridCircles.forEach(circle => { circle.linked.clear(); });
        gridMovableCircle.linked.clear();
        const graphicsToRemove = stage3GridContainer.children.filter(child => !gridCircles.includes(child as any) && child !== gridMovableCircle);
        graphicsToRemove.forEach(graphic => { stage3GridContainer.removeChild(graphic); (graphic as any).destroy?.(); });
        // Animate movable and grid circles out
        gsap.to(gridMovableCircle.scale, { x: 0, y: 0, duration: 0.6, ease: 'power2.inOut' });
        gridCircles.forEach((circle) => {
            gsap.killTweensOf(circle.scale);
            gsap.to(circle.scale, { x: 0, y: 0, duration: 0.6, delay: Math.random() * 0.3, ease: 'power2.inOut' });
        });
        // After exit finishes, reset flags to stop updates
        gsap.delayedCall(0.7, () => { gridCirclesAnimated = false; gridExitInProgress = false; });
    };

    // ===== STAGE 5: MORPH SCENE (ported, without dynamic blur map) =====
    let stage5Active = false;
    let stage5Container: PIXI.Container | null = null;
    let stage5Shape: PIXI.Graphics | null = null;
    let stage5ZoneDivs: Map<string, HTMLDivElement> = new Map();
    let stage5ZonePaths: Map<string, SVGPathElement> = new Map();
    let stage5ZoneHoverStates: Map<string, boolean> = new Map();
    let stage5ZoneDashStates: Map<string, { dash: number; gap: number }> = new Map();
    let stage5ZoneOpacities: Map<string, number> = new Map();
    let stage5ZoneTargetOpacities: Map<string, number> = new Map();
    let stage5ZoneDesiredOpacities: Map<string, number> = new Map();
    let stage5ZoneOpacityTimers: Map<string, number> = new Map();
    let stage5LastTime = 0;
    let stage5RAF: number | null = null;
    let stage5EntranceTimeline: gsap.core.Timeline | null = null;
    let stage5AnimatingIn = false;
    let stage5AnimatingOut = false;
    const STAGE5_ZONE_SIZE = 300;
    const STAGE5_FIGMA_EXPORT_SIZE = 200;
    const STAGE5_DASH_TARGET = 4; // Target dash length
    const STAGE5_GAP_TARGET = 10; // Target gap length
    const STAGE5_DASH_TOTAL = STAGE5_DASH_TARGET + STAGE5_GAP_TARGET; // Keep constant
    const STAGE5_SVG_SHAPES: string[] = [
        'M 150,100 C 150,127.614 127.614,150 100,150 C 72.386,150 50,127.614 50,100 C 50,72.386 72.386,50 100,50 C 127.614,50 150,72.386 150,100 Z',
        'M88.6712 1.57422L117.244 68.1122L194.144 34.9946L126.786 101.23L186.454 145.697L104.107 128.085L55.5555 206.624L78.7201 104.6L3.50391 87.1991L83.5649 64.183L88.6712 1.57422Z',
        'M156.784 62.7368C156.784 81.9484 142.5 92.5588 126.979 99.6533C117.395 104.017 100.142 108.977 100.142 121.659C100.142 134.341 111.613 135.848 117.611 141.467C124.537 147.18 128.989 155.907 128.989 165.67C128.989 182.872 115.23 196.842 98.2874 196.842C81.3444 196.842 67.586 182.872 67.586 165.67C67.586 154.106 74.1096 144.889 82.7666 138.767C90.2178 133.525 94.6082 126.148 94.8864 121.627C95.443 113.34 94.6082 108.349 90.8671 100.689C82.3029 83.2355 59.7637 92.339 45.4178 86.9397C33.2671 82.3879 27.671 69.1407 29.3096 54.3552C32.3705 26.5109 65.8236 3.3125 98.1947 3.3125C130.566 3.3125 156.784 29.9326 156.784 62.7682V62.7368Z',
        'M185.369 39.2832C163.752 39.2832 126.714 36.7653 123.496 97.5875C120.278 158.41 100.809 198.005 68.7882 197.993C36.7672 197.98 16.0117 170.96 16.0117 122.045C29.2055 122.045 118.232 138.134 117.703 81.1752C117.175 24.216 136.369 6.99609 155.967 6.99609C168.074 6.99609 185.369 14.2622 185.369 39.2832Z',
        'M25.7088 57.0307C54.6441 24.048 103.372 45.5301 113.697 62.1539C116.56 47.0069 123.631 32.1397 146.471 30.1004C169.311 28.0612 188.969 38.0239 193.651 68.637C198.333 99.2502 177.271 114.761 150.793 116.9C166.108 119.237 177.585 137.015 174.974 154.436C172.363 171.857 148.663 185.351 132.383 185.351C116.103 185.351 97.4788 174.324 101.404 152.239C82.0325 171.39 39.5025 170.172 21.3528 152.239C3.20317 134.305 -3.22657 90.0134 25.7088 57.0307Z',
        'M69.9352 15.0234H141.553L150.43 49.4223L182.246 56.6533L187.831 142.603L137.693 152.481L126.609 181.442L54.2987 185.298L48.7881 165.888H9.27539L11.8768 142.603L54.2987 115.236L69.9352 15.0234Z'
    ];
    const STAGE5_TRIGGERS = [
        { id: 's5-star', shapeIndex: 1, x: 25, y: 25 },
        { id: 's5-confusion', shapeIndex: 2, x: 70, y: 20 },
        { id: 's5-duck', shapeIndex: 3, x: 15, y: 65 },
        { id: 's5-cloud', shapeIndex: 4, x: 45, y: 80 },
        { id: 's5-rock', shapeIndex: 5, x: 85, y: 65 }
    ];
    let stage5CurrentPath: string = STAGE5_SVG_SHAPES[0];
    let stage5CurrentIndex = 0;
    let stage5TargetIndex = 0;
    let stage5Interpolator: ((t: number) => string) | null = null;
    let stage5MorphProgress = 1;
    let stage5PhysicsPos = { x: app.renderer.width / 2, y: app.renderer.height / 2 };
    let stage5PhysicsVel = { x: 0, y: 0 };
    const S5_SPRING = 0.04;
    const S5_DAMP = 0.8;
    const S5_MAX_VEL = 150;
    function s5DrawPath(g: PIXI.Graphics, d: string) {
        try {
            const commands = makeAbsolute(parseSVG(d));
            g.clear();
            g.beginFill(0xffffff);
            let lx = 0, ly = 0;
            for (const cmd of commands as any[]) {
                switch (cmd.code) {
                    case 'M': g.moveTo(cmd.x, cmd.y); lx = cmd.x; ly = cmd.y; break;
                    case 'L': g.lineTo(cmd.x, cmd.y); lx = cmd.x; ly = cmd.y; break;
                    case 'H': g.lineTo(cmd.x, ly); lx = cmd.x; break;
                    case 'V': g.lineTo(lx, cmd.y); ly = cmd.y; break;
                    case 'C': g.bezierCurveTo(cmd.x1, cmd.y1, cmd.x2, cmd.y2, cmd.x, cmd.y); lx = cmd.x; ly = cmd.y; break;
                    case 'Q': g.quadraticCurveTo(cmd.x1, cmd.y1, cmd.x, cmd.y); lx = cmd.x; ly = cmd.y; break;
                    case 'A': g.lineTo(cmd.x, cmd.y); lx = cmd.x; ly = cmd.y; break;
                    case 'Z': case 'z': g.closePath(); break;
                }
            }
            g.endFill();
        } catch { g.clear(); g.beginFill(0xffffff); g.drawCircle(0,0,100); g.endFill(); }
    }
    function s5StartMorph(toIndex: number) {
        if (toIndex === stage5CurrentIndex) return;
        try {
            stage5Interpolator = interpolate([stage5CurrentPath, STAGE5_SVG_SHAPES[toIndex]], { addPoints: 50, origin: { x: 0, y: 0 }, optimize: 'fill', precision: 2 });
            stage5MorphProgress = 0;
            stage5TargetIndex = toIndex;
        } catch {}
    }
    function s5ZoneCenter(px: number, py: number) {
        return { x: (px / 100) * app.renderer.width, y: (py / 100) * app.renderer.height };
    }
    function ensureStage5Active() {
        if (stage5Active) return;
        stage5Active = true;
        stage5AnimatingIn = true;
        console.log('🟢 ensureStage5Active');
        stage5BlobOverride = true; // prevent dynamic params from overriding blob during Stage 5
        // Create container and graphics
        stage5Container = createTaggedContainer('stage5');
        stage5Container.zIndex = 5000;
        container.addChild(stage5Container);
        stage5Shape = createTaggedGraphics('main');
        stage5Container.addChild(stage5Shape);
        // Match morph scaling/pivot
        const viewportToRendererScale = app.renderer.width / window.innerWidth;
        const cssToSvgScale = STAGE5_ZONE_SIZE / STAGE5_FIGMA_EXPORT_SIZE;
        const finalScale = cssToSvgScale * viewportToRendererScale;
        // Start with scale 0 for entrance animation
        stage5Shape.scale.set(0);
        stage5Shape.pivot.set(STAGE5_FIGMA_EXPORT_SIZE / 2, STAGE5_FIGMA_EXPORT_SIZE / 2);
        s5DrawPath(stage5Shape, stage5CurrentPath);
        
        // Create dashed SVG overlays with initial dash state (0)
        // Clear any existing dash states and opacity states
        stage5ZoneDashStates.clear();
        stage5ZoneOpacities.clear();
        stage5ZoneTargetOpacities.clear();
        stage5ZoneDesiredOpacities.clear();
        stage5ZoneOpacityTimers.clear();
        STAGE5_TRIGGERS.forEach(t => {
            const div = document.createElement('div');
            div.id = t.id;
            div.style.position = 'fixed';
            div.style.left = `${t.x}%`;
            div.style.top = `${t.y}%`;
            div.style.width = `${STAGE5_ZONE_SIZE}px`;
            div.style.height = `${STAGE5_ZONE_SIZE}px`;
            div.style.transform = 'translate(-50%, -50%)';
            div.style.pointerEvents = 'auto';
            div.style.zIndex = '10002';
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%');
            svg.setAttribute('viewBox', `0 0 ${STAGE5_FIGMA_EXPORT_SIZE} ${STAGE5_FIGMA_EXPORT_SIZE}`);
            svg.style.position = 'absolute'; svg.style.top = '0'; svg.style.left = '0';
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', STAGE5_SVG_SHAPES[t.shapeIndex]);
            path.setAttribute('fill', 'rgba(0,0,0,0.01)');
            path.setAttribute('stroke', '#000000');
            path.setAttribute('stroke-width', '0.7');
            // Start with dash=0, gap compensated to keep total constant
            path.setAttribute('stroke-dasharray', `0 ${STAGE5_DASH_TOTAL}`);
            path.setAttribute('opacity', '1');
            path.style.pointerEvents = 'auto';
            path.addEventListener('mouseenter', () => stage5ZoneHoverStates.set(t.id, true));
            path.addEventListener('mouseleave', () => stage5ZoneHoverStates.set(t.id, false));
            svg.appendChild(path);
            document.body.appendChild(div);
            div.appendChild(svg);
            stage5ZoneDivs.set(t.id, div);
            stage5ZonePaths.set(t.id, path);
            stage5ZoneHoverStates.set(t.id, false);
            // Store dash state for animation
            stage5ZoneDashStates.set(t.id, { dash: 0, gap: STAGE5_DASH_TOTAL });
            // Initialize opacity states (start at full opacity)
            stage5ZoneOpacities.set(t.id, 1);
            stage5ZoneTargetOpacities.set(t.id, 1);
            stage5ZoneDesiredOpacities.set(t.id, 1);
            stage5ZoneOpacityTimers.set(t.id, 0);
        });
        
        // ===== CREATE ENTRANCE ANIMATION TIMELINE =====
        const entranceTimeline = gsap.timeline({
            onComplete: () => {
                stage5AnimatingIn = false;
                console.log('🟢 Stage 5 entrance animation complete');
            }
        });
        stage5EntranceTimeline = entranceTimeline;
        
        // Step 1: Animate dashes from 0 to target (0.8s duration)
        // Animate all zones in parallel
        STAGE5_TRIGGERS.forEach(t => {
            const dashState = stage5ZoneDashStates.get(t.id);
            const path = stage5ZonePaths.get(t.id);
            if (!dashState || !path) return;
            
            entranceTimeline.to(dashState, {
                dash: STAGE5_DASH_TARGET,
                gap: STAGE5_GAP_TARGET,
                duration: 0.8,
                ease: 'power2.inOut',
                onUpdate: () => {
                    // Update SVG stroke-dasharray to keep total constant
                    path.setAttribute('stroke-dasharray', `${dashState.dash} ${dashState.gap}`);
                }
            }, 0); // Start at time 0 (all zones animate together)
        });
        
        // Step 2: Animate shape scale from 0 to target (0.6s duration, starts after dash animation)
        entranceTimeline.to(stage5Shape.scale, {
            x: finalScale,
            y: finalScale,
            duration: 0.6,
            ease: 'power2.out'
        }, 0.8); // Start at 0.8s (after dash animation)
        
        console.log('🟢 Stage 5 entrance timeline created (dash: 0.8s → shape: 0.6s)');
        
        // Stage 5 blur transition state (match morphShapeScene behavior)
        const S5_BLUR_WANDER = 75;
        const S5_BLUR_HOVER = 0;
        const S5_BLUR_IN_DELAY = 0.25; // seconds
        const S5_BLUR_OUT_DELAY = 0.0; // seconds
        const S5_BLUR_IN_SPEED = 6; // toward sharp
        const S5_BLUR_OUT_SPEED = 8; // toward blurred
        // Initialize with current blob blur radius from previous stage
        const s5InitialBlurValue = currentParamCache['blob']?.blurRadius ?? S5_BLUR_WANDER;
        let s5CurrentBlur = s5InitialBlurValue;
        let s5TargetBlur = S5_BLUR_WANDER;
        let s5DesiredBlur = S5_BLUR_WANDER;
        let s5BlurTimer = 0;
        let s5IsHovering = false;
        
        // Zone opacity animation parameters (match morphShapeScene)
        const S5_ZONE_OPACITY_SPEED = 14; // Speed of opacity fade (higher = faster)
        const S5_ZONE_OPACITY_FADE_OUT_DELAY = 0.5; // Delay before fading out (when hovering in)
        const S5_ZONE_OPACITY_FADE_IN_DELAY = 0.0; // Delay before fading back in (when hovering out)

        // Animate text block opacity in (word animation triggered by scroll observer)
        gsap.to(stage5TextBlock, {
            opacity: 1,
            duration: 0.8,
            ease: 'power2.out',
            delay: 0.5 // Small delay after entrance animation starts
        });
        
        // Smooth transition from previous blur value to Stage 5 hover system
        const s5BlurTransition = { progress: 0, initialBlur: s5InitialBlurValue };
        console.log(`🟢 Stage 5 blur transition: ${s5InitialBlurValue.toFixed(1)} → hover system (1.0s)`);
        gsap.to(s5BlurTransition, {
            progress: 1,
            duration: 1.0,
            ease: 'power2.inOut',
            onComplete: () => {
                console.log('🟢 Stage 5 blur transition complete');
            }
        });
        
        // Per-frame
        stage5LastTime = performance.now();
        const tick = () => {
            if (!stage5Active || !stage5Shape) return;
            const now = performance.now();
            const dt = (now - stage5LastTime) / 1000; stage5LastTime = now;
            // Determine hovered trigger
            let hoveredIndex = 0;
            for (let i = 0; i < STAGE5_TRIGGERS.length; i++) {
                const t = STAGE5_TRIGGERS[i];
                if (stage5ZoneHoverStates.get(t.id)) { hoveredIndex = t.shapeIndex; break; }
            }
            if (hoveredIndex !== stage5TargetIndex && stage5MorphProgress >= 1) s5StartMorph(hoveredIndex);
            // Spring toward target (mouse by default, or hovered zone center)
            const mousePos = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
            let target = { x: mousePos.x, y: mousePos.y };
            const hovered = STAGE5_TRIGGERS.find(t => stage5ZoneHoverStates.get(t.id));
            if (hovered) target = s5ZoneCenter(hovered.x, hovered.y);
            const dx = target.x - stage5PhysicsPos.x, dy = target.y - stage5PhysicsPos.y;
            stage5PhysicsVel.x += dx * S5_SPRING; stage5PhysicsVel.y += dy * S5_SPRING;
            stage5PhysicsVel.x *= S5_DAMP; stage5PhysicsVel.y *= S5_DAMP;
            const vmag = Math.hypot(stage5PhysicsVel.x, stage5PhysicsVel.y);
            if (vmag > S5_MAX_VEL) { const s = S5_MAX_VEL / vmag; stage5PhysicsVel.x *= s; stage5PhysicsVel.y *= s; }
            stage5PhysicsPos.x += stage5PhysicsVel.x; stage5PhysicsPos.y += stage5PhysicsVel.y;
            stage5Shape.position.set(stage5PhysicsPos.x, stage5PhysicsPos.y);
            // Morph update
            if (stage5MorphProgress < 1 && stage5Interpolator) {
                stage5MorphProgress = Math.min(stage5MorphProgress + dt / 0.3, 1);
                const t = stage5MorphProgress < 0.5 ? 2 * stage5MorphProgress * stage5MorphProgress : 1 - Math.pow(-2 * stage5MorphProgress + 2, 2) / 2;
                try { const path = stage5Interpolator(t); if (path) { stage5CurrentPath = path; s5DrawPath(stage5Shape, stage5CurrentPath); } } catch {}
                if (stage5MorphProgress >= 1) { stage5CurrentPath = STAGE5_SVG_SHAPES[stage5TargetIndex]; stage5CurrentIndex = stage5TargetIndex; s5DrawPath(stage5Shape, stage5CurrentPath); }
            }
            // Only in Stage 5: drive blob pass blur by hover state with the same
            // timing/speed logic as morphShapeScene
            const hoveredNow = !!hovered;
            const newDesired = hoveredNow ? S5_BLUR_HOVER : S5_BLUR_WANDER;
            if (newDesired !== s5DesiredBlur) {
                s5DesiredBlur = newDesired;
                s5IsHovering = hoveredNow;
                s5BlurTimer = 0; // reset timer on change
            }
            s5BlurTimer += dt;
            const currentDelay = s5IsHovering ? S5_BLUR_IN_DELAY : S5_BLUR_OUT_DELAY;
            if (s5BlurTimer >= currentDelay) {
                s5TargetBlur = s5DesiredBlur;
            }
            const currentSpeed = s5IsHovering ? S5_BLUR_IN_SPEED : S5_BLUR_OUT_SPEED;
            const diff = s5TargetBlur - s5CurrentBlur;
            s5CurrentBlur += diff * currentSpeed * dt;
            
            // Blend between initial blur and hover-based blur during transition
            const finalBlur = s5BlurTransition.progress < 1
                ? s5BlurTransition.initialBlur + (s5CurrentBlur - s5BlurTransition.initialBlur) * s5BlurTransition.progress
                : s5CurrentBlur;
            
            engine.updateParams('blob', { blurRadius: finalBlur });
            
            // ===== UPDATE ZONE OPACITY ANIMATION =====
            // Animate opacity for all zones with delay (match morphShapeScene)
            STAGE5_TRIGGERS.forEach(t => {
                const currentOpacity = stage5ZoneOpacities.get(t.id);
                const targetOpacity = stage5ZoneTargetOpacities.get(t.id);
                const desiredOpacity = (hovered && hovered.id === t.id) ? 0 : 1;
                const previousDesired = stage5ZoneDesiredOpacities.get(t.id);
                let timer = stage5ZoneOpacityTimers.get(t.id);
                
                if (currentOpacity === undefined || targetOpacity === undefined || 
                    previousDesired === undefined || timer === undefined) return;
                
                // If desired opacity changed, reset timer and update desired
                if (desiredOpacity !== previousDesired) {
                    timer = 0;
                    stage5ZoneDesiredOpacities.set(t.id, desiredOpacity);
                }
                
                // Accumulate timer
                timer += dt;
                stage5ZoneOpacityTimers.set(t.id, timer);
                
                // Determine delay based on direction (fading out vs fading in)
                const isHoveringZone = hovered && hovered.id === t.id;
                const currentDelay = isHoveringZone ? S5_ZONE_OPACITY_FADE_OUT_DELAY : S5_ZONE_OPACITY_FADE_IN_DELAY;
                
                // Only update target after delay has passed
                if (timer >= currentDelay && targetOpacity !== desiredOpacity) {
                    stage5ZoneTargetOpacities.set(t.id, desiredOpacity);
                }
                
                // Smoothly interpolate current opacity toward target
                const opacityDiff = targetOpacity - currentOpacity;
                const newOpacity = currentOpacity + opacityDiff * S5_ZONE_OPACITY_SPEED * dt;
                
                // Clamp to valid range
                const clampedOpacity = Math.max(0, Math.min(1, newOpacity));
                stage5ZoneOpacities.set(t.id, clampedOpacity);
                
                // Update the SVG path element's opacity
                const pathElement = stage5ZonePaths.get(t.id);
                if (pathElement) {
                    pathElement.setAttribute('opacity', clampedOpacity.toFixed(3));
                }
            });
            
            stage5RAF = requestAnimationFrame(tick);
        };
        stage5RAF = requestAnimationFrame(tick);
    }
    function ensureStage5Inactive() {
        if (!stage5Active) return;
        if (stage5AnimatingOut) return; // Already animating out
        stage5AnimatingOut = true;
        console.log('🟢 ensureStage5Inactive - starting exit animation');
        stage5BlobOverride = false; // re-enable dynamic param updates for blob
        if (stage5RAF) cancelAnimationFrame(stage5RAF);
        stage5RAF = null;
        
        // Keep stage 5 text visible (don't fade out)
        
        // Kill entrance timeline if it's still running
        if (stage5EntranceTimeline && stage5EntranceTimeline.isActive()) {
            stage5EntranceTimeline.kill();
        }
        
        // Create exit animation timeline (reverse of entrance)
        if (stage5Shape && stage5ZonePaths.size > 0) {
            const exitTimeline = gsap.timeline({
                onComplete: () => {
                    // Cleanup after exit animation completes
                    stage5Active = false;
                    stage5AnimatingOut = false;
                    console.log('🟢 Stage 5 exit animation complete - cleaning up');
                    // Remove overlays
                    stage5ZoneDivs.forEach(div => { if (div.parentElement) div.parentElement.removeChild(div); });
                    stage5ZoneDivs.clear(); 
                    stage5ZonePaths.clear(); 
                    stage5ZoneHoverStates.clear(); 
                    stage5ZoneDashStates.clear();
                    stage5ZoneOpacities.clear();
                    stage5ZoneTargetOpacities.clear();
                    stage5ZoneDesiredOpacities.clear();
                    stage5ZoneOpacityTimers.clear();
                    if (stage5Container && stage5Container.parent) { stage5Container.parent.removeChild(stage5Container); }
                    stage5Container = null; stage5Shape = null;
                    stage5EntranceTimeline = null;
                }
            });
            
            // Get current scale to animate from (might be mid-animation)
            const currentScaleX = stage5Shape.scale.x;
            const currentScaleY = stage5Shape.scale.y;
            
            // Step 1: Animate shape scale to 0 (0.6s duration)
            exitTimeline.to(stage5Shape.scale, {
                x: 0,
                y: 0,
                duration: 0.6,
                ease: 'power2.in'
            }, 0); // Start immediately
            
            // Step 2: Animate dashes back to 0 (0.8s duration, starts after shape animation)
            // Use the persistent dash states
            STAGE5_TRIGGERS.forEach(t => {
                const path = stage5ZonePaths.get(t.id);
                const dashState = stage5ZoneDashStates.get(t.id);
                if (!path || !dashState) return;
                
                exitTimeline.to(dashState, {
                    dash: 0,
                    gap: STAGE5_DASH_TOTAL,
                    duration: 0.8,
                    ease: 'power2.inOut',
                    onUpdate: () => {
                        path.setAttribute('stroke-dasharray', `${dashState.dash} ${dashState.gap}`);
                    }
                }, 0.6); // Start at 0.6s (after shape animation)
            });
            
            console.log('🟢 Stage 5 exit timeline created (shape: 0.6s → dash: 0.8s)');
        } else {
            // No animation needed, cleanup immediately
            stage5Active = false;
            stage5AnimatingOut = false;
            stage5ZoneDivs.forEach(div => { if (div.parentElement) div.parentElement.removeChild(div); });
            stage5ZoneDivs.clear(); 
            stage5ZonePaths.clear(); 
            stage5ZoneHoverStates.clear(); 
            stage5ZoneDashStates.clear();
            stage5ZoneOpacities.clear();
            stage5ZoneTargetOpacities.clear();
            stage5ZoneDesiredOpacities.clear();
            stage5ZoneOpacityTimers.clear();
            if (stage5Container && stage5Container.parent) { stage5Container.parent.removeChild(stage5Container); }
            stage5Container = null; stage5Shape = null;
            stage5EntranceTimeline = null;
        }
    }
    
    // ===== ANIMATION STAGE HANDLER =====
    // Responds to animationStage changes triggered externally (e.g., clicking circleManifesto)
    container.updateAnimationStage = (stage: number) => {
        console.log('🎬 Fluid animation stage changed to:', stage);
        
        // ===================================================================
        // STAGE 2 HANDLER: Cursor System Activation
        // ===================================================================
        // Triggered by: Stage change to 2
        // Transitions from: Stage 1 (circle interaction) OR Stage 3 (grid system)
        // Transitions to: Stage 2 (cursor system active)
        // From Stage 1: Removes manifesto, shows video/cursor/paragraphs
        // From Stage 3: Animates grid out, fades video/cursor/paragraphs back in
        
        if (stage === 2) {
            console.log('🎬 Transitioning to Stage 2: Cursor System');
            
            // Initialize scroll system with 11s delay on first entry to Stage 2
            if (!scrollSystemInitialized) {
                console.log('📜 Scroll system will initialize after 11s delay');
                gsap.delayedCall(11, () => {
                    console.log('📜 Initializing scroll system now');
                    initializeScrollSystem();
                });
            }
            
            // Independent toggles
            ensureStage2Active();
            ensureStage3Inactive();
            // Stage 4 handled by its own monitor below
            
            // Check if coming from Stage 3 (grid is active or was active)
            const comingFromStage3 = gridActive || prevAnimationStage === 3;
            
            // Animate all dynamic params to Stage 2 targets
            if (comingFromStage3 || prevAnimationStage === 4) {
                animateParamsToStage(2);
                console.log('🎬 Animating dynamic params to Stage 2');
            }
            
            if (comingFromStage3) {
                console.log('🎬 Coming from Stage 3, animating grid out first');
                
                // Deactivate grid system
                gridActive = false;
                
                // Reset animation flag so grid can re-animate when returning to Stage 3
                gridCirclesAnimated = false;
                
                // Hide grid gap dimensions text
                gsap.to(gridGapTextElement, {
                    opacity: 0,
                    duration: 0.6,
                    ease: "power2.inOut"
                });
                
                // Hide grid rectangle overlays
                rectangleElements.forEach((rectElement) => {
                    gsap.to(rectElement, {
                        opacity: 0,
                        duration: 0.6,
                        ease: "power2.inOut"
                    });
                });
                
                // Clear all links and remove link graphics
                gridCircles.forEach(circle => {
                    circle.linked.clear();
                });
                gridMovableCircle.linked.clear();
                
                // Remove all link graphics from the container
                const graphicsToRemove = stage3GridContainer.children.filter(child => 
                    !gridCircles.includes(child as any) && child !== gridMovableCircle
                );
                graphicsToRemove.forEach(graphic => {
                    stage3GridContainer.removeChild(graphic);
                    graphic.destroy();
                });
                
                // Animate grid circles out
                gsap.to(gridMovableCircle.scale, {
                    x: 0,
                    y: 0,
                    duration: 0.6,
                    ease: "power2.inOut"
                });
                
                gridCircles.forEach((circle, index) => {
                    gsap.to(circle.scale, {
                        x: 0,
                        y: 0,
                        duration: 0.6,
                        delay: index * 0.01,
                        ease: "power2.inOut"
                    });
                });
            }
            
            // --- Show and Play Video ---
            console.log('🎬 Showing and playing video');
            video.show();
            video.play();
            
            // If coming from Stage 3, fade video and cursor back in
            if (comingFromStage3) {
                // Video was hidden in Stage 3, fade it back in
                video.sprite.alpha = 0;
                gsap.to(video.sprite, {
                    alpha: 1,
                    duration: 0.8,
                    ease: "power2.inOut"
                });
                
                // Show paragraphs again (only if not removed)
                if (!paragraphsRemoved) {
                    console.log('📄 Showing paragraphs');
                    paragraphElements.forEach((paragraph) => {
                        paragraph.element.style.display = 'block';
                        gsap.to(paragraph.element, {
                            opacity: 1,
                            duration: 0.8,
                            ease: "power2.inOut"
                        });
                    });
                    
                    // Restart paragraph animation if needed
                    if (paragraphAnimationIntervals.length === 0) {
                        startParagraphAnimation();
                    }
                } else {
                    console.log('📄 Paragraphs already removed, not showing again');
                }
            } else {
                // Coming from Stage 1 - animate manifesto circle out
                // Note: circleManifesto is already at target radius from click animation
            
            // --- Animate Circle Interaction Elements ---
            // Note: Other circles already started animating out on click
            
            // Animate manifesto circle out and remove it after animation completes
            gsap.to(circleManifesto.scale, {
                x: 0,
                y: 0,
                duration: 1.0,
                ease: "power2.inOut",
                onComplete: () => {
                    console.log('🎬 Removing circleManifesto from scene');
                    container.removeChild(circleManifesto);
                }
            });
            }
            
            // --- Show Paragraphs ---
            // Show paragraphs immediately when coming from Stage 1 (first time)
            if (!comingFromStage3 && !paragraphsRemoved) {
                console.log('📄 Showing paragraphs immediately');
                
                // Show paragraphs and start animation immediately
                if (paragraphAnimationIntervals.length === 0) {
                    paragraphElements.forEach((paragraph) => {
                        paragraph.element.style.opacity = '1';
                    });
                    startParagraphAnimation();
                }
                
                // After 11 seconds, fade out paragraphs and remove them from DOM
                gsap.delayedCall(11, () => {
                    console.log('📄 Fading out paragraphs (will be removed from DOM)');
                    
                    // Stop paragraph animations
                    paragraphAnimationIntervals.forEach(intervalId => clearInterval(intervalId));
                    paragraphAnimationIntervals.length = 0;
                    
                    // Fade out all paragraphs
                    paragraphElements.forEach((paragraph) => {
                        gsap.to(paragraph.element, {
                            opacity: 0,
                            duration: 1.0,
                            ease: 'power2.inOut',
                            onComplete: () => {
                                // Remove from DOM after fade completes
                                if (paragraph.element.parentElement) {
                                    paragraph.element.parentElement.removeChild(paragraph.element);
                                }
                            }
                        });
                    });
                    
                    // Mark as removed so they don't show again
                    paragraphsRemoved = true;
                    console.log('📄 Paragraphs removed from DOM, will not show again');
                });
            }
            
            // --- Activate Cursor System ---
            
            console.log('🎬 Activating cursor system');
            cursorSystemActive = true;
            
            // Make all cursor elements visible
            cursorCircle.visible = true;
            shadingCircle.visible = true;
            physicsCircle.visible = true;
            connectionLine.visible = true;
            
            // If coming from Stage 3, fade cursor elements back in
            if (comingFromStage3) {
                cursorCircle.alpha = 0;
                shadingCircle.alpha = 0;
                physicsCircle.alpha = 0;
                connectionLine.alpha = 0;
                
                gsap.to(cursorCircle, { alpha: 1, duration: 0.8, ease: "power2.inOut" });
                gsap.to(shadingCircle, { alpha: 1, duration: 0.8, ease: "power2.inOut" });
                gsap.to(physicsCircle, { alpha: 1, duration: 0.8, ease: "power2.inOut" });
                gsap.to(connectionLine, { alpha: 1, duration: 0.8, ease: "power2.inOut" });
            }
            
            // Reset physics state to current mouse position for smooth start
            const mousePos = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
            physicsPosition.x = mousePos.x;
            physicsPosition.y = mousePos.y;
            physicsVelocity.x = 0;
            physicsVelocity.y = 0;
            
            // Initialize cursor positions immediately
            updateCursorPosition();
            updateCursorPhysics();
            
            // --- Trigger External Interactions ---
            
            // Trigger Webflow interaction to show landing text
            const wfIx = (window as any).Webflow?.require("ix3");
            if (wfIx) {
                console.log('🎬 Triggering Webflow interaction: show-landing-text');
                wfIx.emit("show-landing-text");
            } else {
                console.warn('🎬 Webflow ix3 not available');
            }
        }
        
        // ===================================================================
        // STAGE 3 HANDLER: Fade Out Transition + Grid Activation
        // ===================================================================
        // Triggered by: External animation stage change
        // Transitions from: Stage 2 (cursor system active)
        // Transitions to: Stage 3 (grid active)
        // Systems: Video fade out, cursor fade out, paragraphs fade out, grid circles animate in
        
        if (stage === 3) {
            // Independent toggles
            ensureStage2Inactive();
            ensureStage3Active();
        }
        
        // ===================================================================
        // STAGE 4 HANDLER: Grid Exit
        // ===================================================================
        // Triggered by: External animation stage change
        // Transitions from: Stage 3 (grid active)
        // Transitions to: Stage 4 (grid animates out)
        // Note: Stage 4 entrance is handled by update loop monitoring (see Stage 4 update logic)
        
        if (stage === 4) {
            // Independent toggles
            ensureStage2Inactive();
            ensureStage3Inactive();
            ensureStage5Inactive();
        }

        // ===== STAGE 5: MORPH SCENE PHASE =====
        if (stage === 5) {
            // Turn off other stages, then enable stage 5
            ensureStage2Inactive();
            ensureStage3Inactive();
            ensureStage5Active();
        } else if (stage < 5) {
            // Going back to earlier stage - deactivate stage 5
            ensureStage5Inactive();
        }
        // Note: When going to stage 6, we keep stage 5 active briefly to animate out
        
        // ===== STAGE 6: ENDING =====
        if (stage === 6) {
            console.log('⚪ Transitioning to Stage 6: Ending');
            // Turn off other stages
            ensureStage2Inactive();
            ensureStage3Inactive();
            // Animate out Stage 5 elements
            ensureStage5Inactive();
            // Show Stage 6 text with fade in
            gsap.to(stage6TextBlock, {
                opacity: 1,
                duration: 1.2,
                ease: 'power2.out',
                delay: 0.5
            });
        }
    };
    
    // ===== INITIALIZATION =====
    
    // Set up initial position
    updateFrame();
    
    // Optional: Add any custom initialization logic here
    
    console.log('🎬 landing page scene container created with', container.children.length, 'children');
    return container;
}

// ===== SCENE CONFIGURATION =====
// Customize this configuration for your landing page scene's needs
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
blobBlurQuality: 14,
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
    blurredStrength: 45, // Stage 1 & 2: 45, Stage 3 & 4: 20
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
    shadingBlurRadius: 36,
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
        console.log('🎬 Mounting landing page scene to node:', node);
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
