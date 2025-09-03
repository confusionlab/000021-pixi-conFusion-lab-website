# Rive Data Binding Setup for Mouse Coordinates

This document explains how to set up data binding in your Rive file to receive mouse coordinates from the Pixi.js application.

## Overview

Instead of trying to use synthetic pointer events (which Rive doesn't support), we're now using Rive's data binding system to pass mouse coordinates directly to your Rive animations.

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

### 2. In Your Code

The code has already been updated to:
- Enable `autoBind: true` in the Rive initialization
- Access the default view model instance
- Update `mouseX` and `mouseY` properties in real-time as the mouse moves
- Pass these values to all Rive canvases (main, shading, blurMap)

### 3. Example Binding Scenarios

- **Follow Mouse**: Bind an object's X and Y position to `mouseX` and `mouseY`
- **Parallax Effect**: Bind X position to `mouseX * 0.1` for subtle movement
- **Rotation**: Bind rotation to `mouseX * 0.01` for mouse-controlled rotation
- **Scale**: Bind scale to `(mouseY / windowHeight) * 2` for vertical scaling

## How It Works

1. **Mouse Movement**: When the mouse moves, the `setupMouseTracking()` method captures the coordinates
2. **Data Binding**: The coordinates are passed to each Rive canvas via `updateMousePosition(x, y)`
3. **Property Updates**: The Rive runtime updates the bound properties in real-time
4. **Animation**: Your Rive animations automatically respond to the changing values

## Benefits

- ✅ **No synthetic events**: Uses Rive's native data binding system
- ✅ **Real-time updates**: Mouse coordinates update every frame
- ✅ **Multiple canvases**: All Rive layers receive the same mouse data
- ✅ **Performance**: No event distribution overhead
- ✅ **Reliable**: Works consistently across all browsers

## Troubleshooting

- **Properties not found**: Make sure you've created the `mouseX` and `mouseY` properties in your View Model
- **No animation**: Verify that you've bound the properties to actual animation elements
- **Console errors**: Check the browser console for any data binding setup messages

## Example Rive File Structure

```
Artboard: Main
├── View Model: MouseController (default)
│   ├── Property: mouseX (Number)
│   └── Property: mouseY (Number)
├── Elements
│   ├── Circle (X position bound to mouseX)
│   ├── Square (Y position bound to mouseY)
│   └── Triangle (rotation bound to mouseX * 0.01)
```

The mouse coordinates will now flow from your Pixi.js application directly into your Rive animations through the data binding system!
