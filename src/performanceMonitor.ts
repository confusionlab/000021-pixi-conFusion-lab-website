export class PerformanceMonitor {
    private frameCount = 0;
    private lastTime = performance.now();
    private frameTimes: number[] = [];
    private maxFrameTimeHistory = 60; // Keep last 60 frames for analysis
    
    // Performance marks for different code sections
    private sectionTimings: Map<string, number[]> = new Map();
    private currentSection: string | null = null;
    private sectionStartTime: number = 0;
    
    // Memory tracking
    private memoryInfo: any = null;
    
    // Performance thresholds
    private slowFrameThreshold = 16.67; // 60 FPS = 16.67ms per frame
    private verySlowFrameThreshold = 33.33; // 30 FPS = 33.33ms per frame

    constructor(private displayElement: HTMLElement, private interval = 1000) {
        // Try to get memory info if available
        if ('memory' in performance) {
            this.memoryInfo = (performance as any).memory;
        }
    }

    update(): void {
        this.frameCount++;
        const now = performance.now();
        const delta = now - this.lastTime;
        
        // Track frame time for performance analysis
        this.frameTimes.push(delta);
        if (this.frameTimes.length > this.maxFrameTimeHistory) {
            this.frameTimes.shift();
        }
        
        if (delta >= this.interval) {
            const fps = (this.frameCount * 1000) / delta;
            const avgFrameTime = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
            const maxFrameTime = Math.max(...this.frameTimes);
            const minFrameTime = Math.min(...this.frameTimes);
            
            // Count slow frames
            const slowFrames = this.frameTimes.filter(t => t > this.slowFrameThreshold).length;
            const verySlowFrames = this.frameTimes.filter(t => t > this.verySlowFrameThreshold).length;
            
            // Get memory info if available
            let memoryText = '';
            if (this.memoryInfo) {
                const usedMB = Math.round(this.memoryInfo.usedJSHeapSize / 1024 / 1024);
                const totalMB = Math.round(this.memoryInfo.totalJSHeapSize / 1024 / 1024);
                memoryText = ` | Mem: ${usedMB}MB/${totalMB}MB`;
            }
            
            // Display performance metrics
            this.displayElement.innerHTML = `
                <div style="font-family: monospace; font-size: 12px; line-height: 1.4;">
                    <div>FPS: ${fps.toFixed(1)}</div>
                    <div>Frame Time: ${avgFrameTime.toFixed(2)}ms (${minFrameTime.toFixed(1)}-${maxFrameTime.toFixed(1)})</div>
                    <div>Slow Frames: ${slowFrames}/${this.frameTimes.length} (${verySlowFrames} very slow)</div>
                    ${memoryText}
                </div>
            `;
            
            // Log performance warnings
            if (avgFrameTime > this.slowFrameThreshold) {
                console.warn(`Performance Warning: Average frame time ${avgFrameTime.toFixed(2)}ms exceeds 16.67ms (60 FPS)`);
            }
            if (verySlowFrames > 0) {
                console.warn(`Performance Warning: ${verySlowFrames} very slow frames detected (>33.33ms)`);
            }
            
            this.frameCount = 0;
            this.lastTime = now;
        }
    }

    // Start timing a code section
    startSection(sectionName: string): void {
        if (this.currentSection) {
            this.endSection(); // End previous section if any
        }
        this.currentSection = sectionName;
        this.sectionStartTime = performance.now();
    }

    // End timing a code section
    endSection(): void {
        if (this.currentSection && this.sectionStartTime > 0) {
            const duration = performance.now() - this.sectionStartTime;
            
            if (!this.sectionTimings.has(this.currentSection)) {
                this.sectionTimings.set(this.currentSection, []);
            }
            
            const timings = this.sectionTimings.get(this.currentSection)!;
            timings.push(duration);
            
            // Keep only last 100 measurements
            if (timings.length > 100) {
                timings.shift();
            }
            
            // Log slow sections
            if (duration > this.slowFrameThreshold) {
                console.warn(`Slow section detected: ${this.currentSection} took ${duration.toFixed(2)}ms`);
            }
            
            this.currentSection = null;
            this.sectionStartTime = 0;
        }
    }

    // Get performance report for a specific section
    getSectionReport(sectionName: string): { avg: number; min: number; max: number; count: number } | null {
        const timings = this.sectionTimings.get(sectionName);
        if (!timings || timings.length === 0) return null;
        
        const avg = timings.reduce((a, b) => a + b, 0) / timings.length;
        const min = Math.min(...timings);
        const max = Math.max(...timings);
        
        return { avg, min, max, count: timings.length };
    }

    // Get overall performance report
    getOverallReport(): { sections: Map<string, any>; frameStats: any; memory: any } {
        const sections = new Map<string, any>();
        
        for (const [sectionName, timings] of this.sectionTimings) {
            if (timings.length > 0) {
                const avg = timings.reduce((a, b) => a + b, 0) / timings.length;
                const min = Math.min(...timings);
                const max = Math.max(...timings);
                sections.set(sectionName, { avg, min, max, count: timings.length });
            }
        }
        
        const frameStats = {
            avg: this.frameTimes.length > 0 ? this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length : 0,
            min: this.frameTimes.length > 0 ? Math.min(...this.frameTimes) : 0,
            max: this.frameTimes.length > 0 ? Math.max(...this.frameTimes) : 0,
            count: this.frameTimes.length,
            slowFrames: this.frameTimes.filter(t => t > this.slowFrameThreshold).length,
            verySlowFrames: this.frameTimes.filter(t => t > this.verySlowFrameThreshold).length
        };
        
        return { sections, frameStats, memory: this.memoryInfo };
    }

    // Log detailed performance report to console
    logPerformanceReport(): void {
        const report = this.getOverallReport();
        
        console.group('🔍 Performance Report');
        console.log('Frame Statistics:', report.frameStats);
        
        if (report.sections.size > 0) {
            console.group('Section Timings:');
            for (const [sectionName, stats] of report.sections) {
                console.log(`${sectionName}: ${stats.avg.toFixed(2)}ms avg (${stats.min.toFixed(1)}-${stats.max.toFixed(1)}) - ${stats.count} samples`);
            }
            console.groupEnd();
        }
        
        if (report.memory) {
            console.log('Memory Usage:', {
                used: `${Math.round(report.memory.usedJSHeapSize / 1024 / 1024)}MB`,
                total: `${Math.round(report.memory.totalJSHeapSize / 1024 / 1024)}MB`,
                limit: `${Math.round(report.memory.jsHeapSizeLimit / 1024 / 1024)}MB`
            });
        }
        console.groupEnd();
    }

    // Clear all performance data
    clear(): void {
        this.frameTimes = [];
        this.sectionTimings.clear();
        this.currentSection = null;
        this.sectionStartTime = 0;
    }
}

// Utility function to wrap a function with performance timing
export function withPerformanceTiming<T extends (...args: any[]) => any>(
    monitor: PerformanceMonitor,
    sectionName: string,
    fn: T
): T {
    return ((...args: any[]) => {
        monitor.startSection(sectionName);
        try {
            return fn(...args);
        } finally {
            monitor.endSection();
        }
    }) as T;
}

// Utility function to measure performance of async functions
export async function withAsyncPerformanceTiming<T>(
    monitor: PerformanceMonitor,
    sectionName: string,
    fn: () => Promise<T>
): Promise<T> {
    monitor.startSection(sectionName);
    try {
        return await fn();
    } finally {
        monitor.endSection();
    }
}
