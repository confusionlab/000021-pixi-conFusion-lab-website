# Font System Usage Guide

## Overview

The centralized font system provides a unified way to manage all font-related functionality in the application. It handles font loading, availability checking, and provides constants for consistent font usage.

## Key Files

- **`src/pipeline/font.ts`** - Main font management system
- **`src/pixiGraphicComponents/textUtility.ts`** - Text creation utilities (uses font system)

## Quick Start

```typescript
import { FontManager, FONTS, FONT_SIZES } from '../pipeline/font';
import { createText } from '../pixiGraphicComponents/textUtility';

// Check if fonts are loaded
if (FontManager.isLoaded()) {
    // Create text with confidence
    const text = createText({
        text: 'Hello World',
        fontSize: FONT_SIZES.LARGE, // 24px
        fill: 0xffffff
    });
}
```

## Font Constants

### Available Fonts
```typescript
import { FONTS } from '../pipeline/font';

// Primary bitmap font (high performance)
FONTS.PRIMARY // 'IBMPlexMono-Regular'

// Legacy font (for compatibility)
FONTS.LEGACY // 'IBMPlexMono-Regular-Subset'

// Fallback family for regular PIXI.Text
FONTS.FALLBACK_FAMILY // 'IBMPlexMono-Regular-smallsubset, monospace'
```

### Recommended Font Sizes
```typescript
import { FONT_SIZES } from '../pipeline/font';

FONT_SIZES.SMALL   // 14px
FONT_SIZES.NORMAL  // 20px (default)
FONT_SIZES.LARGE   // 24px
FONT_SIZES.HEADING // 28px
FONT_SIZES.TITLE   // 32px
```

## Font Manager API

### Loading and Status
```typescript
// Check if fonts are loaded
FontManager.isLoaded() // boolean

// Check if fonts are currently loading
FontManager.isLoading() // boolean

// Get detailed status
FontManager.getStatus() // { isLoaded, isLoading, error, availableFonts, ... }

// Preload fonts (called automatically by engine)
await FontManager.preloadFonts()
```

### Font Information
```typescript
// Get primary font name
FontManager.getPrimaryFontName() // 'IBMPlexMono-Regular'

// Get base font size
FontManager.getPrimaryFontBaseSize() // 20

// Get fallback font family
FontManager.getFallbackFontFamily() // 'IBMPlexMono-Regular-smallsubset, monospace'

// Calculate scale factor for desired size
FontManager.calculateScale(24) // 1.2 (24 / 20)
```

## Text Creation

### Using createText (Recommended)
```typescript
import { createText, FONT_SIZES } from '../pixiGraphicComponents/textUtility';

// Basic text with default 20px font
const text1 = createText({
    text: 'Hello World',
    fill: 0xffffff
});

// Custom size using font constants
const text2 = createText({
    text: 'Large Text',
    fontSize: FONT_SIZES.LARGE,
    fill: 0xff0000
});

// Add to scene
container.addChild(text1.container);
```

### Direct BitmapText Creation
```typescript
import { FontManager, FONT_SIZES } from '../pipeline/font';

const text = new PIXI.BitmapText('Hello', {
    fontName: FontManager.getPrimaryFontName(),
    fontSize: FontManager.getPrimaryFontBaseSize(),
    tint: 0xffffff
});

// Scale for desired size
const scale = FontManager.calculateScale(FONT_SIZES.LARGE);
text.scale.set(scale);
```

## Development Tools

### Debug Font Status
```typescript
// In browser console
checkTextStatus() // Shows detailed font status

// In code
console.log(FontManager.getStatus());
```

### Available Fonts Check
```typescript
const status = FontManager.getStatus();
console.log('Available fonts:', status.availableFonts);
console.log('Primary font available:', status.primaryFontAvailable);
```

## Migration from Old System

### Before (Old)
```typescript
// Old font loading
import { preloadBitmapFont, isBitmapFontAvailable } from '../pixiGraphicComponents/textUtility';

await preloadBitmapFont();
if (isBitmapFontAvailable()) {
    // create text
}
```

### After (New)
```typescript
// New font system
import { FontManager } from '../pipeline/font';

await FontManager.preloadFonts();
if (FontManager.isLoaded()) {
    // create text
}
```

## Best Practices

1. **Use Font Constants**: Always use `FONT_SIZES` and `FONTS` constants instead of magic numbers
2. **Check Font Status**: Use `FontManager.isLoaded()` before creating text
3. **Consistent Sizing**: Use the recommended font sizes for UI consistency
4. **Debug Tools**: Use `checkTextStatus()` in development to verify font loading

## Error Handling

```typescript
try {
    const text = createText({ text: 'Hello' });
} catch (error) {
    if (error.message.includes('Bitmap font not available')) {
        console.log('Font still loading, retry in a moment');
        console.log('Font status:', FontManager.getStatus());
    }
}
```

## Performance Notes

- **Bitmap Fonts**: Use `createText()` for high-performance bitmap rendering
- **Automatic Loading**: Fonts are preloaded by the engine before scene creation
- **Caching**: Fonts are loaded once and cached for the entire application lifetime
- **Fallbacks**: System gracefully falls back to regular PIXI.Text if bitmap fonts fail
