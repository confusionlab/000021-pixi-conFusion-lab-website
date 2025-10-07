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
 * Lines go from point -> offset(-50,-50) -> offset(-50,0)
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
        textConfig = {}
    } = config;

    // Create overlay container for the entire component
    const container = createTaggedContainer('overlay');

    // Create graphics for the lines
    const lineGraphics = createTaggedGraphics('overlay');
    
    // Draw first line: from origin to (-50, -50)
    lineGraphics.lineStyle(lineWidth, lineColor, lineAlpha);
    lineGraphics.moveTo(0, 0);
    lineGraphics.lineTo(-50, -50);
    
    // Draw second line: from (-50, -50) to (-100, -50)
    lineGraphics.lineTo(-100, -50);
    
    // Add line graphics to container
    container.addChild(lineGraphics);

    // Create text at the end of the line
    const textUtility = createText({
        text,
        x: -100,
        y: -50,
        anchorX: 1.0, // Right align to the end of the line
        anchorY: 0.5, // Center vertically
        fill: lineColor,
        fontSize: 16,
        fontFamily: 'IBMPlexMono-Regular-smallsubset, monospace',
        ...textConfig,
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

