import * as PIXI from 'pixi.js';
import { createTaggedContainer, createTaggedGraphics, type SceneContainer } from '../rt/rtPixiGraphic';
import { createText, type TextUtilityInstance, type TextUtilityConfig } from './textUtility';

export interface LinedLabelConfig {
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
    textConfig?: Partial<Omit<TextUtilityConfig, 'text' | 'x' | 'y' | 'name'>>;
}

export interface LinedLabelInstance {
    container: SceneContainer;
    textUtility: TextUtilityInstance;
    updatePosition: (x: number, y: number) => void;
    updateText: (newText: string) => void;
    updateAutoDirection: (labelGlobalX: number, labelGlobalY: number) => void;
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
        textConfig = {}
    } = config;

    // offset2Y is always 0 (horizontal line only)
    const offset2Y = 0;

    // Start with initial directions (auto-direction will adjust these dynamically)
    let directionX = initialDirectionX;
    let directionY = initialDirectionY;

    // Create overlay container for the entire component
    const container = createTaggedContainer('overlay');

    // Convert directions to signed multipliers
    const signX = directionX === 'left' ? -1 : 1;
    const signY = directionY === 'up' ? -1 : 1;

    // Create graphics for the lines
    const lineGraphics = createTaggedGraphics('overlay');
    
    // Calculate line endpoints with direction applied
    const line1EndX = offset1X * signX;
    const line1EndY = offset1Y * signY;
    const line2EndX = line1EndX + (offset2X * signX);
    const line2EndY = line1EndY + (offset2Y * signY);  // offset2Y is always 0
    
    // Draw first line: from origin to first offset
    lineGraphics.lineStyle(lineWidth, lineColor, lineAlpha);
    lineGraphics.moveTo(0, 0);
    lineGraphics.lineTo(line1EndX, line1EndY);
    
    // Draw second line: from first endpoint to second offset
    lineGraphics.lineTo(line2EndX, line2EndY);
    
    // Add line graphics to container
    container.addChild(lineGraphics);

    // Determine text alignment based on horizontal direction
    // Text on left → right aligned (1.0), text on right → left aligned (0.0)
    const textAnchorX = directionX === 'left' ? 1.0 : 0.0;
    const textAlign = directionX === 'left' ? 'right' : 'left';
    
    // Calculate text position with offset applied
    const textX = line2EndX + (textOffsetX * signX);
    
    // Create text at the end of the line with offset
    const textUtility = createText({
        text,
        fontSize: 16,
        fontFamily: 'IBMPlexMono-Regular-smallsubset, monospace',
        fill: lineColor,
        ...textConfig,
        // These values should not be overridden
        x: textX,
        y: line2EndY,
        anchorX: textAnchorX, // Align based on direction (left=1.0, right=0.0)
        anchorY: 0.5, // Center vertically
        align: textAlign, // Text alignment within box
        name: 'overlay' // Ensure it's tagged for overlay
    });

    // Add text to container
    container.addChild(textUtility.container);

    // Position the entire container
    container.x = x;
    container.y = y;

    // Update methods
    const updatePosition = (newX: number, newY: number) => {
        container.x = newX;
        container.y = newY;
    };

    const updateText = (newText: string) => {
        textUtility.updateText(newText);
    };

    const updateAutoDirection = (labelGlobalX: number, labelGlobalY: number) => {
        if (!autoDirection || rendererWidth === undefined || rendererHeight === undefined) {
            // Just update position if auto-direction is disabled
            updatePosition(container.x, container.y);
            return;
        }

        const globalX = labelGlobalX;
        const globalY = labelGlobalY;

        const measuredTextWidth = Math.max(textUtility.textObject.width, text.length * 8);
        const measuredTextHeight = Math.max(textUtility.textObject.height, textUtility.textObject.height > 0 ? textUtility.textObject.height : 20);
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
            directionX = desiredDirectionX;
            directionY = desiredDirectionY;

            lineGraphics.clear();
            lineGraphics.lineStyle(lineWidth, lineColor, lineAlpha);
            lineGraphics.moveTo(0, 0);
            lineGraphics.lineTo(currentGeometry.line1LocalX, currentGeometry.line1LocalY);
            lineGraphics.lineTo(currentGeometry.line2LocalX, currentGeometry.line2LocalY);

            textUtility.updatePosition(currentGeometry.textLocalX, currentGeometry.textLocalY);
            textUtility.updateStyle({
                anchorX: currentGeometry.anchorXValue,
                align: (currentGeometry.anchorXValue === 1 ? 'right' : 'left')
            });
        }
    };

    const destroy = () => {
        textUtility.destroy();
        lineGraphics.destroy();
        container.destroy();
    };

    return {
        container,
        textUtility,
        updatePosition,
        updateText,
        updateAutoDirection,
        destroy
    };
}

