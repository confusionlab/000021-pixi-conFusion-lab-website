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
└── #pixi-canvas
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

### Selecting scenes in development

Use the dev loader with the `?scene=` URL parameter to load any scene from `src/scenes` in isolation. The page hard-loads and mounts only that scene.

- Example: `http://localhost:9000/?scene=landingPageScene`
- For a new scene file `src/scenes/myExperiment.ts`, use: `http://localhost:9000/?scene=myExperiment`

Notes:
- This affects only development builds. Production builds still output one bundle per scene.
- Scenes remain isolated because only the selected module is imported at startup.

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

### Cloud Background Performance Analysis

The cloud background feature in the shading pass provides rich, animated gradient effects with configurable performance characteristics:

#### Computational Intensity
- **Position in Pipeline**: Shading Pass (step 5 of 8 in rendering pipeline)
- **Render Scale**: 25% resolution by default (0.25x scaling)
- **Complexity**: Moderate - uses 3D simplex noise with fractal Brownian motion

#### Performance Characteristics
- **When Enabled** (`useCloudBackground: true`):
  - GPU time: 1-3ms per frame (at shading resolution)
  - CPU overhead: 0.1-0.5ms (uniform updates)
  - Features: 3D simplex noise, domain warping, color gradient sampling
  
- **When Disabled** (`useCloudBackground: false`):
  - GPU time: ~0.01-0.05ms (simple flat color lookup)
  - CPU overhead: ~0.001ms (minimal uniform updates)
  - **Computational impact: essentially 0**

#### Optimization Parameters
- `shadingCloudOctaves`: Number of noise octaves (1-8, default: 2)
- `shadingCloudScale`: Frequency scale (higher = coarser, better performance)
- `shadingCloudWarpStrength`: Domain warp amount (0-0.5, lower = better performance)
- `shadingCloudContrast`: Contrast shaping (1.0 = standard)

#### Performance Recommendations
- **Maximum Performance**: Set `shadingCloudOctaves: 1`, increase `shadingCloudScale`
- **Balanced**: Current defaults (2 octaves) provide good quality/performance ratio
- **Maximum Quality**: Increase octaves to 4-6, reduce scale for finer detail
- **Zero Impact**: Disable with `useCloudBackground: false` for simple flat backgrounds

## Controls

### Keyboard Shortcuts
- **Arrow Keys**: Cycle through debug textures
- **R/r**: Toggle Rive on/off
- **P/p**: Toggle Pixi on/off  
- **T/t**: Toggle which layer is on top (Rive or Pixi)
- **S/s**: Show current state

### Performance Monitoring
- **1**: Detailed performance report (bottlenecks, recommendations)
- **2**: Clear all performance data
- **3**: Toggle performance monitoring on/off
- **4**: Toggle performance overlay visibility (hidden by default)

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
- Scene configuration and management through `src/scenes/landingPageScene.ts`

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