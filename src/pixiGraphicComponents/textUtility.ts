import * as PIXI from 'pixi.js';
import { createTaggedContainer, type SceneContainer } from '../rt/rtPixiGraphic';

export interface TextUtilityConfig {
    text: string;
    fontSize?: number;
    fontFamily?: string;
    fill?: number | string | string[];
    stroke?: number | string;
    strokeThickness?: number;
    fontWeight?: 'normal' | 'bold' | 'bolder' | 'lighter' | '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900';
    align?: 'left' | 'center' | 'right';
    anchorX?: number;
    anchorY?: number;
    x?: number;
    y?: number;
    alpha?: number;
    visible?: boolean;
    // Name for rendering passes (used by the tagging system)
    name?: 'main' | 'shading' | 'blurMap' | 'overlay';
}

export interface TextUtilityInstance {
    container: SceneContainer;
    textObject: PIXI.Text;
    updateText: (newText: string) => void;
    updatePosition: (x: number, y: number) => void;
    updateStyle: (style: Partial<TextUtilityConfig>) => void;
    destroy: () => void;
}

/**
 * Creates a reusable text component
 * @param config - Configuration for the text
 * @returns TextUtilityInstance with container and control methods
 */
export function createText(config: TextUtilityConfig): TextUtilityInstance {
    const name = config.name || 'overlay'; // Default to 'overlay' name
    const container = createTaggedContainer(name);
    
    const {
        text,
        fontSize = 32,
        fontFamily = 'Arial, sans-serif',
        fill = 0xffffff,
        stroke,
        strokeThickness = 0,
        fontWeight = 'normal',
        align = 'center',
        anchorX = 0.5,
        anchorY = 0.5,
        x = 0,
        y = 0,
        alpha = 1,
        visible = true,
        name: _name // Exclude from destructuring since we already used it
    } = config;

    // Create regular PIXI.Text object with optimized settings for sharp rendering
    const textStyle: Partial<PIXI.ITextStyle> = {
        fontFamily,
        fontSize,
        fill,
        fontWeight,
        align,
        // Optimize for sharp text rendering
        letterSpacing: 0,
        lineJoin: 'round',
        miterLimit: 2,
    };
    if (stroke !== undefined) textStyle.stroke = stroke;
    if (strokeThickness !== undefined) textStyle.strokeThickness = strokeThickness;
    
    const textObject = new PIXI.Text(text, textStyle);
    
    // Set resolution to 2x device pixel ratio for extra sharp text on all displays
    // This ensures text is rendered at higher resolution than the canvas itself
    textObject.resolution = Math.max(2, (window.devicePixelRatio || 1) * 2);

    // Round positions to whole pixels to avoid subpixel blurring
    const roundedX = Math.round(x);
    const roundedY = Math.round(y);

    // Set properties
    textObject.x = roundedX;
    textObject.y = roundedY;
    textObject.alpha = alpha;
    textObject.visible = visible;
    (textObject as any).name = name;

    // Set anchor
    textObject.anchor.set(anchorX, anchorY);

    // Add to container
    container.addChild(textObject);

    // Update methods
    const updateText = (newText: string) => {
        textObject.text = newText;
    };

    const updatePosition = (newX: number, newY: number) => {
        // Round positions to whole pixels to avoid subpixel blurring
        textObject.x = Math.round(newX);
        textObject.y = Math.round(newY);
    };

    const updateStyle = (style: Partial<TextUtilityConfig>) => {
        if (style.fontSize !== undefined) {
            textObject.style.fontSize = style.fontSize;
        }
        
        if (style.fontFamily !== undefined) {
            textObject.style.fontFamily = style.fontFamily;
        }
        
        if (style.fill !== undefined) {
            textObject.style.fill = style.fill as any;
        }
        
        if (style.stroke !== undefined) {
            textObject.style.stroke = style.stroke as any;
        }
        
        if (style.strokeThickness !== undefined) {
            textObject.style.strokeThickness = style.strokeThickness;
        }
        
        if (style.fontWeight !== undefined) {
            textObject.style.fontWeight = style.fontWeight as PIXI.TextStyleFontWeight;
        }
        
        if (style.align !== undefined) {
            textObject.style.align = style.align;
        }
        
        if (style.anchorX !== undefined || style.anchorY !== undefined) {
            const newAnchorX = style.anchorX !== undefined ? style.anchorX : textObject.anchor.x;
            const newAnchorY = style.anchorY !== undefined ? style.anchorY : textObject.anchor.y;
            textObject.anchor.set(newAnchorX, newAnchorY);
        }
        
        if (style.alpha !== undefined) {
            textObject.alpha = style.alpha;
        }
        
        if (style.visible !== undefined) {
            textObject.visible = style.visible;
        }
    };

    const destroy = () => {
        container.removeChild(textObject);
        textObject.destroy();
        container.destroy();
    };

    return {
        container,
        textObject,
        updateText,
        updatePosition,
        updateStyle,
        destroy
    };
}

