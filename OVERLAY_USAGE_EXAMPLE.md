# Pixi Overlay Usage Example

## Overview
You can now add overlay elements to your Pixi scenes by tagging objects with `"overlay"`. These overlays will be rendered on top of the final composite output with alpha blending.

## How to Use

### 1. Create Tagged Overlay Objects

```typescript
import { createTaggedContainer, createTaggedGraphics, createTaggedSprite } from '../rt/rtPixiGraphic';

// Create a container for overlay elements
const overlayContainer = createTaggedContainer('overlay');

// Create overlay graphics (will appear on top)
const overlayCircle = createTaggedGraphics('overlay');
overlayCircle.beginFill(0xff0000, 0.5); // Red with 50% opacity
overlayCircle.drawCircle(100, 100, 50);
overlayCircle.endFill();

// Create overlay sprite (will appear on top)
const overlaySprite = createTaggedSprite('overlay', someTexture);
overlaySprite.alpha = 0.8; // 80% opacity
overlaySprite.x = 200;
overlaySprite.y = 200;

// Add to overlay container
overlayContainer.addChild(overlayCircle);
overlayContainer.addChild(overlaySprite);

// Add overlay container to your main scene container
mainSceneContainer.addChild(overlayContainer);
```

### 2. Alternative: Tag Individual Objects

```typescript
import { addToTaggedContainer } from '../rt/rtPixiGraphic';

// Create regular PIXI objects
const text = new PIXI.Text('Overlay Text', { fontSize: 24, fill: 0xffffff });
const graphics = new PIXI.Graphics();
graphics.beginFill(0x00ff00, 0.3);
graphics.drawRect(0, 0, 200, 100);

// Tag them as overlays
addToTaggedContainer(mainSceneContainer, text, 'overlay');
addToTaggedContainer(mainSceneContainer, graphics, 'overlay');
```

## How It Works

1. **Rendering**: Objects tagged with `"overlay"` are rendered to a separate `rtOverlayPixi` render texture
2. **Compositing**: The overlay texture is blended with the final composite output using alpha blending
3. **Layering**: Overlays appear on top of all other effects (blob, wobble, blur, etc.)
4. **Performance**: No additional render passes - overlays are integrated into the existing composite pass

## Blending Mode

Overlays use **alpha blending** (mix function) in the shader:
```glsl
// Apply Pixi overlay if available (additive blend)
vec4 pixiOverlay = texture2D(uPixiOverlay, vTextureCoord);
if (pixiOverlay.a > 0.0) {
    outRgb = mix(outRgb, pixiOverlay.rgb, pixiOverlay.a);
}
```

## Available Tags

- `"main"` - Main silhouette layer
- `"shading"` - Shading/color layer  
- `"blurMap"` - Blur map layer
- `"overlay"` - **NEW** - Overlay layer (rendered on top)

## Example Scene

```typescript
export function createScenePixiContainer(app: PIXI.Application, inputManager: InputManagerContext, engine: Engine): SceneContainer {
    const container = new PIXI.Container() as SceneContainer;
    
    // Main content
    const mainContainer = createTaggedContainer('main');
    // ... add main content
    
    // Shading content  
    const shadingContainer = createTaggedContainer('shading');
    // ... add shading content
    
    // Overlay content (appears on top)
    const overlayContainer = createTaggedContainer('overlay');
    
    // Add some overlay elements
    const overlayText = createTaggedSprite('overlay');
    overlayText.texture = PIXI.Texture.from('overlay-texture.png');
    overlayText.alpha = 0.7;
    overlayText.x = 50;
    overlayText.y = 50;
    
    const overlayGraphics = createTaggedGraphics('overlay');
    overlayGraphics.beginFill(0xffffff, 0.2);
    overlayGraphics.drawRect(0, 0, app.renderer.width, 100);
    overlayGraphics.endFill();
    
    overlayContainer.addChild(overlayText);
    overlayContainer.addChild(overlayGraphics);
    
    // Add all containers to main scene
    container.addChild(mainContainer);
    container.addChild(shadingContainer);
    container.addChild(overlayContainer);
    
    return container;
}
```

## Performance Notes

- Overlays are rendered efficiently as part of the existing composite pass
- No additional render textures or passes are created
- Overlay rendering is optional - if no objects are tagged with "overlay", no performance impact
- Alpha blending is handled in the GPU shader for optimal performance
