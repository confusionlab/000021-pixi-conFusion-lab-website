import { gsap } from 'gsap';
import { createTaggedContainer, createTaggedGraphics, type SceneContainer } from '../rt/rtPixiGraphic';
import type { HtmlOverlayManagerContext } from '../pipeline/htmlOverlayManager';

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

    // Track current text alignment (needed for BitmapText compatibility)
    let currentTextAlign: 'left' | 'right' = initialDirectionX === 'left' ? 'right' : 'left';

    // Create overlay container for the entire component
    const container = createTaggedContainer('overlay');

    // Convert directions to signed multipliers
    const signX = directionX === 'left' ? -1 : 1;
    const signY = directionY === 'up' ? -1 : 1;

    // Create graphics for the lines
    const lineGraphics = createTaggedGraphics('overlay');
    
    // Calculate line endpoints with direction applied
    let line1EndX = offset1X * signX;
    let line1EndY = offset1Y * signY;
    let line2EndX = line1EndX + (offset2X * signX);
    let line2EndY = line1EndY + (offset2Y * signY);  // offset2Y is always 0

    // Trim progress values (0..1) represent how much of each segment is visible.
    // These are independent from the target geometry so they can animate concurrently.
    const lineTrim = {
        first: 1,
        second: 1,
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
        align: 'left' | 'right';
    };

    const renderLines = () => {
        lineGraphics.clear();

        if (lineTrim.first <= 0 && lineTrim.second <= 0) {
            if (isCurrentlyVisible) {
                // Draw a point at origin to keep graphics valid when visible but no length
                lineGraphics.lineStyle(lineWidth, lineColor, lineAlpha);
                lineGraphics.moveTo(0, 0);
                lineGraphics.lineTo(0, 0);
            }
            return;
        }

        lineGraphics.lineStyle(lineWidth, lineColor, lineAlpha);
        lineGraphics.moveTo(0, 0);

        if (lineTrim.first > 0) {
            const clampedFirst = Math.min(Math.max(lineTrim.first, 0), 1);
            const firstX = line1EndX * clampedFirst;
            const firstY = line1EndY * clampedFirst;
            lineGraphics.lineTo(firstX, firstY);

            if (lineTrim.second > 0) {
                const clampedSecond = Math.min(Math.max(lineTrim.second, 0), 1);
                const secondX = line1EndX + (line2EndX - line1EndX) * clampedSecond;
                const secondY = line1EndY + (line2EndY - line1EndY) * clampedSecond;
                lineGraphics.lineTo(secondX, secondY);
            }
        } else {
            lineGraphics.lineTo(0, 0);
        }
    };
    
    // Add line graphics to container
    container.addChild(lineGraphics);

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
    
    // Set initial text alignment based on direction
    const textAlign = directionX === 'left' ? 'right' : 'left';
    textElement.style.textAlign = textAlign;
    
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
    
    // Calculate text position with offset applied
    let textLocalX = line2EndX + (textOffsetX * signX);
    let textLocalY = line2EndY;
    
    // Function to update HTML text position and alignment
    const updateTextPosition = () => {
        const viewportPos = localToViewport(textLocalX, textLocalY);
        const dimensions = getTextDimensions();
        
        // Adjust position based on text alignment (anchor simulation)
        let adjustedX = viewportPos.x;
        let adjustedY = viewportPos.y;
        
        // Horizontal alignment (simulate anchorX)
        if (directionX === 'left') {
            // Text on left, anchor right (text extends left from point)
            adjustedX = viewportPos.x - dimensions.width;
        }
        // For 'right', anchor left (text extends right from point) - no adjustment needed
        
        // Vertical alignment (simulate anchorY 0.5 - center)
        adjustedY = viewportPos.y - (dimensions.height / 2);
        
        textElement.style.left = `${adjustedX}px`;
        textElement.style.top = `${adjustedY}px`;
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
        // Update HTML text position when container moves
        updateTextPosition();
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
        const textX = newLine2EndX + (textOffsetX * signX);

        return {
            line1EndX: newLine1EndX,
            line1EndY: newLine1EndY,
            line2EndX: newLine2EndX,
            line2EndY: newLine2EndY,
            textX,
            textY: newLine2EndY,
            anchorX: dirX === 'left' ? 1.0 : 0.0,
            align: dirX === 'left' ? 'right' : 'left'
        };
    };

    const applyGeometryState = (state: GeometryState) => {
        line1EndX = state.line1EndX;
        line1EndY = state.line1EndY;
        line2EndX = state.line2EndX;
        line2EndY = state.line2EndY;
        textLocalX = state.textX;
        textLocalY = state.textY;
        renderLines();
        
        // Update HTML text alignment
        textElement.style.textAlign = state.align;
        currentTextAlign = state.align;
        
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
            anchorX: directionX === 'left' ? 1.0 : 0.0,
            align: currentTextAlign,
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
                // Update geometry values that renderLines() will use
                line1EndX = tweenTarget.line1EndX;
                line1EndY = tweenTarget.line1EndY;
                line2EndX = tweenTarget.line2EndX;
                line2EndY = tweenTarget.line2EndY;
                textLocalX = tweenTarget.textX;
                textLocalY = tweenTarget.textY;
                
                // Update HTML text alignment
                textElement.style.textAlign = tweenTarget.align;
                
                // Update HTML text position
                updateTextPosition();
                
                // Render with updated geometry - this can run concurrently with visibility animation
                renderLines();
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
        const newAlign = dirX === 'left' ? 'right' : 'left';
        textElement.style.textAlign = newAlign;
        currentTextAlign = newAlign;
    };

    updateLineGeometry();

    const updateAutoDirection = (labelGlobalX: number, labelGlobalY: number) => {
        if (!autoDirection || rendererWidth === undefined || rendererHeight === undefined) {
            // Just update position if auto-direction is disabled
            updatePosition(container.x, container.y);
            return;
        }

        const globalX = labelGlobalX;
        const globalY = labelGlobalY;

        // Get HTML text dimensions
        const textDimensions = getTextDimensions();
        const measuredTextWidth = textDimensions.width;
        const measuredTextHeight = textDimensions.height;
        const horizontalPadding = Math.max(12, textOffsetX * 0.5);
        const verticalPadding = 16;

        const computeGeometry = (dirX: 'left' | 'right', dirY: 'up' | 'down') => {
            const signX = dirX === 'left' ? -1 : 1;
            const signY = dirY === 'up' ? -1 : 1;

            const line1LocalX = offset1X * signX;
            const line1LocalY = offset1Y * signY;
            const line2LocalX = line1LocalX + (offset2X * signX);
            const line2LocalY = line1LocalY + (offset2Y * signY);
            const textLocalX = line2LocalX + (textOffsetX * signX);
            const textLocalY = line2LocalY;

            const line1GlobalX = globalX + line1LocalX;
            const line1GlobalY = globalY + line1LocalY;
            const textCenterGlobalX = globalX + textLocalX;
            const textCenterGlobalY = globalY + textLocalY;

            const anchorXValue = dirX === 'left' ? 1.0 : 0.0;
            const textLeftGlobal = anchorXValue === 1 ? (textCenterGlobalX - measuredTextWidth) : textCenterGlobalX;
            const textRightGlobal = anchorXValue === 1 ? textCenterGlobalX : (textCenterGlobalX + measuredTextWidth);
            const halfTextHeight = measuredTextHeight * 0.5;
            const textTopGlobal = textCenterGlobalY - halfTextHeight;
            const textBottomGlobal = textCenterGlobalY + halfTextHeight;

            const topMost = Math.min(globalY, line1GlobalY, textTopGlobal);
            const bottomMost = Math.max(globalY, line1GlobalY, textBottomGlobal);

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
                rightMargin: rendererWidth - (textRightGlobal + horizontalPadding),
                topMargin: topMost - verticalPadding,
                bottomMargin: rendererHeight - (bottomMost + verticalPadding),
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
        
        // Much shorter durations for hide animation
        const hideLineDuration = lineDuration * 0.35; // 65% shorter (very fast)
        const hideTextDuration = textDuration * 0.35;

        animationTimeline?.kill();

        if (immediate) {
            isCurrentlyVisible = visible;
            lineTrim.first = visible ? 1 : 0;
            lineTrim.second = visible ? 1 : 0;
            textElement.style.opacity = visible ? '1' : '0';
            lineGraphics.alpha = visible ? 1 : 0;
            lineGraphics.visible = visible;
            renderLines();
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
            lineGraphics.visible = true;
            lineGraphics.alpha = 1;
            
            // Don't reset lineTrim - animate from current state for smooth interruption
            // Only set initial alpha for text
            const currentTextAlpha = parseFloat(textElement.style.opacity || '1');
            
            renderLines();

            animationTimeline = gsap.timeline();
            
            // Animate first line to full length (from wherever it currently is)
            const firstLineDuration = lineDuration * (1 - lineTrim.first);
            if (lineTrim.first < 1) {
                animationTimeline.to(lineTrim, {
                    duration: firstLineDuration,
                    first: 1,
                    ease: 'power1.in',
                    onUpdate: () => {
                        renderLines();
                        if (autoDirection && rendererWidth !== undefined && rendererHeight !== undefined) {
                            const gp = (container as any).getGlobalPosition ? (container as any).getGlobalPosition() : { x: container.x, y: container.y };
                            updateAutoDirection(gp.x, gp.y);
                        }
                    },
                });
            }
            
            // Animate second line to full length
            const secondLineDuration = lineDuration * (1 - lineTrim.second);
            if (lineTrim.second < 1) {
                animationTimeline.to(lineTrim, {
                    duration: secondLineDuration,
                    second: 1,
                    ease: 'power1.out',
                    onUpdate: () => {
                        renderLines();
                        if (autoDirection && rendererWidth !== undefined && rendererHeight !== undefined) {
                            const gp = (container as any).getGlobalPosition ? (container as any).getGlobalPosition() : { x: container.x, y: container.y };
                            updateAutoDirection(gp.x, gp.y);
                        }
                    },
                }, lineTrim.first >= 1 ? '<' : '>'); // Start immediately if first is done, otherwise after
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
                    lineGraphics.visible = false;
                },
            });

            const currentTextAlpha = parseFloat(textElement.style.opacity || '1');
            
            // Fade out text if visible (shorter duration, linear)
            if (currentTextAlpha > 0) {
                const opacityTarget = { value: currentTextAlpha };
                animationTimeline.to(opacityTarget, {
                    duration: hideTextDuration * currentTextAlpha,
                    value: 0,
                    ease: 'none', // Linear fade out
                    onUpdate: () => {
                        textElement.style.opacity = opacityTarget.value.toString();
                    }
                });
            }
            
            // Retract second line (proportional to current progress, shorter, linear)
            const secondLineDuration = hideLineDuration * lineTrim.second;
            if (lineTrim.second > 0) {
                animationTimeline.to(lineTrim, {
                    duration: secondLineDuration,
                    second: 0,
                    ease: 'none', // Linear retraction (constant speed)
                    onUpdate: () => {
                        renderLines();
                        if (autoDirection && rendererWidth !== undefined && rendererHeight !== undefined) {
                            const gp = (container as any).getGlobalPosition ? (container as any).getGlobalPosition() : { x: container.x, y: container.y };
                            updateAutoDirection(gp.x, gp.y);
                        }
                    },
                }, currentTextAlpha > 0 ? '-=0.05' : '<'); // Reduced overlap
            }
            
            // Retract first line (proportional to current progress, shorter, linear)
            const firstLineDuration = hideLineDuration * lineTrim.first;
            if (lineTrim.first > 0) {
                animationTimeline.to(lineTrim, {
                    duration: firstLineDuration,
                    first: 0,
                    ease: 'none', // Linear retraction (constant speed)
                    onUpdate: () => {
                        renderLines();
                        if (autoDirection && rendererWidth !== undefined && rendererHeight !== undefined) {
                            const gp = (container as any).getGlobalPosition ? (container as any).getGlobalPosition() : { x: container.x, y: container.y };
                            updateAutoDirection(gp.x, gp.y);
                        }
                    },
                }, '>');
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
            const globalX = providedGlobalX ?? container.x;
            const globalY = providedGlobalY ?? container.y;
            
            // Get HTML text dimensions
            const textDimensions = getTextDimensions();
            const measuredTextWidth = textDimensions.width;
            const measuredTextHeight = textDimensions.height;
            const horizontalPadding = Math.max(12, textOffsetX * 0.5);
            const verticalPadding = 16;
            
            console.log('📍 Container position and constraints:', {
                globalX,
                globalY,
                actualTextWidth: textElement.offsetWidth,
                actualTextHeight: textElement.offsetHeight,
                measuredTextWidth,
                measuredTextHeight,
                rendererWidth,
                rendererHeight
            });
            
            const computeGeometry = (dirX: 'left' | 'right', dirY: 'up' | 'down') => {
                const signX = dirX === 'left' ? -1 : 1;
                const signY = dirY === 'up' ? -1 : 1;
                
                const line1LocalX = offset1X * signX;
                const line1LocalY = offset1Y * signY;
                const line2LocalX = line1LocalX + (offset2X * signX);
                const line2LocalY = line1LocalY + (offset2Y * signY);
                const textLocalX = line2LocalX + (textOffsetX * signX);
                const textLocalY = line2LocalY;
                
                const line1GlobalX = globalX + line1LocalX;
                const line1GlobalY = globalY + line1LocalY;
                const textCenterGlobalX = globalX + textLocalX;
                const textCenterGlobalY = globalY + textLocalY;
                
                const anchorXValue = dirX === 'left' ? 1.0 : 0.0;
                const textLeftGlobal = anchorXValue === 1 ? (textCenterGlobalX - measuredTextWidth) : textCenterGlobalX;
                const textRightGlobal = anchorXValue === 1 ? textCenterGlobalX : (textCenterGlobalX + measuredTextWidth);
                const halfTextHeight = measuredTextHeight * 0.5;
                const textTopGlobal = textCenterGlobalY - halfTextHeight;
                const textBottomGlobal = textCenterGlobalY + halfTextHeight;
                
                const topMost = Math.min(globalY, line1GlobalY, textTopGlobal);
                const bottomMost = Math.max(globalY, line1GlobalY, textBottomGlobal);
                
                return {
                    leftMargin: textLeftGlobal - horizontalPadding,
                    rightMargin: rendererWidth - (textRightGlobal + horizontalPadding),
                    topMargin: topMost - verticalPadding,
                    bottomMargin: rendererHeight - (bottomMost + verticalPadding),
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
        lineGraphics.destroy();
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

