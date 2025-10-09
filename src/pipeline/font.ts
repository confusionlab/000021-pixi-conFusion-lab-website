/**
 * Font Management System
 * 
 * Centralized font loading, caching, and management for the application.
 * Provides a single source of truth for all font-related operations.
 * 
 * Features:
 * - Preloads all required fonts at startup
 * - Provides font availability checking
 * - Manages font fallbacks
 * - Exports font constants and utilities
 * 
 * Usage:
 * ```typescript
 * import { FontManager } from './font';
 * 
 * // Check if fonts are loaded
 * if (FontManager.isLoaded()) {
 *     // Create text with confidence
 * }
 * 
 * // Get font info
 * console.log(FontManager.getStatus());
 * ```
 */

import * as PIXI from 'pixi.js';
import { getAssetUrl } from './assetUrl';

// Font configuration constants
export const FONT_CONFIG = {
    // Primary bitmap font (high performance)
    PRIMARY: {
        name: 'IBMPlexMono-Regular',
        xmlFile: 'IBMPlexMono-Regular-20px.xml',
        pngFile: 'IBMPlexMono-Regular-20px.png',
        baseSize: 20,
        fallbackFamily: 'IBMPlexMono-Regular-smallsubset, monospace'
    },
    
    // Legacy font (for compatibility)
    LEGACY: {
        name: 'IBMPlexMono-Regular-Subset',
        xmlFile: 'IBMPlexMono-Regular-Subset.xml',
        pngFile: 'IBMPlexMono-Regular-Subset.png',
        baseSize: 72,
        fallbackFamily: 'IBMPlexMono-Regular-smallsubset, monospace'
    }
} as const;

// Font loading state
interface FontLoadingState {
    isLoaded: boolean;
    isLoading: boolean;
    loadPromise: Promise<void> | null;
    error: string | null;
    availableFonts: string[];
}

class FontManagerClass {
    private state: FontLoadingState = {
        isLoaded: false,
        isLoading: false,
        loadPromise: null,
        error: null,
        availableFonts: []
    };

    /**
     * Preload all required fonts
     * Should be called during engine initialization
     */
    async preloadFonts(): Promise<void> {
        if (this.state.isLoaded) return;
        if (this.state.loadPromise) return this.state.loadPromise;

        this.state.isLoading = true;
        this.state.error = null;

        this.state.loadPromise = this._loadPrimaryFont();

        try {
            await this.state.loadPromise;
            this.state.isLoaded = true;
            this.state.isLoading = false;
            this.state.availableFonts = Object.keys(PIXI.BitmapFont.available);
            console.log('✅ All fonts loaded successfully:', this.state.availableFonts);
        } catch (error) {
            this.state.error = error instanceof Error ? error.message : 'Unknown error';
            this.state.isLoading = false;
            console.error('❌ Font loading failed:', this.state.error);
            throw error;
        }
    }

    /**
     * Load the primary bitmap font
     */
    private async _loadPrimaryFont(): Promise<void> {
        const fontConfig = FONT_CONFIG.PRIMARY;
        
        // Check if already loaded
        if (PIXI.BitmapFont.available[fontConfig.name]) {
            console.log(`✅ Font ${fontConfig.name} already loaded`);
            return;
        }

        try {
            const fontUrl = getAssetUrl(`fonts/ibm/${fontConfig.xmlFile}`);
            console.log(`⏳ Loading font: ${fontConfig.name} from ${fontUrl}`);
            
            await PIXI.Assets.load(fontUrl);
            
            // Verify font was loaded
            if (!PIXI.BitmapFont.available[fontConfig.name]) {
                throw new Error(`Font ${fontConfig.name} failed to register after loading`);
            }
            
            console.log(`✅ Font ${fontConfig.name} loaded and registered`);
        } catch (error) {
            console.error(`❌ Failed to load font ${fontConfig.name}:`, error);
            throw error;
        }
    }

    /**
     * Check if fonts are loaded and ready to use
     */
    isLoaded(): boolean {
        return this.state.isLoaded && PIXI.BitmapFont.available[FONT_CONFIG.PRIMARY.name] !== undefined;
    }

    /**
     * Check if fonts are currently loading
     */
    isLoading(): boolean {
        return this.state.isLoading;
    }

    /**
     * Get detailed font status information
     */
    getStatus() {
        return {
            isLoaded: this.isLoaded(),
            isLoading: this.state.isLoading,
            error: this.state.error,
            availableFonts: Object.keys(PIXI.BitmapFont.available),
            primaryFontAvailable: PIXI.BitmapFont.available[FONT_CONFIG.PRIMARY.name] !== undefined,
            legacyFontAvailable: PIXI.BitmapFont.available[FONT_CONFIG.LEGACY.name] !== undefined
        };
    }

    /**
     * Get the primary font name for text creation
     */
    getPrimaryFontName(): string {
        return FONT_CONFIG.PRIMARY.name;
    }

    /**
     * Get the primary font base size
     */
    getPrimaryFontBaseSize(): number {
        return FONT_CONFIG.PRIMARY.baseSize;
    }

    /**
     * Get fallback font family for regular PIXI.Text
     */
    getFallbackFontFamily(): string {
        return FONT_CONFIG.PRIMARY.fallbackFamily;
    }

    /**
     * Calculate scale factor for desired font size
     * @param desiredSize - The desired font size in pixels
     * @returns Scale factor to apply to the bitmap text
     */
    calculateScale(desiredSize: number): number {
        return desiredSize / FONT_CONFIG.PRIMARY.baseSize;
    }

    /**
     * Get recommended font size for different UI elements
     */
    getRecommendedSizes() {
        return {
            small: 14,
            normal: 20,
            large: 24,
            heading: 28,
            title: 32
        };
    }

    /**
     * Reset font loading state (useful for testing)
     */
    reset(): void {
        this.state = {
            isLoaded: false,
            isLoading: false,
            loadPromise: null,
            error: null,
            availableFonts: []
        };
    }
}

// Export singleton instance
export const FontManager = new FontManagerClass();

// Export convenience functions for backward compatibility
export const preloadBitmapFont = () => FontManager.preloadFonts();
export const isBitmapFontAvailable = () => FontManager.isLoaded();
export const getTextRenderingStatus = () => FontManager.getStatus();

// Export font constants for easy access
export const FONTS = {
    PRIMARY: 'IBMPlexMono-Regular',
    LEGACY: 'IBMPlexMono-Regular-Subset',
    FALLBACK_FAMILY: 'IBMPlexMono-Regular-smallsubset, monospace',
    BASE_SIZE: 20
} as const;

// Export size recommendations
export const FONT_SIZES = {
    SMALL: 14,
    NORMAL: 20,
    LARGE: 24,
    HEADING: 28,
    TITLE: 32
} as const;
