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
    // Direction controls
    directionX?: 'left' | 'right';  // Horizontal direction for both lines
    directionY?: 'up' | 'down';     // Vertical direction for first line
    textConfig?: Partial<Omit<TextUtilityConfig, 'text' | 'x' | 'y' | 'name'>>;
}

export interface LinedLabelInstance {
    container: SceneContainer;
    textUtility: TextUtilityInstance;
    updatePosition: (x: number, y: number) => void;
    updateText: (newText: string) => void;
    destroy: () => void;
}

/**
 * Creates a lined label component with two connected lines and text
 * Line 1: from origin to (offset1X, offset1Y) in specified directions
 * Line 2: from line1 end, horizontal only (offset2X, 0) in directionX
 * Offsets are always positive values; directions control the sign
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
        directionX = 'left',
        directionY = 'up',
        textConfig = {}
    } = config;

    // offset2Y is always 0 (horizontal line only)
    const offset2Y = 0;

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
        destroy
    };
}

