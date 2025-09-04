# Rive Data Binding Setup for Mouse Coordinates

This document explains how to set up data binding in your Rive file to receive mouse coordinates from the Pixi.js application. This project uses @rive-app/canvas for rendering.

## Overview

Instead of trying to use synthetic pointer events (which Rive doesn't support), we're now using Rive's data binding system to pass mouse coordinates directly to your Rive animations. The system now includes **proper coordinate scaling** for high-DPI displays and **coordinate normalization** for better animation control.

## Key Features

- ✅ **Device Pixel Ratio Support**: Automatically handles 2x, 3x, and other high-DPI displays
- ✅ **Coordinate Normalization**: Provides coordinates in 0-1 range for consistent animation behavior
- ✅ **CSS to Canvas Conversion**: Properly converts browser coordinates to canvas coordinates
- ✅ **Real-time Updates**: Mouse coordinates update every frame with proper scaling

## Setup Steps

### 1. In the Rive Editor

1. **Open your Rive file** (`pixitest.riv`) in the Rive editor
2. **Go to the Artboard** where you want to receive mouse coordinates
3. **Add a View Model**:
   - Click the "+" button next to "View Models" in the left panel
   - Name it something like "MouseController" or use the default name
4. **Add Number Properties** to the View Model:
   - Click the "+" button next to "Properties" in the View Model
   - Add a property named `mouseX` of type "Number"
   - Add a property named `mouseY` of type "Number"
5. **Bind the Properties** to your animation elements:
   - Select any element you want to animate based on mouse position
   - In the properties panel, click the binding icon next to any property (like X position, Y position, rotation, scale, etc.)
   - Choose "Bind to View Model" and select your View Model
   - Select the `mouseX` or `mouseY` property to bind to

### 2. Coordinate System

The mouse coordinates are now **normalized to a 0-1 range**:
- **mouseX**: 0 = left edge, 1 = right edge
- **mouseY**: 0 = top edge, 1 = bottom edge

This makes it easy to create consistent animations regardless of screen resolution or device pixel ratio.

### 3. In Your Code

The code has been updated to:
- Enable `autoBind: true` in the Rive initialization
- Access the default view model instance
- **Handle device pixel ratio** for high-DPI displays (2x, 3x, etc.)
- **Convert CSS coordinates** to canvas coordinates
- **Normalize coordinates** to 0-1 range for consistent animation behavior
- Update `mouseX` and `mouseY` properties in real-time as the mouse moves
- Pass these values to all Rive canvases (main, shading, blurMap)

### 4. Example Binding Scenarios

With normalized coordinates (0-1 range):

- **Follow Mouse**: 
  - X position: `mouseX * artboardWidth`
  - Y position: `mouseY * artboardHeight`
- **Parallax Effect**: 
  - X position: `mouseX * 0.1` for subtle movement
- **Rotation**: 
  - Rotation: `mouseX * 360` for full rotation (0° to 360°)
- **Scale**: 
  - Scale: `0.5 + (mouseY * 0.5)` for scale from 0.5x to 1x
- **Color Opacity**: 
  - Opacity: `mouseX` for fade from transparent to opaque

## How It Works

1. **Mouse Movement**: When the mouse moves, the `setupMouseTracking()` method captures CSS coordinates
2. **Device Pixel Ratio**: The system detects high-DPI displays and scales accordingly
3. **Coordinate Conversion**: CSS coordinates are converted to canvas coordinates using `getBoundingClientRect()`
4. **Normalization**: Coordinates are normalized to 0-1 range for consistent animation behavior
5. **Data Binding**: The normalized coordinates are passed to Rive via `updateMousePosition(x, y, true)`
6. **Animation**: Your Rive animations automatically respond to the changing values

## Technical Details

### Device Pixel Ratio Handling

```typescript
// Canvas size accounts for device pixel ratio
this.canvas.width = window.innerWidth * this.devicePixelRatio;
this.canvas.height = window.innerHeight * this.devicePixelRatio;

// CSS size remains in CSS pixels for proper display
this.canvas.style.width = window.innerWidth + 'px';
this.canvas.style.height = window.innerHeight + 'px';
```

### Coordinate Conversion

```typescript
// Convert CSS coordinates to canvas coordinates
const rect = this.canvas.getBoundingClientRect();
const scaleX = this.canvas.width / rect.width;
const scaleY = this.canvas.height / rect.height;
const canvasX = (cssX - rect.left) * scaleX;
const canvasY = (cssY - rect.top) * scaleY;
```

### Normalization

```typescript
// Normalize to 0-1 range
const finalX = canvasX / this.canvas.width;  // 0 to 1
const finalY = canvasY / this.canvas.height; // 0 to 1
```

## Benefits

- ✅ **High-DPI Support**: Works correctly on 2x, 3x, and other high-resolution displays
- ✅ **Consistent Animation**: Normalized coordinates provide predictable animation behavior
- ✅ **No synthetic events**: Uses Rive's native data binding system
- ✅ **Real-time updates**: Mouse coordinates update every frame with proper scaling
- ✅ **Multiple canvases**: All Rive layers receive the same normalized mouse data
- ✅ **Performance**: No event distribution overhead
- ✅ **Reliable**: Works consistently across all browsers and display configurations

## Troubleshooting

- **Properties not found**: Make sure you've created the `mouseX` and `mouseY` properties in your View Model
- **No animation**: Verify that you've bound the properties to actual animation elements
- **Console errors**: Check the browser console for any data binding setup messages
- **Coordinate issues**: The system now automatically handles device pixel ratio and coordinate conversion
- **Animation range**: Remember that coordinates are now normalized to 0-1 range

## Example Rive File Structure

```
Artboard: Main
├── View Model: MouseController (default)
│   ├── Property: mouseX (Number, 0-1 range)
│   └── Property: mouseY (Number, 0-1 range)
├── Elements
│   ├── Circle (X position bound to mouseX * artboardWidth)
│   ├── Square (Y position bound to mouseY * artboardHeight)
│   ├── Triangle (rotation bound to mouseX * 360)
│   └── Star (scale bound to 0.5 + mouseY * 0.5)
```

## Testing High-DPI Displays

To test the coordinate scaling:
1. **Use browser dev tools** to simulate different device pixel ratios
2. **Check console logs** for canvas size information (shows actual vs CSS dimensions)
3. **Verify animations** work consistently across different zoom levels
4. **Test on actual high-DPI devices** (Retina displays, 4K monitors, etc.)

The mouse coordinates will now flow from your Pixi.js application directly into your Rive animations through the data binding system, with proper scaling for all display configurations!
