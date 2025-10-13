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
import { LinkCircle, updateLinks, lineLinkCircles } from '../pixiGraphicComponents/linkCircle';
import { createText, type TextUtilityInstance } from '../pixiGraphicComponents/textUtility';
import { createVideoSprite, type VideoSpriteInstance } from '../pixiGraphicComponents/videoSprite';
import { queueOverlayUpdate } from '../pipeline/htmlOverlayManager';
import { gsap } from 'gsap';

declare const __DEV__: boolean;

/**
 * ===== landing page scene - ANIMATION STAGES OVERVIEW =====
 * 
 * This scene progresses through multiple animation stages:
 * 
 * STAGE 0 (Initial State):
 * - CircleCursor follows cursor
 * - CircleManifesto grows from center immediately (scale 0 to 1, duration: 3s, power2.inOut easing)
 * - Additional circles: circleProjects, circleExperiment, circleJournal, circleCollaborate
 * - GSAP animation and physics both active during entrance (can interact while animating)
 * 
 * STAGE 1 (Circle Interaction Phase):
 * - Dashed circle overlay animates on circleManifesto when cursor enters radius (after circleManifesto spawns)
 * - Corner text "(click)" fades in/out with dashed circle (after spawn)
 * - All circles can link/connect with each other (after spawn)
 * - CircleManifesto follows cursor when linked with momentum (after spawn, even during entrance animation)
 * - Physics-based movement works immediately after spawn
 * - Click on circleManifesto advances to Stage 2 (after animation completes)
 * 
 * STAGE 2 (Cursor System Phase):
 * - All circles animate to scale 0 (disappear)
 * - Custom cursor system activates with physics
 * - Webflow interaction triggered to show landing text
 * 
 * ================================================
 */
function createScene(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    console.log('🎬 Creating landing page scene with renderer size:', app.renderer.width, 'x', app.renderer.height);
    const container = createTaggedContainer('landing-page-scene');
    
    // Get renderer center for positioning
    const centerX = app.renderer.width / 2;
    const centerY = app.renderer.height / 2;
    
    // ===== SCENE PARAMETERS =====
    // Customize these values to create your landing page scene
    
    // LinkCircle demo parameters (from linkCircleDemoScene)
    const circleManifestoRadius = 60; // radius for manifesto circle (final size)
    const circleManifestoPosition = { x: centerX, y: centerY };
    const circleCursorRadius = 25; // radius for cursor circle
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
    const circleCollaboratePositionPercent = { x: 0.85, y: 0.8 }; // To be edited
    const circleCollaboratePosition = { 
        x: circleCollaboratePositionPercent.x * app.renderer.width, 
        y: circleCollaboratePositionPercent.y * app.renderer.height 
    };
    
    const width = 8; // waist width
    const unlinkThreshold = 100;
    
    // CircleManifesto activation parameters
    let circleManifestoActivated = false; // Track if circleManifesto has been activated
    let circleManifestoSpawned = false; // Track if circleManifesto has been spawned (after 2-second delay)
    let circleManifestoInitialAnimationComplete = false; // Track if initial entrance animation is complete
    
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
    
    // ===== CREATE LINK CIRCLES =====
    // Create LinkCircles
    // CircleManifesto starts at full size but positioned at center
    const circleManifesto = new LinkCircle(0, 0, circleManifestoRadius, 0xffffff, unlinkThreshold, 'Manifesto'); // Position at (0,0) relative to parent
    const circleCursor = new LinkCircle(circleCursorPosition.x, circleCursorPosition.y, circleCursorRadius, 0xffffff, unlinkThreshold, 'Cursor');
    
    // Additional circles
    const circleProjects = new LinkCircle(circleProjectsPosition.x, circleProjectsPosition.y, circleProjectsRadius, 0xffffff, unlinkThreshold, 'Projects');
    const circleExperiment = new LinkCircle(circleExperimentPosition.x, circleExperimentPosition.y, circleExperimentRadius, 0xffffff, unlinkThreshold, 'Experiment');
    const circleJournal = new LinkCircle(circleJournalPosition.x, circleJournalPosition.y, circleJournalRadius, 0xffffff, unlinkThreshold, 'Journal');
    const circleCollaborate = new LinkCircle(circleCollaboratePosition.x, circleCollaboratePosition.y, circleCollaborateRadius, 0xffffff, unlinkThreshold, 'Collaborate');
    
    // Create a parent container for circleManifesto that will be animated
    const circleManifestoParent = new PIXI.Container();
    circleManifestoParent.x = circleManifestoPosition.x;
    circleManifestoParent.y = circleManifestoPosition.y;
    circleManifestoParent.addChild(circleManifesto);
    
    // Enable interactive mode on circleManifesto and add click handler
    circleManifesto.enableInteractive();
    circleManifesto.on('pointerdown', (event: PIXI.FederatedPointerEvent) => {
        // Only allow click after initial entrance animation is complete
        if (!circleManifestoInitialAnimationComplete) {
            console.log('🎬 Circle Manifesto click ignored - initial animation still in progress');
            return;
        }
        console.log('🎬 Circle Manifesto clicked - advancing animation stage');
        engine.setAnimationStage(engine.getAnimationStage() + 1);
        // Stop propagation so the click doesn't bubble up
        event.stopPropagation();
    });
    
    // Add circles to container
    container.addChild(circleCursor);
    container.addChild(circleProjects);
    container.addChild(circleExperiment);
    container.addChild(circleJournal);
    container.addChild(circleCollaborate);
    // Don't add circleManifesto yet - it will be added when the animation starts
    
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

    // ===== CREATE HTML/SVG OVERLAY FOR DASHED CIRCLE =====
    // Create an SVG dashed circle (full resolution, crisp)
    const svgNS = 'http://www.w3.org/2000/svg';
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
    dashedCircleElement.setAttribute('stroke', '#000000');
    dashedCircleElement.setAttribute('stroke-width', '1.5');
    
    svgContainer.appendChild(dashedCircleElement);
    htmlOverlay.overlayElement.appendChild(svgContainer);
    
    // Configurable dash circle parameters for in/out states
    const radiusOut = circleManifestoRadius * 1.2;  // Radius when outside (smaller)
    const radiusIn = circleManifestoRadius * 1.6;   // Radius when inside (bigger)
    const dashLengthOut = 0;   // Dash length when outside (invisible)
    const gapLengthOut = 30;   // Gap length when outside
    const dashLengthIn = 12;   // Dash length when inside (visible)
    const gapLengthIn = 20;    // Gap length when inside
    
    // GSAP-animated dash pattern state
    const dashState = {
        dashLength: dashLengthOut,  // Start with out state
        gapLength: gapLengthOut,    // Start with out state
        radius: radiusOut           // Start with out radius
    };
    
    // Track whether we're inside the radius to avoid retriggering animation
    let wasInsideRadius = false;
    
    // ===== CREATE CORNER TEXT (HTML) =====
    // Padding from the circle edge to the corner text
    const cornerTextPadding = 30;
    
    // Create HTML text element (full resolution, crisp)
    const cornerTextElement = document.createElement('div');
    cornerTextElement.textContent = '(click)';
    cornerTextElement.style.position = 'absolute';
    cornerTextElement.style.fontFamily = 'IBMPlexMono-Regular-smallsubset, monospace';
    cornerTextElement.style.fontSize = '16px';
    cornerTextElement.style.color = '#000000';
    cornerTextElement.style.pointerEvents = 'none';
    cornerTextElement.style.whiteSpace = 'nowrap';
    cornerTextElement.style.opacity = '0'; // Hidden initially
    cornerTextElement.style.transition = 'opacity 0.4s'; // Smooth fade transitions
    
    htmlOverlay.overlayElement.appendChild(cornerTextElement);
    
    // Function to update corner text position based on current radius (queued for sync)
    const updateCornerTextPosition = () => {
        queueOverlayUpdate(htmlOverlay, () => {
            // Position at the right-bottom corner of the animated circle with padding
            const angle = Math.PI / 4; // 45 degrees
            const radiusWithPadding = dashState.radius + cornerTextPadding;
            
            // Calculate position in Pixi space (account for parent container position)
            const pixiX = circleManifestoParent.x + circleManifesto.x + circleManifesto.body.x + radiusWithPadding * Math.cos(angle);
            const pixiY = circleManifestoParent.y + circleManifesto.y + circleManifesto.body.y + radiusWithPadding * Math.sin(angle);
            
            // Convert to viewport coordinates
            const viewportPos = {
                x: (pixiX / app.renderer.width) * window.innerWidth,
                y: (pixiY / app.renderer.height) * window.innerHeight
            };
            
            cornerTextElement.style.left = `${viewportPos.x}px`;
            cornerTextElement.style.top = `${viewportPos.y}px`;
        });
    };
    
    // Function to update the dashed circle SVG with current dash pattern (queued for sync)
    const updateDashedCircleSVG = () => {
        queueOverlayUpdate(htmlOverlay, () => {
            // Scale radius to viewport space
            const pixiToViewportScale = window.innerWidth / app.renderer.width;
            const radiusViewport = dashState.radius * pixiToViewportScale;
            
            // Update SVG circle attributes
            dashedCircleElement.setAttribute('r', radiusViewport.toString());
            
            // Calculate dash array for SVG in viewport space
            const circumference = 2 * Math.PI * radiusViewport;
            const dashLengthViewport = dashState.dashLength * pixiToViewportScale;
            const gapLengthViewport = dashState.gapLength * pixiToViewportScale;
            const dashArray = dashLengthViewport > 0 
                ? `${dashLengthViewport} ${gapLengthViewport}`
                : '0 1000'; // Invisible when dashLength is 0
            
            dashedCircleElement.setAttribute('stroke-dasharray', dashArray);
            
            // Also scale stroke width
            const strokeWidthViewport = 1.5 * pixiToViewportScale;
            dashedCircleElement.setAttribute('stroke-width', strokeWidthViewport.toString());
            
            // Update position (account for parent container position)
            const pixiX = circleManifestoParent.x + circleManifesto.x + circleManifesto.body.x;
            const pixiY = circleManifestoParent.y + circleManifesto.y + circleManifesto.body.y;
            
            const viewportPos = {
                x: (pixiX / app.renderer.width) * window.innerWidth,
                y: (pixiY / app.renderer.height) * window.innerHeight
            };
            
            svgContainer.style.left = `${viewportPos.x}px`;
            svgContainer.style.top = `${viewportPos.y}px`;
        });
    };
    
    // Schedule HTML overlay updates to the next frame so Pixi has rendered new positions
    const scheduleHtmlOverlaySyncNextFrame = () => {
        requestAnimationFrame(() => {
            updateDashedCircleSVG();
            updateCornerTextPosition();
        });
    };

    // Initial update
    updateDashedCircleSVG();
    
    // ===== CREATE OVERLAY TEXT =====
    // // Create "confusion lab" text for the overlay
    // const overlayTextUtility = createText({
    //     text: 'confusion lab',
    //     fontFamily: 'IBMPlexMono-Regular-smallsubset, monospace',
    //     fontSize: 24,
    //     fill: 0x000000, // Black text
        
    //     fontWeight: 'normal',
    //     x: 0,
    //     y: 0,
    //     anchorX: 0.5,
    //     anchorY: 0.5,
    // });
    
    // // Add the overlay text utility container to the overlay container
    // overlayContainer.addChild(overlayTextUtility.container);
    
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
    const cursorCircleRadius = 7;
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
    
    // CircleManifesto follow parameters (slight movement towards cursor with momentum when linked)
    const circleManifestoFollowStrength = 0.15;  // How much circleManifesto follows the cursor (0 = none, 1 = full follow)
    const circleManifestoMaxOffset = 60;         // Maximum distance circleManifesto can move from center
    const circleManifestoAcceleration = 0.08;    // How quickly circleManifesto accelerates towards target
    const circleManifestoDamping = 0.85;         // Velocity damping (lower = more friction, 1 = no friction)
    
    // CircleManifesto return to center physics (when not linked)
    // Physics active as soon as circleManifesto spawns (works during entrance animation)
    // Return force: 0.05, damping: 0.9
    
    // CircleManifesto physics state (velocity for momentum/inertia)
    let circleManifestoVelocityX = 0;
    let circleManifestoVelocityY = 0;
    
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
            // Animate dash to "out" state
            if (wasInsideRadius) {
                gsap.to(dashState, {
                    dashLength: dashLengthOut,
                    gapLength: gapLengthOut,
                    radius: radiusOut,
                    duration: 0.6,
                    ease: "power2.in",
                    onUpdate: updateDashedCircleSVG
                });
                wasInsideRadius = false;
            }
            
            // Fade out corner text (HTML)
            cornerTextElement.style.opacity = '0';
        }
        
        prevAnimationStage = currentAnimationStage;
        const mouse = cssToRenderer(app, inputManager.mouseX, inputManager.mouseY);
        
        
        // ===================================================================
        // STAGE 0: INITIAL STATE - CircleManifesto Activation
        // ===================================================================
        // CircleManifesto grows from center immediately
        
        if (!circleManifestoActivated && mouse.x !== undefined && mouse.y !== undefined) {
            // Trigger circleManifesto entrance immediately
            circleManifestoActivated = true;
            
            // Position circleManifestoParent at center (already at center position)
            // circleManifestoParent is already positioned at circleManifestoPosition
            
            // Set initial scale to 0 (invisible)
            circleManifesto.scale.set(0, 0);
            
            // Add circleManifestoParent (with circleManifesto as child) to the scene
            container.addChild(circleManifestoParent);
            
            // Mark as spawned - interactions are now allowed
            circleManifestoSpawned = true;
            
            console.log('🎬 CircleManifesto spawned at center - starting grow animation and enabling interactions');
            
            // Animate the circle to scale 1 (grow from center)
            gsap.to(circleManifesto.scale, {
                x: 1,
                y: 1,
                duration: 3.0,
                ease: "power2.inOut",
                onComplete: () => {
                    // Mark animation complete when GSAP finishes
                    circleManifestoInitialAnimationComplete = true;
                    console.log('🎬 Initial entrance animation complete');
                }
            });
        }
        
        
        // ===================================================================
        // STAGE 1: CIRCLE INTERACTION PHASE
        // ===================================================================
        // CircleManifesto and CircleCursor interact, with linking, dashed circle overlay, and corner text
        
        // --- Always Update: Core Systems ---
        // These run regardless of stage (but may be stage-aware internally)
        
        // Update dynamic blur map with mouse position
        dynamicBlurMap.updateDynamicBlurMap(mouse.x, mouse.y);
        
        // Make circleCursor follow mouse cursor
        if (mouse.x !== undefined && mouse.y !== undefined) {
            circleCursor.x = mouse.x;
            circleCursor.y = mouse.y;
        }
        
        // Update link circles to detect links/unlinks
        lineLinkCircles(container, {
            waistWidth: width,
            fillColor: 0xffffff,
            pulledIntensity: 40,
        });
        
        // Check if circleManifesto is linked to any circle
        const isLinked = circleManifesto.linked.size > 0;
        
        // --- CircleManifesto Movement: Follow Cursor When Linked ---
        // Make circleManifesto follow cursor slightly while staying near center (only when linked)
        // Using physics-based movement with velocity for momentum/inertia
        // Only runs after circleManifesto has been spawned (after 2-second delay)
        
        if (circleManifesto.parent !== null && circleManifestoSpawned) {
            if (isLinked && mouse.x !== undefined && mouse.y !== undefined) {
                // Calculate target offset from center to cursor
                const targetOffsetX = (mouse.x - circleManifestoPosition.x) * circleManifestoFollowStrength;
                const targetOffsetY = (mouse.y - circleManifestoPosition.y) * circleManifestoFollowStrength;
                
                // Clamp the target offset to maximum distance
                const targetOffsetDistance = Math.sqrt(targetOffsetX * targetOffsetX + targetOffsetY * targetOffsetY);
                let clampedTargetX, clampedTargetY;
                if (targetOffsetDistance > circleManifestoMaxOffset) {
                    const scale = circleManifestoMaxOffset / targetOffsetDistance;
                    clampedTargetX = targetOffsetX * scale; // Relative to parent (which is at circleManifestoPosition)
                    clampedTargetY = targetOffsetY * scale;
                } else {
                    clampedTargetX = targetOffsetX; // Relative to parent
                    clampedTargetY = targetOffsetY;
                }
                
                // Calculate force towards target position (spring-like)
                const forceX = (clampedTargetX - circleManifesto.x) * circleManifestoAcceleration;
                const forceY = (clampedTargetY - circleManifesto.y) * circleManifestoAcceleration;
                
                // Apply force to velocity (acceleration)
                circleManifestoVelocityX += forceX;
                circleManifestoVelocityY += forceY;
                
                // Apply damping to velocity (friction)
                circleManifestoVelocityX *= circleManifestoDamping;
                circleManifestoVelocityY *= circleManifestoDamping;
                
                // Apply velocity to position
                circleManifesto.x += circleManifestoVelocityX;
                circleManifesto.y += circleManifestoVelocityY;
            } else {
                // When not linked, smoothly return to (0,0) relative to parent with physics
                const returnForce = 0.05;
                const damping = 0.9;
                
                const returnForceX = (0 - circleManifesto.x) * returnForce;
                const returnForceY = (0 - circleManifesto.y) * returnForce;
                
                circleManifestoVelocityX += returnForceX;
                circleManifestoVelocityY += returnForceY;
                
                // Apply damping
                circleManifestoVelocityX *= damping;
                circleManifestoVelocityY *= damping;
                
                circleManifesto.x += circleManifestoVelocityX;
                circleManifesto.y += circleManifestoVelocityY;
            }
        }
        
        // --- Stage 1 Only: Dashed Circle & Corner Text Animation ---
        
        // Calculate distance between circleManifesto and circleCursor
        // Calculate global position of circleManifesto (parent + local position)
        const circleManifestoGlobalX = circleManifestoParent.x + circleManifesto.x;
        const circleManifestoGlobalY = circleManifestoParent.y + circleManifesto.y;
        
        const dx = circleCursor.x - circleManifestoGlobalX;
        const dy = circleCursor.y - circleManifestoGlobalY;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const isWithinRadius = distance < circleManifesto.radius;
        
        // Update HTML overlay positions to follow circleManifesto every frame (stage 1 only, after spawn)
        if (currentAnimationStage === 1 && circleManifesto.parent !== null) {
            scheduleHtmlOverlaySyncNextFrame();
        }
        
        // Animate dash pattern and corner text when entering/exiting the radius
        // Only allow interaction after circleManifesto has been spawned (after 2-second delay)
        if (currentAnimationStage === 1 && circleManifesto.parent !== null && circleManifestoSpawned) {
            if (isWithinRadius && !wasInsideRadius) {
                // Just entered the radius - animate to "in" state
                gsap.to(dashState, {
                    dashLength: dashLengthIn,
                    gapLength: gapLengthIn,
                    radius: radiusIn,
                    duration: 0.6,
                    ease: "power2.out",
                    onUpdate: () => scheduleHtmlOverlaySyncNextFrame()
                });
                // Fade in corner text (HTML)
                cornerTextElement.style.opacity = '1';
                wasInsideRadius = true;
            } else if (!isWithinRadius && wasInsideRadius) {
                // Just exited the radius - animate to "out" state
                gsap.to(dashState, {
                    dashLength: dashLengthOut,
                    gapLength: gapLengthOut,
                    radius: radiusOut,
                    duration: 0.6,
                    ease: "power2.in",
                    onUpdate: () => scheduleHtmlOverlaySyncNextFrame()
                });
                // Fade out corner text (HTML)
                cornerTextElement.style.opacity = '0';
                wasInsideRadius = false;
            }
        }
        
        
        // ===================================================================
        // STAGE 2: CURSOR SYSTEM PHASE
        // ===================================================================
        // Custom cursor with physics follows the mouse
        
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
    };
    
    // Store cleanup function on container for external access
    container.cleanup = cleanup;
    
    // ===== ANIMATION STAGE HANDLER =====
    // Responds to animationStage changes triggered externally (e.g., clicking circleManifesto)
    container.updateAnimationStage = (stage: number) => {
        console.log('🎬 Fluid animation stage changed to:', stage);
        
        // ===================================================================
        // STAGE 2 TRANSITION: Circle Interaction → Cursor System
        // ===================================================================
        // - Animate all circles to scale 0 (hide them)
        // - Activate custom cursor system
        // - Trigger Webflow interaction to show landing text
        
        if (stage === 2) {
            console.log('🎬 Transitioning to Stage 2: Cursor System');
            
            // --- Hide Circle Interaction Elements ---
            
            // Animate all circles to scale 0 using GSAP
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
                ease: "power2.inOut"
            });
            
            // --- Show Paragraphs ---
            
            console.log('📄 Showing paragraphs');
            paragraphElements.forEach((paragraph) => {
                paragraph.element.style.opacity = '1';
            });
            
            // Start paragraph animation if not already started
            if (paragraphAnimationIntervals.length === 0) {
                startParagraphAnimation();
            }
            
            // --- Show and Play Video ---
            
            console.log('🎬 Showing and playing video');
            video.show();
            video.play();
            
            // --- Activate Cursor System ---
            
            console.log('🎬 Activating cursor system');
            cursorSystemActive = true;
            
            // Make all cursor elements visible
            cursorCircle.visible = true;
            shadingCircle.visible = true;
            physicsCircle.visible = true;
            connectionLine.visible = true;
            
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
