# Pixi Overlay Usage Example

## Overview
You can add overlay elements to your Pixi scenes by adding them directly to the engine's overlay container. These overlays will be rendered on top of the final composite output at the highest z-index, without going through render textures.

## How to Use

### 1. Get the Overlay Container from Engine

```typescript
// In your scene creation function
export function createScenePixiContainer(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    const container = new PIXI.Container() as SceneContainer;
    
    // Get the overlay container from the engine
    const overlayContainer = engine.getOverlayContainer();
    
    if (overlayContainer) {
        // Create overlay graphics (will appear on top)
        const overlayCircle = new PIXI.Graphics();
        overlayCircle.beginFill(0xff0000, 0.5); // Red with 50% opacity
        overlayCircle.drawCircle(100, 100, 50);
        overlayCircle.endFill();
        
        // Create overlay sprite (will appear on top)
        const overlaySprite = new PIXI.Sprite(someTexture);
        overlaySprite.alpha = 0.8; // 80% opacity
        overlaySprite.x = 200;
        overlaySprite.y = 200;
        
        // Add directly to overlay container
        overlayContainer.addChild(overlayCircle);
        overlayContainer.addChild(overlaySprite);
    }
    
    return container;
}
```

### 2. Create a Local Overlay Container (Optional)

```typescript
// Create a local container to organize your overlays
const myOverlays = new PIXI.Container();

// Add overlay elements to your local container
const text = new PIXI.Text('Overlay Text', { fontSize: 24, fill: 0xffffff });
const graphics = new PIXI.Graphics();
graphics.beginFill(0x00ff00, 0.3);
graphics.drawRect(0, 0, 200, 100);

myOverlays.addChild(text);
myOverlays.addChild(graphics);

// Add your local container to the engine's overlay container
const overlayContainer = engine.getOverlayContainer();
if (overlayContainer) {
    overlayContainer.addChild(myOverlays);
}
```

## How It Works

1. **Direct Rendering**: Overlay objects are added directly to a dedicated overlay container on the stage
2. **Z-Index**: The overlay container has a z-index of 10000, ensuring it renders on top of all other content
3. **Layering**: Overlays appear on top of all effects (blob, wobble, blur, composite, etc.)
4. **Performance**: No render textures involved - overlays are directly rendered to the stage

## Available Tags

- `"main"` - Main silhouette layer (rendered to texture)
- `"shading"` - Shading/color layer (rendered to texture)
- `"blurMap"` - Blur map layer (rendered to texture)
- **Overlay Container** - Direct container at top z-index (no render texture)

## Example Scene

```typescript
import { createTaggedContainer } from '../rt/rtPixiGraphic';
import type { SceneContainer } from '../rt/rtPixiGraphic';
import type { InputManagerContext } from '../pipeline/inputManager';
import type { Engine } from '../pipeline/engine';

export function createScenePixiContainer(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    const container = new PIXI.Container() as SceneContainer;
    
    // Main content (rendered to texture)
    const mainContainer = createTaggedContainer('main');
    // ... add main content
    
    // Shading content (rendered to texture)
    const shadingContainer = createTaggedContainer('shading');
    // ... add shading content
    
    // Add to scene container
    container.addChild(mainContainer);
    container.addChild(shadingContainer);
    
    // Overlay content (added directly to engine's overlay container)
    const overlayContainer = engine.getOverlayContainer();
    
    if (overlayContainer) {
        // Add some overlay elements
        const overlayText = new PIXI.Sprite(PIXI.Texture.from('overlay-texture.png'));
        overlayText.alpha = 0.7;
        overlayText.x = 50;
        overlayText.y = 50;
        
        const overlayGraphics = new PIXI.Graphics();
        overlayGraphics.beginFill(0xffffff, 0.2);
        overlayGraphics.drawRect(0, 0, app.renderer.width, 100);
        overlayGraphics.endFill();
        
        overlayContainer.addChild(overlayText);
        overlayContainer.addChild(overlayGraphics);
    }
    
    return container;
}
```

## Performance Notes

- Overlays are rendered directly to the stage without render textures
- No additional GPU memory allocated for overlay textures
- Overlay container is always at the top z-index (10000)
- Z-index sorting is enabled on the overlay container for proper layering within overlays
