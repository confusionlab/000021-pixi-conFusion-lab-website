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
    tint?: number;
    alpha?: number;
    visible?: boolean;
    // For bitmap fonts
    fontName?: string;
    useBitmapFont?: boolean;
    // Name for rendering passes (used by the tagging system)
    name?: 'main' | 'shading' | 'blurMap' | 'overlay';
}

export interface TextUtilityInstance {
    container: SceneContainer;
    textObject: PIXI.Text | PIXI.BitmapText;
    updateText: (newText: string) => void;
    updatePosition: (x: number, y: number) => void;
    updateStyle: (style: Partial<TextUtilityConfig>) => void;
    destroy: () => void;
}

/**
 * Creates a reusable text utility component
 * @param config - Configuration for the text
 * @returns TextUtilityInstance with container and control methods
 */
export function createTextUtility(config: TextUtilityConfig): TextUtilityInstance {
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
        tint = 0xffffff,
        alpha = 1,
        visible = true,
        fontName,
        useBitmapFont = false,
        name: _name // Exclude from destructuring since we already used it
    } = config;

    let textObject: PIXI.Text | PIXI.BitmapText;

    // Create text object based on type
    if (useBitmapFont && fontName) {
        // Check if bitmap font is available
        if (PIXI.BitmapFont.available[fontName]) {
            textObject = new PIXI.BitmapText(text, {
                fontName,
                fontSize,
                tint,
            });
        } else {
            console.warn(`🔤 Bitmap font "${fontName}" not available, falling back to regular text`);
            // Filter out undefined values for regular text
            const textStyle: Partial<PIXI.ITextStyle> = {
                fontFamily,
                fontSize,
                fill,
                fontWeight,
                align,
            };
            if (stroke !== undefined) textStyle.stroke = stroke;
            if (strokeThickness !== undefined) textStyle.strokeThickness = strokeThickness;
            
            textObject = new PIXI.Text(text, textStyle);
        }
    } else {
        // Filter out undefined values for regular text
        const textStyle: Partial<PIXI.ITextStyle> = {
            fontFamily,
            fontSize,
            fill,
            fontWeight,
            align,
        };
        if (stroke !== undefined) textStyle.stroke = stroke;
        if (strokeThickness !== undefined) textStyle.strokeThickness = strokeThickness;
        
        textObject = new PIXI.Text(text, textStyle);
    }

    // Set properties
    textObject.x = x;
    textObject.y = y;
    textObject.alpha = alpha;
    textObject.visible = visible;
    
    // Set tint - only for BitmapText or if tint is defined
    if (tint !== undefined) {
        if (textObject instanceof PIXI.BitmapText) {
            textObject.tint = tint;
        } else if (textObject instanceof PIXI.Text) {
            // For regular Text, we can set tint but it might not work as expected
            (textObject as any).tint = tint;
        }
    }
    
    (textObject as any).name = name;

    // Set anchor for regular Text objects
    if (textObject instanceof PIXI.Text) {
        textObject.anchor.set(anchorX, anchorY);
    } else if (textObject instanceof PIXI.BitmapText && textObject.anchor) {
        textObject.anchor.set(anchorX, anchorY);
    }

    // Add to container
    container.addChild(textObject);

    // Update methods
    const updateText = (newText: string) => {
        textObject.text = newText;
    };

    const updatePosition = (newX: number, newY: number) => {
        textObject.x = newX;
        textObject.y = newY;
    };

    const updateStyle = (style: Partial<TextUtilityConfig>) => {
        if (style.fontSize !== undefined) {
            if (textObject instanceof PIXI.BitmapText) {
                (textObject as PIXI.BitmapText).fontSize = style.fontSize;
            } else {
                (textObject as PIXI.Text).style.fontSize = style.fontSize;
            }
        }
        
        if (style.fontFamily !== undefined && textObject instanceof PIXI.Text) {
            (textObject as PIXI.Text).style.fontFamily = style.fontFamily;
        }
        
        if (style.fill !== undefined && textObject instanceof PIXI.Text) {
            (textObject as PIXI.Text).style.fill = style.fill as any;
        }
        
        if (style.stroke !== undefined && textObject instanceof PIXI.Text) {
            (textObject as PIXI.Text).style.stroke = style.stroke as any;
        }
        
        if (style.strokeThickness !== undefined && textObject instanceof PIXI.Text) {
            (textObject as PIXI.Text).style.strokeThickness = style.strokeThickness;
        }
        
        if (style.fontWeight !== undefined && textObject instanceof PIXI.Text) {
            (textObject as PIXI.Text).style.fontWeight = style.fontWeight as PIXI.TextStyleFontWeight;
        }
        
        if (style.align !== undefined && textObject instanceof PIXI.Text) {
            (textObject as PIXI.Text).style.align = style.align;
        }
        
        if (style.tint !== undefined) {
            textObject.tint = style.tint;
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

/**
 * Creates a text utility with bitmap font support and async font loading
 * @param config - Configuration for the text (includes optional name for rendering passes)
 * @param fontPath - Optional path to font file for loading
 * @returns Promise that resolves to TextUtilityInstance
 */
export async function createTextUtilityWithFont(
    config: TextUtilityConfig, 
    fontPath?: string
): Promise<TextUtilityInstance> {
    const { useBitmapFont, fontName } = config;
    
    // If using bitmap font and font path provided, load the font first
    if (useBitmapFont && fontName && fontPath) {
        try {
            await PIXI.Assets.load(fontPath);
            console.log(`🔤 Font loaded successfully: ${fontName}`);
        } catch (error) {
            console.error(`🔤 Failed to load font from ${fontPath}:`, error);
            // Continue with fallback
        }
    }
    
    return createTextUtility(config);
}
