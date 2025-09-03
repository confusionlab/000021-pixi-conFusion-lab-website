# RenderTexture Performance Monitor Usage

This document explains how to use the `RenderTexturePerformanceMonitor` module for automatic performance tracking of render-to-texture operations in your PixiJS application.

## Features

- **Automatic Monitoring**: Monkey-patches `renderer.render()` to automatically track all render-to-texture calls
- **CPU Timing**: Uses `performance.now()` for precise CPU timing
- **GPU Timing**: Uses WebGL timer queries (`EXT_disjoint_timer_query_webgl2`) when available
- **Human-Readable Labels**: Assign custom labels to RenderTextures via `.label` property
- **Chrome DevTools Integration**: Logs formatted performance data to console
- **Frame Grouping**: Groups render calls by frame to identify bottlenecks
- **Graceful Fallback**: Falls back to CPU-only timing when GPU queries aren't supported

## Basic Usage

### 1. Initialize the Monitor

```typescript
import { RenderTexturePerformanceMonitor, labelRenderTexture } from './renderTexturePerformanceMonitor';

// Initialize the monitor (automatically monkey-patches renderer.render)
const monitor = new RenderTexturePerformanceMonitor(app.renderer);

// If you have a pipeline with a resource map, set it for automatic naming
monitor.setPipeline(pipeline);
```

### 2. Automatic Naming (Recommended)

The monitor automatically gets render texture names from your pipeline's resource map:

```typescript
// If you have a pipeline with registered resources like:
pipeline.registerResource('rtBlob', renderTexture);
pipeline.registerResource('rtComposite', renderTexture);
pipeline.registerResource('rtBlurred', renderTexture);

// The monitor will automatically use these names: 'rtBlob', 'rtComposite', 'rtBlurred'
```

### 3. Manual Labeling (Optional)

You can also manually label render textures if needed:

```typescript
// Create a labeled RenderTexture
const rtBlur = PIXI.RenderTexture.create({ width: 800, height: 600 });
labelRenderTexture(rtBlur, 'BlurRT');

// Or create with label directly
const rtComposite = createLabeledRenderTexture(
    { width: 800, height: 600 }, 
    'CompositeRT'
);
```

### 4. Monitor Performance

The monitor automatically tracks all render calls. You'll see output like:

```
[CPU] BlurRT: 1.23 ms
[GPU] BlurRT: 0.85 ms
[CPU] CompositeRT: 2.45 ms
[GPU] CompositeRT: 1.92 ms
```

### 5. Visual Overlay

The monitor automatically creates a visual overlay that shows real-time performance data:

```typescript
// The overlay is created automatically and shows:
// - Total render calls
// - Average CPU/GPU times
// - Top 3 slowest render textures (color-coded)
// - Recent frame information

// Control overlay visibility
monitor.setOverlayVisible(false); // Hide overlay
monitor.setOverlayVisible(true);  // Show overlay

// Adjust update frequency (default: 1000ms)
monitor.setUpdateInterval(500); // Update every 500ms
```

### 6. Get Performance Reports

```typescript
// Log comprehensive performance report
monitor.logPerformanceReport();

// Get statistics programmatically
const stats = monitor.getStatistics();
console.log(`Total render calls: ${stats.totalCalls}`);
console.log(`Average CPU time: ${stats.avgCpuTime.toFixed(2)}ms`);
```

## Keyboard Shortcuts (in the demo app)

- **5**: Show render texture performance report
- **6**: Toggle render texture monitoring on/off
- **7**: Toggle render texture overlay visibility

## API Reference

### RenderTexturePerformanceMonitor

#### Constructor
```typescript
new RenderTexturePerformanceMonitor(renderer: PIXI.Renderer)
```

#### Methods

- `setEnabled(enabled: boolean)`: Enable/disable monitoring
- `setPipeline(pipeline: any)`: Set pipeline reference for automatic naming
- `setOverlayVisible(visible: boolean)`: Show/hide the visual overlay
- `setUpdateInterval(interval: number)`: Set overlay update interval (ms)
- `setLogThreshold(threshold: number)`: Set minimum time threshold for logging (ms)
- `getStatistics()`: Get performance statistics
- `logPerformanceReport()`: Log comprehensive report to console
- `clear()`: Clear all performance data
- `destroy()`: Restore original render method and cleanup

### Utility Functions

- `labelRenderTexture(renderTexture: PIXI.RenderTexture, label: string)`: Add label to existing RenderTexture
- `createLabeledRenderTexture(options: any, label: string)`: Create labeled RenderTexture

## Visual Overlay

The monitor creates a detailed overlay positioned below the main performance monitor:

```
🎯 RenderTexture Monitor
Total Calls: 1250
Avg CPU: 12.35ms | Avg GPU: 8.79ms

Render Textures:
┌─────────────────────────────────┐
│ CompositeRT              250 calls │
│ CPU: 2.45ms              15.2%     │
│ GPU: 1.92ms              12.8%     │
└─────────────────────────────────┘
┌─────────────────────────────────┐
│ BlurRT                  500 calls │
│ CPU: 1.23ms              8.1%     │
│ GPU: 0.85ms              5.7%     │
└─────────────────────────────────┘
┌─────────────────────────────────┐
│ CombinedMain            500 calls │
│ CPU: 0.89ms              5.9%     │
│ GPU: 0.67ms              4.5%     │
└─────────────────────────────────┘

Last Frame: 16.7ms
  CompositeRT: 2.5ms/1.9ms
  BlurRT: 1.2ms/0.8ms
  CombinedMain: 0.9ms/0.7ms
  CombinedShading: 0.8ms/0.6ms
```

**Color Coding:**
- 🟢 **Green**: Fast (< 2ms)
- 🟡 **Yellow**: Moderate (2-5ms)  
- 🔴 **Red**: Slow (> 5ms)

**Information Displayed:**
- **Total calls** and **average times** for all render textures
- **ALL render texture cards** in **pipeline order** (static order for easy comparison over time):
  - Number of calls
  - Average CPU/GPU times
  - Percentage of total rendering time
- **Complete last frame breakdown** showing ALL individual render call times in **execution order**
- **Real-time updates** every second
- **Full-height scrollable overlay** (full viewport height) to accommodate all render textures
- **Consistent ordering** - render textures appear in the same order every time for easy performance comparison

## Example Output

### Individual Render Calls
```
[CPU] BlurRT: 1.23 ms
[GPU] BlurRT: 0.85 ms
[CPU] CompositeRT: 2.45 ms
[GPU] CompositeRT: 1.92 ms
```

### Frame Summary (when multiple calls per frame)
```
📊 Frame 42 Summary (16.67ms total)
Total CPU: 12.34ms | Total GPU: 8.76ms
Render calls: 4
```

### Performance Report
```
🎯 RenderTexture Performance Report
Total render calls: 1250
Total CPU time: 15432.10ms
Total GPU time: 10987.45ms
Average CPU time: 12.35ms
Average GPU time: 8.79ms

📊 Per-Label Statistics
CompositeRT: 250 calls, 2.45ms avg CPU, 1.92ms avg GPU
BlurRT: 500 calls, 1.23ms avg CPU, 0.85ms avg GPU
CombinedMain: 500 calls, 0.89ms avg CPU, 0.67ms avg GPU

🖼️ Recent Frame Analysis
Frame 1248: 4 calls, 16.67ms total, 12.34ms CPU, 8.76ms GPU
Frame 1249: 4 calls, 15.23ms total, 11.45ms CPU, 7.89ms GPU
```

## Integration with Existing Code

The monitor is designed to be a drop-in solution. Simply initialize it once and it will automatically track all render-to-texture operations without requiring changes to your existing render calls.

```typescript
// Your existing code continues to work unchanged
app.renderer.render(container, { renderTexture: rtBlur });
app.renderer.render(container, { renderTexture: rtComposite });

// The monitor automatically tracks these calls
```

## Performance Considerations

- The monitor adds minimal overhead (~0.01-0.05ms per render call)
- GPU timing queries are asynchronous and don't block rendering
- Memory usage is minimal (stores only recent frame history)
- Can be disabled at runtime if needed

## Browser Compatibility

- **CPU Timing**: Works in all modern browsers
- **GPU Timing**: Requires WebGL2 and `EXT_disjoint_timer_query_webgl2` extension
- **Fallback**: Automatically falls back to CPU-only timing when GPU queries aren't supported
