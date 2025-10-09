import { gsap } from 'gsap';
import { createTaggedContainer, type SceneContainer } from '../rt/rtPixiGraphic';
import { queueOverlayUpdate, type HtmlOverlayManagerContext } from '../pipeline/htmlOverlayManager';

export interface LinedLabelConfig {
    // HTML overlay manager for crisp text rendering
    htmlOverlayManager: HtmlOverlayManagerContext;
    x: number;
    y: number;
    text: string;
    lineColor?: number;
    lineWidth?: number;
    lineAlpha?: number;
    // Line offset controls (always positive values)
    offset1X?: number;  // First line X offset magnitude from origin
    offset1Y?: number;  // First line Y offset magnitude from origin
    offset2X?: number;  // Second line X offset magnitude (horizontal only)
    // Text offset control
    textOffsetX?: number;  // Additional spacing between line end and text
    // Direction controls (optional starting directions when autoDirection is enabled)
    directionX?: 'left' | 'right';  // Horizontal direction for both lines (default: 'left')
    directionY?: 'up' | 'down';     // Vertical direction for first line (default: 'up')
    // Auto-direction mode
    autoDirection?: boolean;  // Automatically flip direction if label goes off-screen
    rendererWidth?: number;   // Renderer width for bounds checking (required if autoDirection)
    rendererHeight?: number;  // Renderer height for bounds checking (required if autoDirection)
    // Text styling
    fontSize?: number;
    fontFamily?: string;
    textColor?: string;
}

export interface LinedLabelToggleOptions {
    immediate?: boolean;
    lineDuration?: number;
    textDuration?: number;
    stagger?: number;
}

export interface LinedLabelDirectionOptions {
    directionX?: 'left' | 'right';
    directionY?: 'up' | 'down';
    globalX?: number;  // Optional global X position for geometry calculation
    globalY?: number;  // Optional global Y position for geometry calculation
    force?: boolean;   // Force direction change even if it would go off-screen
}

export interface LinedLabelInstance {
    container: SceneContainer;
    textElement: HTMLElement;  // Changed from textUtility to textElement
    updatePosition: (x: number, y: number) => void;
    updateText: (newText: string) => void;
    updateAutoDirection: (labelGlobalX: number, labelGlobalY: number) => void;
    toggleVisibility: (visible: boolean, options?: LinedLabelToggleOptions) => void;
    toggleDirection: (options?: LinedLabelDirectionOptions) => boolean;
    destroy: () => void;
}

/**
 * Creates a lined label component with two connected lines and text
 * Line 1: from origin to (offset1X, offset1Y) in specified directions
 * Line 2: from line1 end, horizontal only (offset2X, 0) in directionX
 * Offsets are always positive values; directions control the sign
 * 
 * When autoDirection is enabled, directionX/directionY serve as starting directions
 * and will automatically flip if the label would go off-screen
 * 
 * @param config - Configuration for the lined label
 * @returns LinedLabelInstance with container and control methods
 */
export function createLinedLabel(config: LinedLabelConfig): LinedLabelInstance {
    const {
        x,
        y,
        text,
        htmlOverlayManager,
        lineColor = 0x000000,
        lineWidth = 2,
        lineAlpha = 1.0,
        offset1X = 100,
        offset1Y = 100,
        offset2X = 50,
        textOffsetX = 10,
        directionX: initialDirectionX = 'left',
        directionY: initialDirectionY = 'up',
        autoDirection = false,
        rendererWidth,
        rendererHeight,
        fontSize = 16,
        fontFamily = 'IBMPlexMono-Regular-smallsubset, monospace',
        textColor = '#000000'
    } = config;

    // offset2Y is always 0 (horizontal line only)
    const offset2Y = 0;

    // Start with initial directions (auto-direction will adjust these dynamically)
    let directionX = initialDirectionX;
    let directionY = initialDirectionY;

    // Create overlay container for the entire component (kept for compatibility, even though lines are now in HTML)
    const container = createTaggedContainer('overlay');

    // Convert directions to signed multipliers
    const signX = directionX === 'left' ? -1 : 1;
    const signY = directionY === 'up' ? -1 : 1;
    
    // Calculate line endpoints with direction applied
    let line1EndX = offset1X * signX;
    let line1EndY = offset1Y * signY;
    let line2EndX = line1EndX + (offset2X * signX);
    let line2EndY = line1EndY + (offset2Y * signY);  // offset2Y is always 0

    // Create SVG path for lines (full resolution, crisp)
    const linesSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    linesSvg.style.position = 'absolute';
    linesSvg.style.pointerEvents = 'none';
    linesSvg.style.overflow = 'visible';
    linesSvg.setAttribute('width', '1');
    linesSvg.setAttribute('height', '1');
    
    const linesPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    // Convert hex color to CSS color
    const colorHex = lineColor.toString(16).padStart(6, '0');
    linesPath.setAttribute('fill', 'none');
    linesPath.setAttribute('stroke', `#${colorHex}`);
    linesPath.setAttribute('stroke-width', lineWidth.toString());
    linesPath.setAttribute('opacity', lineAlpha.toString());
    
    linesSvg.appendChild(linesPath);
    htmlOverlayManager.overlayElement.appendChild(linesSvg);
    
    // Trim progress (0..1) for animation
    const lineTrim = {
        progress: 1, // Single trim value for the entire path
    };

    let animationTimeline: gsap.core.Timeline | null = null;
    let isCurrentlyVisible = true;
    let lineGeometryTween: gsap.core.Tween | null = null;

    const directionTransitionDuration = 0.35;

    type GeometryState = {
        line1EndX: number;
        line1EndY: number;
        line2EndX: number;
        line2EndY: number;
        textX: number;
        textY: number;
        anchorX: number;
        align: 'center';
    };

    // Helper to update SVG path and position (queued for sync with Pixi)
    const updateLinesPath = () => {
        queueOverlayUpdate(htmlOverlayManager, () => {
            // Scale path coordinates from Pixi space to viewport space
            const pixiToViewportScale = window.innerWidth / htmlOverlayManager.app.renderer.width;
            
            const line1EndXViewport = line1EndX * pixiToViewportScale;
            const line1EndYViewport = line1EndY * pixiToViewportScale;
            const line2EndXViewport = line2EndX * pixiToViewportScale;
            const line2EndYViewport = line2EndY * pixiToViewportScale;
            
            // Build SVG path with viewport coordinates
            const pathData = `M 0,0 L ${line1EndXViewport},${line1EndYViewport} L ${line2EndXViewport},${line2EndYViewport}`;
            linesPath.setAttribute('d', pathData);
            
            // Calculate total path length for trim animation
            const pathLength = linesPath.getTotalLength();
            
            // Apply trim using stroke-dasharray and stroke-dashoffset
            const visibleLength = pathLength * lineTrim.progress;
            linesPath.setAttribute('stroke-dasharray', pathLength.toString());
            linesPath.setAttribute('stroke-dashoffset', (pathLength - visibleLength).toString());
            
            // Update SVG position to match container in viewport space
            const viewportPos = {
                x: (container.x / htmlOverlayManager.app.renderer.width) * window.innerWidth,
                y: (container.y / htmlOverlayManager.app.renderer.height) * window.innerHeight
            };
            
            linesSvg.style.left = `${viewportPos.x}px`;
            linesSvg.style.top = `${viewportPos.y}px`;
            
            // Also scale stroke width to viewport space for consistent visual appearance
            const strokeWidthViewport = lineWidth * pixiToViewportScale;
            linesPath.setAttribute('stroke-width', strokeWidthViewport.toString());
        });
    };
    
    // Initial path update
    updateLinesPath();

    // Create HTML text element (full resolution, crisp)
    const textElement = document.createElement('div');
    textElement.textContent = text;
    textElement.style.position = 'absolute';
    textElement.style.fontFamily = fontFamily;
    textElement.style.fontSize = `${fontSize}px`;
    textElement.style.color = textColor;
    textElement.style.pointerEvents = 'none';
    textElement.style.whiteSpace = 'nowrap';
    textElement.style.opacity = '1';
    textElement.style.transformOrigin = 'center center';
    
    // Always use center alignment - position will be animated instead
    textElement.style.textAlign = 'center';
    
    htmlOverlayManager.overlayElement.appendChild(textElement);
    
    // Helper to convert local container coords to viewport coords
    const localToViewport = (localX: number, localY: number) => {
        const globalPixiX = container.x + localX;
        const globalPixiY = container.y + localY;
        
        return {
            x: (globalPixiX / htmlOverlayManager.app.renderer.width) * window.innerWidth,
            y: (globalPixiY / htmlOverlayManager.app.renderer.height) * window.innerHeight
        };
    };
    
    // Helper to get text dimensions (approximate for unrendered text)
    const getTextDimensions = () => {
        const measuredWidth = textElement.offsetWidth > 0 ? textElement.offsetWidth : text.length * (fontSize * 0.6);
        const measuredHeight = textElement.offsetHeight > 0 ? textElement.offsetHeight : fontSize * 1.2;
        return { width: measuredWidth, height: measuredHeight };
    };
    
    // Helper to get text dimensions in Pixi space (for geometry calculations)
    const getTextDimensionsPixiSpace = () => {
        const viewportDimensions = getTextDimensions();
        const viewportToPixiScale = htmlOverlayManager.app.renderer.width / window.innerWidth;
        return {
            width: viewportDimensions.width * viewportToPixiScale,
            height: viewportDimensions.height * viewportToPixiScale
        };
    };
    
    // Calculate text position with offset applied
    // Get text dimensions for proper alignment offset
    const initialTextDimensions = getTextDimensionsPixiSpace();
    const initialTextWidthOffset = (initialTextDimensions.width / 2) * signX;
    
    let textLocalX = line2EndX + (textOffsetX * signX) + initialTextWidthOffset;
    let textLocalY = line2EndY;
    
    // Function to update HTML text position (queued for sync with Pixi)
    const updateTextPosition = () => {
        queueOverlayUpdate(htmlOverlayManager, () => {
            const viewportPos = localToViewport(textLocalX, textLocalY);
            const dimensions = getTextDimensions();
            
            // Center alignment - position the center of the text
            const adjustedX = viewportPos.x - (dimensions.width / 2);
            const adjustedY = viewportPos.y - (dimensions.height / 2);
            
            textElement.style.left = `${adjustedX}px`;
            textElement.style.top = `${adjustedY}px`;
        });
    };
    
    // Initial position update
    updateTextPosition();

    // Position the entire container
    container.x = x;
    container.y = y;

    // Update methods
    const updatePosition = (newX: number, newY: number) => {
        container.x = newX;
        container.y = newY;
        // Update HTML text and SVG lines position when container moves
        updateTextPosition();
        updateLinesPath();
    };

    const updateText = (newText: string) => {
        textElement.textContent = newText;
        updateTextPosition();
    };

    const computeGeometryForDirections = (dirX: 'left' | 'right', dirY: 'up' | 'down'): GeometryState => {
        const signX = dirX === 'left' ? -1 : 1;
        const signY = dirY === 'up' ? -1 : 1;

        const newLine1EndX = offset1X * signX;
        const newLine1EndY = offset1Y * signY;
        const newLine2EndX = newLine1EndX + (offset2X * signX);
        const newLine2EndY = newLine1EndY + (offset2Y * signY);
        
        // Get text dimensions in Pixi space and add offset for center alignment
        const textDimensions = getTextDimensionsPixiSpace();
        const textWidthOffset = (textDimensions.width / 2) * signX;
        
        const textX = newLine2EndX + (textOffsetX * signX) + textWidthOffset;

        return {
            line1EndX: newLine1EndX,
            line1EndY: newLine1EndY,
            line2EndX: newLine2EndX,
            line2EndY: newLine2EndY,
            textX,
            textY: newLine2EndY,
            anchorX: 0.5, // Always center aligned
            align: 'center'
        };
    };

    const applyGeometryState = (state: GeometryState) => {
        line1EndX = state.line1EndX;
        line1EndY = state.line1EndY;
        line2EndX = state.line2EndX;
        line2EndY = state.line2EndY;
        textLocalX = state.textX;
        textLocalY = state.textY;
        
        // Update SVG lines path
        updateLinesPath();
        
        // Update HTML text position
        updateTextPosition();
    };

    const animateDirectionChange = (
        nextDirectionX: 'left' | 'right',
        nextDirectionY: 'up' | 'down',
        { duration = directionTransitionDuration } = {}
    ) => {
        const startState: GeometryState = {
            line1EndX,
            line1EndY,
            line2EndX,
            line2EndY,
            textX: textLocalX,
            textY: textLocalY,
            anchorX: 0.5, // Always center aligned
            align: 'center',
        };

        const endState = computeGeometryForDirections(nextDirectionX, nextDirectionY);

        directionX = nextDirectionX;
        directionY = nextDirectionY;

        // Always animate direction change regardless of current visibility or alpha

        lineGeometryTween?.kill();

        const tweenTarget = { ...startState };

        lineGeometryTween = gsap.to(tweenTarget, {
            duration,
            ...endState,
            ease: 'power2.inOut',
            onUpdate: () => {
                // Update geometry values (lines and text position)
                line1EndX = tweenTarget.line1EndX;
                line1EndY = tweenTarget.line1EndY;
                line2EndX = tweenTarget.line2EndX;
                line2EndY = tweenTarget.line2EndY;
                textLocalX = tweenTarget.textX;
                textLocalY = tweenTarget.textY;
                
                // Update HTML text position (alignment stays center)
                updateTextPosition();
                
                // Update SVG lines path
                updateLinesPath();
            },
            onComplete: () => {
                applyGeometryState(endState);
                lineGeometryTween = null;
            }
        });
    };

    const updateLineGeometry = (overrideDirectionX?: 'left' | 'right', overrideDirectionY?: 'up' | 'down') => {
        const dirX = overrideDirectionX ?? directionX;
        const dirY = overrideDirectionY ?? directionY;

        const targetState = computeGeometryForDirections(dirX, dirY);
        applyGeometryState(targetState);
    };

    updateLineGeometry();

    const updateAutoDirection = (labelGlobalX: number, labelGlobalY: number) => {
        if (!autoDirection || rendererWidth === undefined || rendererHeight === undefined) {
            // Just update position if auto-direction is disabled
            updatePosition(container.x, container.y);
            return;
        }

        // Convert Pixi coordinates to viewport coordinates for boundary checking
        const globalViewportX = (labelGlobalX / htmlOverlayManager.app.renderer.width) * window.innerWidth;
        const globalViewportY = (labelGlobalY / htmlOverlayManager.app.renderer.height) * window.innerHeight;

        // Get HTML text dimensions (in viewport pixels)
        const textDimensions = getTextDimensions();
        const measuredTextWidth = textDimensions.width;
        const measuredTextHeight = textDimensions.height;
        const horizontalPadding = Math.max(12, textOffsetX * 0.5);
        const verticalPadding = 16;

        // Convert offsets from Pixi space to viewport space
        const pixiToViewportScale = window.innerWidth / htmlOverlayManager.app.renderer.width;
        const offset1XViewport = offset1X * pixiToViewportScale;
        const offset1YViewport = offset1Y * pixiToViewportScale;
        const offset2XViewport = offset2X * pixiToViewportScale;
        const textOffsetXViewport = textOffsetX * pixiToViewportScale;

        const computeGeometry = (dirX: 'left' | 'right', dirY: 'up' | 'down') => {
            const signX = dirX === 'left' ? -1 : 1;
            const signY = dirY === 'up' ? -1 : 1;

            const line1LocalX = offset1XViewport * signX;
            const line1LocalY = offset1YViewport * signY;
            const line2LocalX = line1LocalX + (offset2XViewport * signX);
            const line2LocalY = line1LocalY; // offset2Y is always 0
            
            // Add text width offset for center alignment
            const textWidthOffset = (measuredTextWidth / 2) * signX;
            const textLocalX = line2LocalX + (textOffsetXViewport * signX) + textWidthOffset;
            const textLocalY = line2LocalY;

            const line1GlobalX = globalViewportX + line1LocalX;
            const line1GlobalY = globalViewportY + line1LocalY;
            const textCenterGlobalX = globalViewportX + textLocalX;
            const textCenterGlobalY = globalViewportY + textLocalY;

            // Always center aligned
            const anchorXValue = 0.5;
            const textLeftGlobal = textCenterGlobalX - (measuredTextWidth / 2);
            const textRightGlobal = textCenterGlobalX + (measuredTextWidth / 2);
            const halfTextHeight = measuredTextHeight * 0.5;
            const textTopGlobal = textCenterGlobalY - halfTextHeight;
            const textBottomGlobal = textCenterGlobalY + halfTextHeight;

            const topMost = Math.min(globalViewportY, line1GlobalY, textTopGlobal);
            const bottomMost = Math.max(globalViewportY, line1GlobalY, textBottomGlobal);

            return {
                signX,
                signY,
                line1LocalX,
                line1LocalY,
                line2LocalX,
                line2LocalY,
                textLocalX,
                textLocalY,
                anchorXValue,
                leftMargin: textLeftGlobal - horizontalPadding,
                rightMargin: window.innerWidth - (textRightGlobal + horizontalPadding),
                topMargin: topMost - verticalPadding,
                bottomMargin: window.innerHeight - (bottomMost + verticalPadding),
            };
        };

        const evaluateHorizontal = (geometry: ReturnType<typeof computeGeometry>) => Math.min(geometry.leftMargin, geometry.rightMargin);
        const evaluateVertical = (geometry: ReturnType<typeof computeGeometry>) => Math.min(geometry.topMargin, geometry.bottomMargin);

        let desiredDirectionX = directionX;
        let desiredDirectionY = directionY;

        let currentGeometry = computeGeometry(desiredDirectionX, desiredDirectionY);

        const oppositeDirectionX = desiredDirectionX === 'left' ? 'right' : 'left';
        const oppositeXGeometry = computeGeometry(oppositeDirectionX, desiredDirectionY);

        if (currentGeometry.leftMargin < 0 || currentGeometry.rightMargin < 0) {
            const currentScore = evaluateHorizontal(currentGeometry);
            const oppositeScore = evaluateHorizontal(oppositeXGeometry);
            if (oppositeScore > currentScore) {
                desiredDirectionX = oppositeDirectionX;
                currentGeometry = oppositeXGeometry;
            }
        }

        const oppositeDirectionY = desiredDirectionY === 'up' ? 'down' : 'up';
        const geometryWithOppositeY = computeGeometry(desiredDirectionX, oppositeDirectionY);

        if (currentGeometry.topMargin < 0 || currentGeometry.bottomMargin < 0) {
            const currentScore = evaluateVertical(currentGeometry);
            const oppositeScore = evaluateVertical(geometryWithOppositeY);
            if (oppositeScore > currentScore) {
                desiredDirectionY = oppositeDirectionY;
                currentGeometry = geometryWithOppositeY;
            }
        }

        if (desiredDirectionX !== directionX || desiredDirectionY !== directionY) {
            animateDirectionChange(desiredDirectionX, desiredDirectionY);
        }
    };

    const toggleVisibility = (visible: boolean, options: LinedLabelToggleOptions = {}) => {
        const {
            immediate = false,
            lineDuration = 0.35,
            textDuration = 0.25,
            stagger = 0.1,
        } = options;
        
        // Shorter durations for hide animation (half speed = 2x duration of the very fast version)
        const hideLineDuration = lineDuration * 0.7; // Slowed down to 70% of show duration
        const hideTextDuration = textDuration * 0.7;

        animationTimeline?.kill();

        if (immediate) {
            isCurrentlyVisible = visible;
            lineTrim.progress = visible ? 1 : 0;
            textElement.style.opacity = visible ? '1' : '0';
            linesSvg.style.display = visible ? 'block' : 'none';
            updateLinesPath();
            if (autoDirection && rendererWidth !== undefined && rendererHeight !== undefined) {
                const gp = (container as any).getGlobalPosition ? (container as any).getGlobalPosition() : { x: container.x, y: container.y };
                updateAutoDirection(gp.x, gp.y);
            }
            if (visible) {
                // Ensure any pending direction animation completes immediately
                const endState = computeGeometryForDirections(directionX, directionY);
                applyGeometryState(endState);
            }
            return;
        }

        if (visible === isCurrentlyVisible) {
            return;
        }

        isCurrentlyVisible = visible;

        if (visible) {
            linesSvg.style.display = 'block';
            
            // Animate from current progress to full
            const currentTextAlpha = parseFloat(textElement.style.opacity || '1');
            
            updateLinesPath();

            animationTimeline = gsap.timeline();
            
            // Animate path trim to full length
            const currentProgress = lineTrim.progress;
            const trimDuration = lineDuration * (1 - currentProgress);
            
            if (currentProgress < 1) {
                animationTimeline.to(lineTrim, {
                    duration: trimDuration,
                    progress: 1,
                    ease: 'power1.out',
                    onUpdate: () => {
                        updateLinesPath();
                        if (autoDirection && rendererWidth !== undefined && rendererHeight !== undefined) {
                            const gp = (container as any).getGlobalPosition ? (container as any).getGlobalPosition() : { x: container.x, y: container.y };
                            updateAutoDirection(gp.x, gp.y);
                        }
                    },
                });
            }
            
            // Fade in text if not already visible
            if (currentTextAlpha < 1) {
                const opacityTarget = { value: currentTextAlpha };
                animationTimeline.to(opacityTarget, {
                    duration: textDuration,
                    value: 1,
                    ease: 'power1.inOut',
                    onUpdate: () => {
                        textElement.style.opacity = opacityTarget.value.toString();
                    }
                }, '-=0.1');
            }
        } else {
            animationTimeline = gsap.timeline({
                onComplete: () => {
                    linesSvg.style.display = 'none';
                },
            });

            const currentTextAlpha = parseFloat(textElement.style.opacity || '1');
            
            // Fade out text if visible (shorter duration, linear)
            if (currentTextAlpha > 0) {
                const opacityTarget = { value: currentTextAlpha };
                animationTimeline.to(opacityTarget, {
                    duration: hideTextDuration * currentTextAlpha,
                    value: 0,
                    ease: 'none',
                    onUpdate: () => {
                        textElement.style.opacity = opacityTarget.value.toString();
                    }
                });
            }
            
            // Retract path (proportional to current progress)
            const currentProgress = lineTrim.progress;
            const trimDuration = hideLineDuration * currentProgress;
            
            if (currentProgress > 0) {
                animationTimeline.to(lineTrim, {
                    duration: trimDuration,
                    progress: 0,
                    ease: 'none',
                    onUpdate: () => {
                        updateLinesPath();
                        if (autoDirection && rendererWidth !== undefined && rendererHeight !== undefined) {
                            const gp = (container as any).getGlobalPosition ? (container as any).getGlobalPosition() : { x: container.x, y: container.y };
                            updateAutoDirection(gp.x, gp.y);
                        }
                    },
                }, currentTextAlpha > 0 ? '-=0.05' : '<');
            }
        }
    };

    const toggleDirection = (options: LinedLabelDirectionOptions = {}): boolean => {
        const { 
            directionX: newDirectionX, 
            directionY: newDirectionY,
            globalX: providedGlobalX,
            globalY: providedGlobalY,
            force = false
        } = options;
        
        console.log('📍 toggleDirection called:', {
            options,
            currentDirectionX: directionX,
            currentDirectionY: directionY,
            force
        });
        
        // Determine what the target directions would be
        const targetDirectionX = newDirectionX ?? directionX;
        const targetDirectionY = newDirectionY ?? directionY;
        
        console.log('📍 Target directions:', {
            targetDirectionX,
            targetDirectionY,
            currentDirectionX: directionX,
            currentDirectionY: directionY
        });
        
        // If no change, return true (success, no blocking)
        if (targetDirectionX === directionX && targetDirectionY === directionY) {
            console.log('📍 No change needed, returning true');
            return true;
        }
        
        // If forced, skip autoDirection checks
        if (force) {
            console.log('📍 Force flag set - skipping autoDirection constraints');
        }
        
        // If autoDirection is enabled and not forced, check if the new direction would be valid
        if (!force && autoDirection && rendererWidth !== undefined && rendererHeight !== undefined) {
            console.log('📍 Checking autoDirection constraints');
            // Use provided global position or fall back to container position
            const globalPixiX = providedGlobalX ?? container.x;
            const globalPixiY = providedGlobalY ?? container.y;
            
            // Convert to viewport coordinates for boundary checking
            const globalViewportX = (globalPixiX / htmlOverlayManager.app.renderer.width) * window.innerWidth;
            const globalViewportY = (globalPixiY / htmlOverlayManager.app.renderer.height) * window.innerHeight;
            
            // Get HTML text dimensions (in viewport pixels)
            const textDimensions = getTextDimensions();
            const measuredTextWidth = textDimensions.width;
            const measuredTextHeight = textDimensions.height;
            const horizontalPadding = Math.max(12, textOffsetX * 0.5);
            const verticalPadding = 16;
            
            // Convert offsets from Pixi space to viewport space
            const pixiToViewportScale = window.innerWidth / htmlOverlayManager.app.renderer.width;
            const offset1XViewport = offset1X * pixiToViewportScale;
            const offset1YViewport = offset1Y * pixiToViewportScale;
            const offset2XViewport = offset2X * pixiToViewportScale;
            const textOffsetXViewport = textOffsetX * pixiToViewportScale;
            
            console.log('📍 Container position and constraints:', {
                globalPixiX,
                globalPixiY,
                globalViewportX,
                globalViewportY,
                actualTextWidth: textElement.offsetWidth,
                actualTextHeight: textElement.offsetHeight,
                measuredTextWidth,
                measuredTextHeight,
                viewportWidth: window.innerWidth,
                viewportHeight: window.innerHeight
            });
            
            const computeGeometry = (dirX: 'left' | 'right', dirY: 'up' | 'down') => {
                const signX = dirX === 'left' ? -1 : 1;
                const signY = dirY === 'up' ? -1 : 1;
                
                const line1LocalX = offset1XViewport * signX;
                const line1LocalY = offset1YViewport * signY;
                const line2LocalX = line1LocalX + (offset2XViewport * signX);
                const line2LocalY = line1LocalY; // offset2Y is always 0
                
                // Add text width offset for center alignment
                const textWidthOffset = (measuredTextWidth / 2) * signX;
                const textLocalX = line2LocalX + (textOffsetXViewport * signX) + textWidthOffset;
                const textLocalY = line2LocalY;
                
                const line1GlobalX = globalViewportX + line1LocalX;
                const line1GlobalY = globalViewportY + line1LocalY;
                const textCenterGlobalX = globalViewportX + textLocalX;
                const textCenterGlobalY = globalViewportY + textLocalY;
                
                // Always center aligned
                const anchorXValue = 0.5;
                const textLeftGlobal = textCenterGlobalX - (measuredTextWidth / 2);
                const textRightGlobal = textCenterGlobalX + (measuredTextWidth / 2);
                const halfTextHeight = measuredTextHeight * 0.5;
                const textTopGlobal = textCenterGlobalY - halfTextHeight;
                const textBottomGlobal = textCenterGlobalY + halfTextHeight;
                
                const topMost = Math.min(globalViewportY, line1GlobalY, textTopGlobal);
                const bottomMost = Math.max(globalViewportY, line1GlobalY, textBottomGlobal);
                
                return {
                    leftMargin: textLeftGlobal - horizontalPadding,
                    rightMargin: window.innerWidth - (textRightGlobal + horizontalPadding),
                    topMargin: topMost - verticalPadding,
                    bottomMargin: window.innerHeight - (bottomMost + verticalPadding),
                };
            };
            
            // Check if new direction would be valid (not go off-screen)
            const newGeometry = computeGeometry(targetDirectionX, targetDirectionY);
            
            console.log('📍 New geometry margins:', newGeometry);
            
            // Check if the new direction would cause it to go off-screen
            const wouldGoOffScreen = 
                newGeometry.leftMargin < 0 || 
                newGeometry.rightMargin < 0 || 
                newGeometry.topMargin < 0 || 
                newGeometry.bottomMargin < 0;
            
            console.log('📍 Would go off-screen?', wouldGoOffScreen);
            
            if (wouldGoOffScreen) {
                // New direction would go off-screen, block the change
                console.log('📍 BLOCKED - would go off-screen');
                return false;
            }
        }
        
        // Apply the direction change
        console.log('📍 Applying direction change:', {
            from: { directionX, directionY },
            to: { targetDirectionX, targetDirectionY }
        });
        animateDirectionChange(targetDirectionX, targetDirectionY);

        console.log('📍 Direction change applied successfully');
        return true;
    };

    const destroy = () => {
        animationTimeline?.kill();
        lineGeometryTween?.kill();
        textElement.remove();
        linesSvg.remove();
        container.destroy();
    };

    return {
        container,
        textElement,
        updatePosition,
        updateText,
        updateAutoDirection,
        toggleVisibility,
        toggleDirection,
        destroy
    };
}

