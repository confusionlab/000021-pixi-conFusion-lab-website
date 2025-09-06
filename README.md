# Pixi-ConFusion Lab Website

A sophisticated real-time rendering system that combines Pixi.js graphics with Rive animations through a modular post-processing pipeline.

## Architecture Overview

### Canvas Container System
All canvases are now wrapped in a centralized container div (`#canvas-container`) that provides:
- **Consistent Sizing**: All canvases use 100% of parent container dimensions
- **Standardized Pixel Density**: Fixed resolution of 1 for consistent rendering across all systems
- **CSS-Based Layering**: Z-index management through CSS for predictable stacking order
- **Responsive Layout**: Automatic resize handling that maintains aspect ratios

### Canvas Hierarchy
```
#canvas-container (100vw × 100vh)
├── #rive-canvas-blurmap (z-index: 3)
├── #rive-canvas-shading (z-index: 2)  
├── #rive-canvas-main (z-index: 1)
└── #pixi-canvas (z-index: 10)
```

### Base Structure
```
Base → Pixi Container → Tagged Objects
├── Main (Silhouette) → rtMain
├── Shading → rtShading  
└── BlurMap → rtBlurMap
```

### Rive Integration
- **Input System**: Rive has inputs called "Passes" that can be set to values 1, 2, or 3
  - Pass 1: Main layer (Silhouette)
  - Pass 2: Shading layer
  - Pass 3: BlurMap layer

### Layer System
Each layer can be:
- **Individual**: Display only one layer type
- **Combined**: Display multiple layers with configurable stacking order
- **Layer Priority**: Control which layer appears on top when combined

### Post-Processing Filters
The system includes four interchangeable filter types that can be swapped:

1. **Blob** - Merge into blob (gausian + matte choke effect)
2. **Wobble** - Adds wave-like motion effects
3. **Blurred** - Applies progressive blur (requires BlurMap layer)
4. **Composite** - Combines shading and blurred layers (requires Shading layer)

### Filter Dependencies
- **Blurred Filter**: Requires BlurMap layer to be active
- **Composite Filter**: Requires Shading layer to be active

## Setup

1. Install dependencies:
```bash
npm install
```

## Development

To start the development server with hot reload:
```bash
npm start
```

The project will be available at `http://localhost:9000`

## Build

To build for production:
```bash
npm run build
```

To build and watch for changes during development:
```bash
npm run dev
```

## Performance Monitoring

The application includes comprehensive performance monitoring to identify bottlenecks and optimize performance:

### Real-Time Display
- **FPS Counter**: Shows current frames per second
- **Frame Time Analysis**: Displays average, min, and max frame times
- **Slow Frame Detection**: Counts frames exceeding 60 FPS threshold
- **Memory Usage**: Tracks JavaScript heap memory consumption

### Performance Profiling
- **Automatic Section Timing**: Measures execution time of key functions
- **Bottleneck Ranking**: Identifies highest-impact performance issues
- **Call Frequency Analysis**: Tracks how often functions are called
- **Impact Scoring**: Combines time and frequency for optimization priority

### Performance Reports
Press **1** for detailed performance analysis including:
- Top performance bottlenecks ranked by impact
- Statistical analysis of function execution times
- Automatic optimization recommendations
- Memory usage patterns

### Optimization Features
- **Toggle Components**: Turn off Rive or Pixi to isolate issues
- **Profiling Control**: Enable/disable profiling to reduce overhead
- **Data Management**: Clear performance data for fresh analysis
- **Warning System**: Automatic alerts for slow operations

### Common Performance Issues
- **Slow Rendering**: Complex shaders, too many draw calls
- **High Call Frequency**: Functions called thousands of times per frame
- **Memory Issues**: Leaks, large assets, garbage collection pressure
- **Pipeline Bottlenecks**: Post-processing filter performance

## Controls

### Keyboard Shortcuts
- **Arrow Keys**: Cycle through debug textures
- **R/r**: Toggle Rive on/off
- **P/p**: Toggle Pixi on/off  
- **T/t**: Toggle which layer is on top (Rive or Pixi)
- **S/s**: Show current state

### Performance Monitoring
- **1**: Detailed performance report (bottlenecks, recommendations)
- **2**: Monitor performance report (FPS, memory, frame times)
- **3**: Toggle profiling on/off
- **4**: Clear all performance data

### Mouse Interaction
- Mouse movement controls the BlurMap generation for dynamic blur effects

## Project Structure

### Core Files
- `src/pipeline/engine.ts` - Main application entry point and layer management
- `src/pipeline/renderAdapters.ts` - Modular render pipeline system and pass adapters
- `src/pipeline/riveCanvas.ts` - Rive animation integration

### Performance Monitoring (dev/)
- `src/dev/performanceMonitor.ts` - Enhanced FPS and memory monitoring
- `src/dev/performanceProfiler.ts` - Comprehensive performance profiling and bottleneck detection
- `src/dev/renderTexturePerformanceMonitor.ts` - Render texture performance monitoring

### Core Components
- `src/mainContainer.ts` - Main Pixi container management
- `src/blurMapContainer.ts` - BlurMap generation and management

### Render Textures & Filters (rt/)
- `src/rt/rtRive.ts` - Rive texture integration
- `src/rt/rtShading.ts` - Shading layer processing
- `src/rt/rtBlob.ts` - Blob filter implementation
- `src/rt/rtWobble.ts` - Wobble filter implementation
- `src/rt/rtBlurred.ts` - Blurred filter implementation
- `src/rt/rtComposite.ts` - Composite filter implementation

### Configuration
- `webpack.config.js` - Webpack configuration
- `tsconfig.json` - TypeScript configuration
- `index.html` - HTML template

## Features

- **Real-time Rendering**: High-performance Pixi.js graphics engine
- **Rive Integration**: Seamless animation integration with real-time graphics
- **Modular Pipeline**: Swappable post-processing filters
- **Dynamic Layer System**: Configurable layer combinations and stacking
- **Interactive Effects**: Mouse-driven blur effects and real-time parameter control
- **Responsive Design**: Viewport-based sizing and automatic resize handling
- **Performance Optimized**: Efficient render texture management and minimal object creation

## Technical Details

### Standardized Dimensions & Resolution
- **PIXI Application**: Uses viewport dimensions with resolution: 1
- **Rive Canvases**: Match PIXI dimensions exactly (no device pixel ratio scaling)
- **Render Textures**: All use `app.renderer.width/height` for consistency
- **CSS Sizing**: All canvases use `width: 100%; height: 100%` within container
- **Pixel Density**: Fixed at 1.0 for consistent rendering across all systems

### Render Pipeline Flow
1. **Source Generation**: Create main, shading, and blurMap textures
2. **Filter Processing**: Apply selected filters in sequence
3. **Final Composition**: Combine processed layers for output

### Performance Features
- Persistent sprite objects to avoid per-frame allocation
- Efficient render texture management
- Optimized pipeline execution order
- Minimal garbage collection pressure

### Browser Compatibility
- Modern browsers with Canvas support
- Responsive design for various screen sizes
- Touch and mouse input support

## TODO: Implementation Checklist

### Rive Integration System
- [ ] Implement Rive "Passes" input system (1=Main, 2=Shading, 3=BlurMap)
- [ ] Add dynamic input handling for layer assignment
- [ ] Create input state management for Rive animations

### Dynamic Layer Routing
- [ ] Implement content routing: Silhouette → rtMain, Shading → rtShading, Blur → rtBlurMap
- [ ] Add layer assignment logic based on Rive input values
- [ ] Create dynamic render target switching

### Filter System Enhancement
- [ ] Make filters swappable/reorderable in pipeline
- [ ] Add filter enable/disable controls
- [ ] Implement dynamic pipeline reconfiguration
- [ ] Add filter parameter controls

### Layer Combination Controls
- [ ] Add individual layer visibility toggles
- [ ] Implement configurable layer stacking order
- [ ] Create layer combination presets
- [ ] Add layer opacity controls

### User Interface
- [ ] Add visual controls for layer management
- [ ] Create filter parameter adjustment UI
- [ ] Implement real-time pipeline visualization
- [ ] Add preset management system


<!-- 1. Debug System (Lines ~300-400)
Debug texture cycling logic
Keyboard event handling for debug controls
Debug sprite management
refreshDebugTextures() function
Could go to: src/dev/debugSystem.ts -->

<!-- 2. Performance Monitoring (Lines ~500-600)
Performance monitor initialization
Performance reporting logic
Performance overlay management
Could go to: src/dev/performanceMointor.ts -->

3. Mouse Tracking & Event Handling (Lines ~600-700)
Mouse position tracking
Mouse update scheduling
Rive mouse position updates
CSS to renderer coordinate conversion
Could go to: src/pipeline/inputManager.ts or src/pipeline/eventHandler.ts

4. Resize Management (Lines ~700-800)
Resize debouncing logic
Resize event handling
Canvas sizing and positioning
Could go to: src/pipeline/resizeManager.ts

5. Rive Canvas Management (Lines ~800-900)
Rive canvas layering setup
Rive canvas pause/resume during resize
Rive canvas cleanup
Could go to: src/pipeline/riveManager.ts
6. Scene Container Management (Lines ~200-300)
Scene container creation logic
Scene container error handling
Could go to: src/pipeline/sceneManager.ts
7. Animation Loop Management (Lines ~400-500)
Animation loop setup
Frame timing logic
Could go to: src/pipeline/animationManager.ts