import * as PIXI from 'pixi.js';

/**
 * RenderTexturePerformanceMonitor - A drop-in performance monitoring module for PixiJS
 * 
 * Features:
 * - Monkey-patches renderer.render() to automatically track all render-to-texture calls
 * - CPU timing using performance.now()
 * - GPU timing using WebGL timer queries (EXT_disjoint_timer_query_webgl2) when available
 * - Human-readable labels via .label property on RenderTextures
 * - Chrome DevTools console logging with formatted output
 * - Frame grouping to identify slowest RTs per frame
 * - Graceful fallback to CPU-only timing when GPU queries aren't supported
 */

interface RenderCall {
    label: string;
    cpuStart: number;
    cpuEnd?: number;
    gpuQuery?: WebGLQuery;
    gpuStart?: number;
    gpuEnd?: number;
    isComplete: boolean;
    frameNumber: number; // Track which frame this call belongs to
}

interface FrameData {
    frameNumber: number;
    renderCalls: RenderCall[];
    totalCpuTime: number;
    totalGpuTime: number;
    startTime: number;
    endTime?: number;
}

export class RenderTexturePerformanceMonitor {
    private originalRender!: typeof PIXI.Renderer.prototype.render;
    private renderer: PIXI.Renderer;
    private gl: WebGL2RenderingContext;
    private timerQueryExtension: any;
    private isEnabled: boolean = true;
    private currentFrame: FrameData | null = null;
    private frameHistory: FrameData[] = [];
    private maxFrameHistory: number = 10;
    private frameCounter: number = 0;
    private pendingQueries: Map<WebGLQuery, { call: RenderCall; frameNumber: number }> = new Map();
    private logThreshold: number = 0.1; // Only log calls that take more than 0.1ms
    
    // Statistics tracking
    private totalCalls: number = 0;
    private totalCpuTime: number = 0;
    private totalGpuTime: number = 0;
    private labelStats: Map<string, { calls: number; totalCpu: number; totalGpu: number; avgCpu: number; avgGpu: number }> = new Map();
    
    // Visual overlay
    private displayElement!: HTMLElement;
    private updateInterval: number = 1000; // Update overlay every 1 second
    private lastUpdateTime: number = 0;
    private showOverlay: boolean = false; // Hidden by default
    
    // FPS and frame timing (from original PerformanceMonitor)
    private fpsFrameCount: number = 0;
    private fpsLastTime: number = performance.now();
    private frameTimes: number[] = [];
    private maxFrameTimeHistory: number = 60;
    private fpsUpdateInterval: number = 1000; // Update FPS every 1000ms
    
    // Memory tracking
    private memoryInfo: any = null;
    
    // Performance thresholds
    private slowFrameThreshold: number = 16.67; // 60 FPS = 16.67ms per frame
    private verySlowFrameThreshold: number = 33.33; // 30 FPS = 33.33ms per frame
    
    // Pipeline reference for automatic naming
    private pipeline?: any; // Will be set to RenderPipeline instance
    
    // Chrome DevTools Performance integration
    private enableChromeDevTools: boolean = false; // Disabled by default for performance
    private markCounter: number = 0;
    // Store recent GPU times per label for better timeline visualization
    private recentGpuTimes: Map<string, number> = new Map();

    constructor(renderer: PIXI.Renderer, pipeline?: any) {
        this.renderer = renderer;
        this.gl = renderer.gl as WebGL2RenderingContext;
        this.pipeline = pipeline;
        
        // Initialize memory tracking
        if ('memory' in performance) {
            this.memoryInfo = (performance as any).memory;
        }
        
        // Check for WebGL timer query support
        this.timerQueryExtension = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
        
        // WebGL timer queries are supported if timerQueryExtension is available
        
        // Create visual overlay
        this.createOverlay();
        
        this.initialize();
    }

    private initialize(): void {
        // Store the original render method
        this.originalRender = this.renderer.render.bind(this.renderer);
        
        // Monkey-patch the render method
        this.renderer.render = (displayObject: PIXI.DisplayObject, options?: PIXI.IRendererRenderOptions) => {
            return this.monitoredRender(displayObject, options);
        };
    }

    private createOverlay(): void {
        // Create overlay element
        this.displayElement = document.createElement('div');
        this.displayElement.style.position = 'fixed';
        this.displayElement.style.top = '10px'; // Position at top
        this.displayElement.style.right = '10px'; // Position at right
        this.displayElement.style.padding = '8px 12px';
        this.displayElement.style.background = 'rgba(0, 0, 0, 0.8)';
        this.displayElement.style.color = '#00ff44';
        this.displayElement.style.fontFamily = 'monospace';
        this.displayElement.style.fontSize = '11px';
        this.displayElement.style.lineHeight = '1.4';
        this.displayElement.style.borderRadius = '8px';
        this.displayElement.style.border = '1px solid #00ff44';
        this.displayElement.style.width = '350px';
        this.displayElement.style.height = 'calc(100vh - 20px)'; // Full viewport height minus top offset
        this.displayElement.style.overflowY = 'auto';
        this.displayElement.style.overflowX = 'hidden';
        this.displayElement.style.zIndex = '1000';
        this.displayElement.style.pointerEvents = 'none';
        this.displayElement.style.userSelect = 'none';
        this.displayElement.style.display = 'none'; // Initially hidden
        
        // Add title
        this.displayElement.innerHTML = `
            <div style="font-weight: bold; margin-bottom: 4px; color: #00ff44;">
                🎯 RenderTexture Monitor
            </div>
            <div style="color: #888; font-size: 10px;">
                Initializing...
            </div>
        `;
        
        document.body.appendChild(this.displayElement);
    }

    private updateOverlay(): void {
        if (!this.showOverlay) return;
        
        const now = performance.now();
        if (now - this.lastUpdateTime < this.updateInterval) return;
        
        this.lastUpdateTime = now;
        
        const stats = this.getStatistics();
        const recentFrames = this.frameHistory.slice(-3); // Show last 3 frames
        const fpsStats = this.getFpsAndFrameStats();
        
        let overlayContent = `
            <div style="font-weight: bold; margin-bottom: 6px; color: #00ff44; border-bottom: 1px solid #333; padding-bottom: 2px;">
                🎯 Performance Monitor
            </div>
        `;
        
        // Add FPS and frame statistics at the top
        overlayContent += `
            <div style="margin-bottom: 6px; font-size: 10px; color: #888; background: rgba(0,255,68,0.1); padding: 4px; border-radius: 3px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
                    <span style="color: #00ff44; font-weight: bold;">FPS: ${fpsStats.fps.toFixed(1)}</span>
                    <span style="color: #888;">Frame: ${fpsStats.avgFrameTime.toFixed(1)}ms</span>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 9px;">
                    <span>Range: ${fpsStats.minFrameTime.toFixed(1)}-${fpsStats.maxFrameTime.toFixed(1)}ms</span>
                    ${fpsStats.memoryText ? `<span>Mem: ${fpsStats.memoryText}</span>` : ''}
                </div>
                ${fpsStats.slowFrames > 0 ? `
                    <div style="font-size: 8px; color: #ffaa44; margin-top: 2px;">
                        Slow: ${fpsStats.slowFrames}/${this.frameTimes.length} (${fpsStats.verySlowFrames} very slow)
                    </div>
                ` : ''}
            </div>
        `;
        
        if (stats.totalCalls > 0) {
            // Render texture summary stats
            overlayContent += `
                <div style="margin-bottom: 6px; font-size: 10px; color: #888; border-top: 1px solid #333; padding-top: 4px;">
                    <div style="color: #00ff44; font-weight: bold; margin-bottom: 2px;">Render Textures:</div>
                    <div>Total Calls: ${stats.totalCalls}</div>
                    <div>Avg CPU: ${stats.avgCpuTime.toFixed(2)}ms | Avg GPU: ${stats.avgGpuTime > 0 ? stats.avgGpuTime.toFixed(2) + 'ms' : 'N/A'}</div>
                </div>
            `;
            
            // Show ALL render textures with detailed info in pipeline order
            const allLabels = this.getRenderTexturesInPipelineOrder(stats.labelStats);
            
            if (allLabels.length > 0) {
                overlayContent += `<div style="margin-top: 4px; color: #888; font-size: 10px; font-weight: bold;">Render Textures (${allLabels.length}):</div>`;
                
                for (const [label, labelStats] of allLabels) {
                    const cpuColor = labelStats.avgCpu > 5 ? '#ff4444' : labelStats.avgCpu > 2 ? '#ffaa44' : '#44ff44';
                    const gpuColor = labelStats.avgGpu > 5 ? '#ff4444' : labelStats.avgGpu > 2 ? '#ffaa44' : '#44ff44';
                    
                    // Calculate percentage of total time
                    const cpuPercentage = stats.totalCpuTime > 0 ? (labelStats.totalCpu / stats.totalCpuTime * 100) : 0;
                    const gpuPercentage = stats.totalGpuTime > 0 ? (labelStats.totalGpu / stats.totalGpuTime * 100) : 0;
                    
                    overlayContent += `
                        <div style="font-size: 9px; margin: 2px 0; padding: 2px 4px; background: rgba(0,255,68,0.1); border-radius: 2px;">
                            <div style="display: flex; justify-content: space-between; align-items: center;">
                                <span style="color: #00ff44; font-weight: bold;">${label}</span>
                                <span style="color: #888; font-size: 8px;">${labelStats.calls} calls</span>
                            </div>
                            <div style="display: flex; justify-content: space-between; margin-top: 1px;">
                                <span style="color: ${cpuColor};">CPU: ${labelStats.avgCpu.toFixed(2)}ms</span>
                                <span style="color: #666; font-size: 8px;">${cpuPercentage.toFixed(1)}%</span>
                            </div>
                            ${labelStats.avgGpu > 0 ? `
                                <div style="display: flex; justify-content: space-between;">
                                    <span style="color: ${gpuColor};">GPU: ${labelStats.avgGpu.toFixed(2)}ms</span>
                                    <span style="color: #666; font-size: 8px;">${gpuPercentage.toFixed(1)}%</span>
                                </div>
                            ` : ''}
                        </div>
                    `;
                }
            }
            
            // Show recent frame breakdown
            if (recentFrames.length > 0) {
                const latestFrame = recentFrames[recentFrames.length - 1];
                const frameTime = latestFrame.totalCpuTime + latestFrame.totalGpuTime;
                
                overlayContent += `
                    <div style="margin-top: 6px; color: #888; font-size: 10px; font-weight: bold; border-top: 1px solid #333; padding-top: 4px;">
                        Last Frame: ${frameTime.toFixed(1)}ms
                    </div>
                `;
                
                // Show individual render calls from the last frame in execution order
                if (latestFrame.renderCalls.length > 0) {
                    for (const call of latestFrame.renderCalls) { // Show ALL calls in execution order
                        const cpuTime = (call.cpuEnd || 0) - call.cpuStart;
                        const gpuTime = call.gpuEnd || 0;
                        const cpuColor = cpuTime > 5 ? '#ff4444' : cpuTime > 2 ? '#ffaa44' : '#44ff44';
                        const gpuColor = gpuTime > 5 ? '#ff4444' : gpuTime > 2 ? '#ffaa44' : '#44ff44';
                        
                        overlayContent += `
                            <div style="font-size: 8px; margin: 1px 0; padding: 1px 4px; background: rgba(0,0,0,0.3); border-radius: 1px;">
                                <span style="color: #00ff44;">${call.label}:</span>
                                <span style="color: ${cpuColor};">${cpuTime.toFixed(1)}ms</span>
                                ${gpuTime > 0 ? `<span style="color: ${gpuColor};">/${gpuTime.toFixed(1)}ms</span>` : ''}
                            </div>
                        `;
                    }
                }
            }
        } else {
            overlayContent += `
                <div style="color: #888; font-size: 10px; text-align: center; padding: 10px;">
                    No render calls yet...
                </div>
            `;
        }
        
        this.displayElement.innerHTML = overlayContent;
    }

    private monitoredRender(displayObject: PIXI.DisplayObject, options?: PIXI.IRendererRenderOptions): void {
        if (!this.isEnabled) {
            this.originalRender(displayObject, options);
            return;
        }

        const renderTexture = options?.renderTexture;
        const isRenderToTexture = !!renderTexture;
        
        // Start new frame if this is a screen render (no renderTexture)
        if (!isRenderToTexture && this.currentFrame) {
            this.finalizeFrame();
        }
        
        if (!isRenderToTexture) {
            this.startNewFrame();
        }

        // Create render call data
        const label = this.getRenderTextureLabel(renderTexture);
        const renderCall: RenderCall = {
            label,
            cpuStart: performance.now(),
            isComplete: false,
            frameNumber: this.frameCounter
        };

        // Chrome DevTools Performance integration
        const markId = `RT_${this.markCounter++}`;
        const cpuMarkStart = `${markId}_cpu_start`;
        const cpuMarkEnd = `${markId}_cpu_end`;
        const gpuMarkStart = `${markId}_gpu_start`;
        const gpuMarkEnd = `${markId}_gpu_end`;
        const cpuMeasureName = `⚡ ${label} (CPU)`;
        const gpuMeasureName = `🎨 ${label} (GPU est.)`;
        
        if (this.enableChromeDevTools && isRenderToTexture) {
            performance.mark(cpuMarkStart);
            performance.mark(gpuMarkStart); // Mark GPU start at the same time
        }

        // Start GPU timing if supported
        if (this.timerQueryExtension && isRenderToTexture) {
            const query = this.gl.createQuery();
            if (query) {
                renderCall.gpuQuery = query;
                this.gl.beginQuery(this.timerQueryExtension.TIME_ELAPSED_EXT, query);
                renderCall.gpuStart = performance.now();
            }
        }

        // Add to current frame
        if (this.currentFrame) {
            this.currentFrame.renderCalls.push(renderCall);
        }

        // Execute the original render
        this.originalRender(displayObject, options);

        // End timing
        renderCall.cpuEnd = performance.now();
        renderCall.isComplete = true;

        // End GPU timing if started
        if (this.timerQueryExtension && renderCall.gpuQuery && isRenderToTexture) {
            this.gl.endQuery(this.timerQueryExtension.TIME_ELAPSED_EXT);
            renderCall.gpuEnd = performance.now();
            this.pendingQueries.set(renderCall.gpuQuery, { call: renderCall, frameNumber: this.frameCounter });
        }
        
        // Create Chrome DevTools Performance measures
        if (this.enableChromeDevTools && isRenderToTexture) {
            // CPU measure (actual CPU time)
            performance.mark(cpuMarkEnd);
            try {
                performance.measure(cpuMeasureName, cpuMarkStart, cpuMarkEnd);
            } catch (e) {
                // Silently ignore if marks don't exist
            }
            
            // GPU measure (estimated based on previous frames)
            // Use recent GPU time for this label to create a more representative measure
            const estimatedGpuTime = this.recentGpuTimes.get(label) || 1.0; // Default 1ms if unknown
            
            // Create a synthetic end mark after the estimated GPU duration
            setTimeout(() => {
                try {
                    performance.mark(gpuMarkEnd);
                    performance.measure(gpuMeasureName, gpuMarkStart, gpuMarkEnd);
                } catch (e) {
                    // Silently ignore
                }
            }, estimatedGpuTime);
        }

        // Update frame totals and statistics
        if (this.currentFrame) {
            const cpuTime = renderCall.cpuEnd - renderCall.cpuStart;
            this.currentFrame.totalCpuTime += cpuTime;
            
            // Update statistics immediately with per-call times
            this.updateStatistics(renderCall.label, cpuTime, 0); // GPU time will be updated later when query completes
        }

        // Process pending GPU queries
        this.processPendingQueries();
        
        // Update overlay with current performance data
        this.updateOverlay();
    }

    private getRenderTextureLabel(renderTexture?: PIXI.RenderTexture): string {
        if (!renderTexture) {
            return 'Screen';
        }
        
        // Check for custom label property first
        if ((renderTexture as any).label) {
            return (renderTexture as any).label;
        }
        
        // Try to find the render texture in the pipeline's resource map
        if (this.pipeline && this.pipeline.resources) {
            for (const [name, texture] of this.pipeline.resources) {
                if (texture === renderTexture) {
                    return name;
                }
            }
        }
        
        return 'RenderTexture';
    }

    private getRenderTexturesInPipelineOrder(labelStats: Map<string, any>): Array<[string, any]> {
        if (!this.pipeline || !this.pipeline.resources) {
            // Fallback to original order if no pipeline
            return Array.from(labelStats.entries());
        }

        const orderedLabels: Array<[string, any]> = [];
        const processedLabels = new Set<string>();

        // First, add render textures in the order they appear in the pipeline's resource map
        for (const [name, texture] of this.pipeline.resources) {
            if (labelStats.has(name)) {
                orderedLabels.push([name, labelStats.get(name)]);
                processedLabels.add(name);
            }
        }

        // Then add any remaining render textures that weren't in the pipeline (like Screen, manually labeled ones, etc.)
        for (const [label, stats] of labelStats.entries()) {
            if (!processedLabels.has(label)) {
                orderedLabels.push([label, stats]);
            }
        }

        return orderedLabels;
    }

    private startNewFrame(): void {
        // Track FPS
        this.fpsFrameCount++;
        const now = performance.now();
        
        this.currentFrame = {
            frameNumber: this.frameCounter++,
            renderCalls: [],
            totalCpuTime: 0,
            totalGpuTime: 0,
            startTime: now
        };
    }

    private finalizeFrame(): void {
        if (!this.currentFrame) return;

        this.currentFrame.endTime = performance.now();
        
        // Track actual frame duration for FPS calculation
        const frameDuration = this.currentFrame.endTime - this.currentFrame.startTime;
        this.frameTimes.push(frameDuration);
        if (this.frameTimes.length > this.maxFrameTimeHistory) {
            this.frameTimes.shift();
        }
        
        // Process any remaining GPU queries
        this.processPendingQueries();
        
        // Log frame results
        this.logFrameResults(this.currentFrame);
        
        // Add to history
        this.frameHistory.push(this.currentFrame);
        if (this.frameHistory.length > this.maxFrameHistory) {
            this.frameHistory.shift();
        }
        
        this.currentFrame = null;
    }

    private processPendingQueries(): void {
        if (!this.timerQueryExtension || this.pendingQueries.size === 0) return;

        const completedQueries: WebGLQuery[] = [];
        
        for (const [query, queryData] of this.pendingQueries) {
            const available = this.gl.getQueryParameter(query, this.gl.QUERY_RESULT_AVAILABLE);
            if (available) {
                const gpuTime = this.gl.getQueryParameter(query, this.gl.QUERY_RESULT) / 1000000; // Convert to milliseconds
                
                // Update the render call with the actual GPU time
                queryData.call.gpuEnd = gpuTime;
                
                // Find the frame this query belongs to and update its GPU time
                const frame = this.frameHistory.find(f => f.frameNumber === queryData.frameNumber);
                if (frame) {
                    frame.totalGpuTime += gpuTime;
                }
                
                // Update GPU statistics for this render call
                this.updateGpuStatistics(queryData.call.label, gpuTime);
                
                this.gl.deleteQuery(query);
                completedQueries.push(query);
            }
        }
        
        // Remove completed queries
        for (const query of completedQueries) {
            this.pendingQueries.delete(query);
        }
    }

    private logFrameResults(frame: FrameData): void {
        if (frame.renderCalls.length === 0) return;

        // Sort render calls by CPU time (slowest first)
        const sortedCalls = [...frame.renderCalls].sort((a, b) => {
            const aTime = (a.cpuEnd || 0) - a.cpuStart;
            const bTime = (b.cpuEnd || 0) - b.cpuStart;
            return bTime - aTime;
        });

        // Frame results are now only logged when explicitly requested via logPerformanceReport()
    }

    private updateStatistics(label: string, cpuTime: number, gpuTime: number): void {
        this.totalCalls++;
        this.totalCpuTime += cpuTime;
        this.totalGpuTime += gpuTime;

        if (!this.labelStats.has(label)) {
            this.labelStats.set(label, {
                calls: 0,
                totalCpu: 0,
                totalGpu: 0,
                avgCpu: 0,
                avgGpu: 0
            });
        }

        const stats = this.labelStats.get(label)!;
        stats.calls++;
        stats.totalCpu += cpuTime;
        stats.totalGpu += gpuTime;
        stats.avgCpu = stats.totalCpu / stats.calls;
        stats.avgGpu = stats.totalGpu / stats.calls;
    }

    private updateGpuStatistics(label: string, gpuTime: number): void {
        if (!this.labelStats.has(label)) {
            return; // Should not happen, but safety check
        }

        // Update global GPU time
        this.totalGpuTime += gpuTime;

        // Update label-specific GPU stats
        const stats = this.labelStats.get(label)!;
        stats.totalGpu += gpuTime;
        stats.avgGpu = stats.totalGpu / stats.calls;
        
        // Store recent GPU time for Chrome DevTools timeline estimation
        this.recentGpuTimes.set(label, gpuTime);
    }

    private getFpsAndFrameStats(): { fps: number; avgFrameTime: number; minFrameTime: number; maxFrameTime: number; slowFrames: number; verySlowFrames: number; memoryText: string } {
        // Calculate frame stats from actual frame durations
        const avgFrameTime = this.frameTimes.length > 0 ? this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length : 0;
        const minFrameTime = this.frameTimes.length > 0 ? Math.min(...this.frameTimes) : 0;
        const maxFrameTime = this.frameTimes.length > 0 ? Math.max(...this.frameTimes) : 0;
        
        // Calculate FPS from average frame time (more accurate)
        const fps = avgFrameTime > 0 ? 1000 / avgFrameTime : 0;
        
        const slowFrames = this.frameTimes.filter(t => t > this.slowFrameThreshold).length;
        const verySlowFrames = this.frameTimes.filter(t => t > this.verySlowFrameThreshold).length;
        
        let memoryText = '';
        if (this.memoryInfo) {
            const usedMB = Math.round(this.memoryInfo.usedJSHeapSize / 1024 / 1024);
            const totalMB = Math.round(this.memoryInfo.totalJSHeapSize / 1024 / 1024);
            memoryText = `${usedMB}MB/${totalMB}MB`;
        }
        
        return { fps, avgFrameTime, minFrameTime, maxFrameTime, slowFrames, verySlowFrames, memoryText };
    }

    /**
     * Enable or disable monitoring
     */
    public setEnabled(enabled: boolean): void {
        this.isEnabled = enabled;
    }

    /**
     * Enable or disable Chrome DevTools Performance integration
     * When enabled, each render texture call will appear as TWO labeled entries
     * in Chrome's Performance profiler (User Timing section):
     * 
     * ⚡ [RenderTextureName] (CPU) - Shows actual CPU submission time (very short, ~microseconds)
     * 🎨 [RenderTextureName] (GPU est.) - Shows estimated GPU execution time (longer, ~milliseconds)
     * 
     * The GPU estimate is based on actual GPU timing from previous frames, giving you
     * a more representative view of the actual GPU workload for each render texture.
     * 
     * Usage:
     * 1. Enable this feature: monitor.setChromeDevToolsEnabled(true)
     * 2. Open Chrome DevTools > Performance tab
     * 3. Click Record, let it run, then Stop
     * 4. Look for entries with ⚡ (CPU) and 🎨 (GPU est.) in the Timings section
     */
    public setChromeDevToolsEnabled(enabled: boolean): void {
        this.enableChromeDevTools = enabled;
        if (enabled) {
            console.log('🎯 Chrome DevTools Performance integration enabled');
            console.log('   You will see TWO entries per render texture:');
            console.log('   ⚡ [Name] (CPU) - Command submission time (~microseconds)');
            console.log('   🎨 [Name] (GPU est.) - Actual GPU work time (~milliseconds)');
            console.log('   Open Performance tab > Record to see labeled entries');
        }
    }

    /**
     * Get Chrome DevTools integration state
     */
    public getChromeDevToolsEnabled(): boolean {
        return this.enableChromeDevTools;
    }

    /**
     * Show or hide the visual overlay
     */
    public setOverlayVisible(visible: boolean): void {
        this.showOverlay = visible;
        if (this.displayElement) {
            this.displayElement.style.display = visible ? 'block' : 'none';
        }
    }

    /**
     * Get the current overlay visibility state
     */
    public getOverlayVisible(): boolean {
        return this.showOverlay;
    }

    /**
     * Set the overlay update interval (in milliseconds)
     */
    public setUpdateInterval(interval: number): void {
        this.updateInterval = interval;
    }

    /**
     * Set the pipeline reference for automatic naming
     */
    public setPipeline(pipeline: any): void {
        this.pipeline = pipeline;
    }

    /**
     * Set the minimum time threshold for logging (in milliseconds)
     */
    public setLogThreshold(threshold: number): void {
        this.logThreshold = threshold;
    }

    /**
     * Get performance statistics
     */
    public getStatistics(): {
        totalCalls: number;
        totalCpuTime: number;
        totalGpuTime: number;
        avgCpuTime: number;
        avgGpuTime: number;
        labelStats: Map<string, any>;
        frameHistory: FrameData[];
    } {
        return {
            totalCalls: this.totalCalls,
            totalCpuTime: this.totalCpuTime,
            totalGpuTime: this.totalGpuTime,
            avgCpuTime: this.totalCalls > 0 ? this.totalCpuTime / this.totalCalls : 0,
            avgGpuTime: this.totalCalls > 0 ? this.totalGpuTime / this.totalCalls : 0,
            labelStats: new Map(this.labelStats),
            frameHistory: [...this.frameHistory]
        };
    }

    /**
     * Log comprehensive performance report
     */
    public logPerformanceReport(): void {
        const stats = this.getStatistics();
        
        console.group('🎯 RenderTexture Performance Report');
        console.log(`Total render calls: ${stats.totalCalls}`);
        console.log(`Total CPU time: ${stats.totalCpuTime.toFixed(2)}ms`);
        console.log(`Total GPU time: ${stats.totalGpuTime.toFixed(2)}ms`);
        console.log(`Average CPU time: ${stats.avgCpuTime.toFixed(2)}ms`);
        console.log(`Average GPU time: ${stats.avgGpuTime.toFixed(2)}ms`);
        
        if (stats.labelStats.size > 0) {
            console.group('📊 Per-Label Statistics (in pipeline order)');
            const allLabels = this.getRenderTexturesInPipelineOrder(stats.labelStats);
            
            for (const [label, labelStats] of allLabels) {
                const cpuPercentage = stats.totalCpuTime > 0 ? (labelStats.totalCpu / stats.totalCpuTime * 100) : 0;
                const gpuPercentage = stats.totalGpuTime > 0 ? (labelStats.totalGpu / stats.totalGpuTime * 100) : 0;
                
                console.log(`${label}:`);
                console.log(`  Calls: ${labelStats.calls}`);
                console.log(`  CPU: ${labelStats.avgCpu.toFixed(2)}ms avg (${labelStats.totalCpu.toFixed(2)}ms total, ${cpuPercentage.toFixed(1)}%)`);
                console.log(`  GPU: ${labelStats.avgGpu.toFixed(2)}ms avg (${labelStats.totalGpu.toFixed(2)}ms total, ${gpuPercentage.toFixed(1)}%)`);
                console.log(`  Impact: ${(labelStats.avgCpu * labelStats.calls).toFixed(2)}ms total impact`);
            }
            console.groupEnd();
        }
        
        if (stats.frameHistory.length > 0) {
            console.group('🖼️ Recent Frame Analysis');
            const recentFrames = stats.frameHistory.slice(-5);
            for (const frame of recentFrames) {
                const frameTime = frame.totalCpuTime + frame.totalGpuTime;
                console.log(`Frame ${frame.frameNumber}: ${frame.renderCalls.length} calls, ${frameTime.toFixed(2)}ms total`);
                console.log(`  CPU: ${frame.totalCpuTime.toFixed(2)}ms | GPU: ${frame.totalGpuTime.toFixed(2)}ms`);
                
                // Show individual render calls for this frame in execution order
                for (const call of frame.renderCalls) {
                    const cpuTime = (call.cpuEnd || 0) - call.cpuStart;
                    const gpuTime = call.gpuEnd || 0;
                    console.log(`    ${call.label}: ${cpuTime.toFixed(2)}ms CPU${gpuTime > 0 ? `, ${gpuTime.toFixed(2)}ms GPU` : ''}`);
                }
            }
            console.groupEnd();
        }
        
        console.groupEnd();
    }

    /**
     * Clear all performance data
     */
    public clear(): void {
        this.totalCalls = 0;
        this.totalCpuTime = 0;
        this.totalGpuTime = 0;
        this.labelStats.clear();
        this.frameHistory = [];
        this.frameCounter = 0;
        this.currentFrame = null;
        this.recentGpuTimes.clear();
        
        // Clean up pending queries
        for (const query of this.pendingQueries.keys()) {
            this.gl.deleteQuery(query);
        }
        this.pendingQueries.clear();
    }

    /**
     * Restore the original render method (cleanup)
     */
    public destroy(): void {
        if (this.originalRender) {
            this.renderer.render = this.originalRender;
        }
        
        // Clean up pending queries
        for (const query of this.pendingQueries.keys()) {
            this.gl.deleteQuery(query);
        }
        this.pendingQueries.clear();
        
        // Remove overlay from DOM
        if (this.displayElement && this.displayElement.parentNode) {
            this.displayElement.parentNode.removeChild(this.displayElement);
        }
    }
}

/**
 * Utility function to add a label to a RenderTexture
 */
export function labelRenderTexture(renderTexture: PIXI.RenderTexture, label: string): void {
    (renderTexture as any).label = label;
}

/**
 * Utility function to create a labeled RenderTexture
 */
export function createLabeledRenderTexture(options: any, label: string): PIXI.RenderTexture {
    const renderTexture = PIXI.RenderTexture.create(options);
    labelRenderTexture(renderTexture, label);
    return renderTexture;
}
