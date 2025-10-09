# HTML Overlay System

## Overview

The HTML Overlay System provides **full-resolution rendering** for UI elements, text, and simple graphics while keeping the Pixi.js renderer at a capped resolution for performance optimization.

## Architecture

```
Container
├── Pixi Canvas (capped resolution - shaders/effects)
├── Rive Canvases (capped resolution - animations)
└── HTML Overlay (full resolution - text/UI)
```

## Key Benefits

- ✅ **Full Resolution**: Text and UI render at native viewport resolution (crisp on all displays)
- ✅ **Performance Optimized**: Heavy shader/effect work stays at capped resolution
- ✅ **Native Text Rendering**: Uses browser's subpixel antialiasing
- ✅ **CSS Styling**: Easy styling and animations with CSS
- ✅ **Separate Render Context**: No impact on Pixi/Rive performance

## Usage

### 1. Get the HTML Overlay Manager

```typescript
const htmlOverlay = engine.getHtmlOverlayManager();
```

### 2. Create Overlay Elements

#### Text Elements

```typescript
import { createOverlayText } from '../pipeline/htmlOverlayManager';

const textHandle = createOverlayText(htmlOverlay, 'Hello World', {
    fontSize: 16,
    fontFamily: 'IBMPlexMono-Regular-smallsubset, monospace',
    color: '#000000',
    styles: {
        opacity: '0',
        transition: 'opacity 0.4s'
    }
});

// Update position (converts Pixi coords to viewport coords)
textHandle.updatePosition(pixiX, pixiY);

// Clean up when done
textHandle.destroy();
```

#### SVG Elements (Circles, Lines, etc.)

```typescript
import { createOverlaySVG } from '../pipeline/htmlOverlayManager';

const { svg, updatePosition, destroy } = createOverlaySVG(
    htmlOverlay,
    100, // width
    100, // height
    'my-svg-class'
);

// Create SVG circle
const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
circle.setAttribute('cx', '0');
circle.setAttribute('cy', '0');
circle.setAttribute('r', '50');
circle.setAttribute('fill', 'none');
circle.setAttribute('stroke', '#000000');
circle.setAttribute('stroke-width', '2');
svg.appendChild(circle);

// Update position each frame
updatePosition(pixiX, pixiY);
```

#### Custom Elements

```typescript
import { createOverlayElement } from '../pipeline/htmlOverlayManager';

const handle = createOverlayElement(htmlOverlay, 'my-custom-class', {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    padding: '10px',
    borderRadius: '5px'
});

handle.element.innerHTML = '<span>Custom Content</span>';
handle.updatePosition(pixiX, pixiY);
```

### 3. Coordinate Translation

The system automatically translates between Pixi coordinates (capped resolution) and viewport coordinates (full resolution):

```typescript
import { pixiToViewport } from '../pipeline/htmlOverlayManager';

// Manual translation if needed
const viewportPos = pixiToViewport(pixiX, pixiY, htmlOverlay);
element.style.left = `${viewportPos.x}px`;
element.style.top = `${viewportPos.y}px`;
```

## Example: Dashed Circle Following Pixi Object

See `src/scenes/fluidScene.ts` for a complete example:

```typescript
// Create SVG dashed circle
const svgContainer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
// ... configure SVG ...
htmlOverlay.overlayElement.appendChild(svgContainer);

// Update function
const updatePosition = () => {
    const pixiX = circleA.x + circleA.body.x;
    const pixiY = circleA.y + circleA.body.y;
    
    const viewportPos = {
        x: (pixiX / app.renderer.width) * window.innerWidth,
        y: (pixiY / app.renderer.height) * window.innerHeight
    };
    
    svgContainer.style.left = `${viewportPos.x}px`;
    svgContainer.style.top = `${viewportPos.y}px`;
};

// Call in animation loop
updatePosition();
```

## CSS Styling

The HTML overlay has its own CSS styles defined in `index.html`:

```css
/* HTML Overlay Styles */
#pixi-html-overlay {
    /* Position and sizing is set via JavaScript */
}

#pixi-html-overlay svg {
    transform-origin: center center;
}

#pixi-html-overlay div {
    text-rendering: optimizeLegibility;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
}
```

## When to Use HTML Overlay vs Pixi Overlay

### Use HTML Overlay For:
- Text labels (especially small text)
- UI buttons and controls
- SVG graphics (lines, circles, paths)
- Elements that benefit from crisp rendering

### Use Pixi Overlay Container For:
- Elements that need Pixi filters/effects
- Complex graphics with blending modes
- Elements that interact with other Pixi objects
- When coordinate translation is too complex

## API Reference

### `createHtmlOverlayManager(app, mountContainer, resolutionScale)`
Creates and initializes the HTML overlay system.

### `pixiToViewport(pixiX, pixiY, ctx)`
Converts Pixi coordinates to viewport CSS coordinates.

### `viewportToPixi(viewportX, viewportY, ctx)`
Converts viewport coordinates to Pixi coordinates.

### `createOverlayElement(ctx, className, styles)`
Creates a generic overlay element with automatic positioning.

### `createOverlayText(ctx, text, options)`
Creates a text overlay element.

### `createOverlaySVG(ctx, width, height, className)`
Creates an SVG overlay for vector graphics.

### `updateHtmlOverlayScale(ctx, newResolutionScale)`
Updates the scale after window resize (automatically called by engine).

### `cleanupHtmlOverlayManager(ctx)`
Cleans up the overlay system (automatically called by engine).

## Performance Considerations

- HTML overlay rendering is handled by the browser's DOM rendering engine
- No impact on Pixi/WebGL performance
- CSS transitions and animations use GPU acceleration
- SVG rendering is optimized by the browser
- Position updates should be done in the animation loop, not on every mousemove

## Troubleshooting

### Elements Not Appearing
- Check z-index: HTML overlay is at z-index 10001
- Verify element is appended: `htmlOverlay.overlayElement.appendChild(element)`
- Check CSS visibility/opacity

### Position Misalignment
- Ensure coordinate translation is correct
- Check for responsive resize handling
- Verify Pixi object coordinates are global (not local)

### Performance Issues
- Limit number of overlay elements (< 50 recommended)
- Use CSS transforms instead of left/top when possible
- Batch DOM updates together
- Consider using `will-change: transform` for animated elements

