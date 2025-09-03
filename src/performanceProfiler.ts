import { PerformanceMonitor } from './performanceMonitor';

/**
 * Performance Profiler - A comprehensive tool for identifying performance bottlenecks
 * 
 * Features:
 * - Automatic timing of code sections
 * - Bottleneck detection and ranking
 * - Memory usage tracking
 * - Performance regression detection
 * - Easy integration with existing code
 */

export class PerformanceProfiler {
    private monitor: PerformanceMonitor;
    private sectionStack: string[] = [];
    private sectionStartTimes: Map<string, number> = new Map();
    private performanceData: Map<string, {
        totalTime: number;
        callCount: number;
        avgTime: number;
        minTime: number;
        maxTime: number;
        lastCallTime: number;
    }> = new Map();
    
    private isEnabled: boolean = true;
    private logThreshold: number = 5; // Only log sections that take more than 5ms

    constructor(monitor: PerformanceMonitor) {
        this.monitor = monitor;
    }

    /**
     * Start profiling a code section
     */
    startSection(sectionName: string): void {
        if (!this.isEnabled) return;
        
        const startTime = performance.now();
        this.sectionStack.push(sectionName);
        this.sectionStartTimes.set(sectionName, startTime);
        
        // Also use the monitor's section timing
        this.monitor.startSection(sectionName);
    }

    /**
     * End profiling a code section
     */
    endSection(sectionName?: string): void {
        if (!this.isEnabled) return;
        
        const sectionToEnd = sectionName || this.sectionStack[this.sectionStack.length - 1];
        if (!sectionToEnd) return;
        
        const startTime = this.sectionStartTimes.get(sectionToEnd);
        if (!startTime) return;
        
        const endTime = performance.now();
        const duration = endTime - startTime;
        
        // Update performance data
        if (!this.performanceData.has(sectionToEnd)) {
            this.performanceData.set(sectionToEnd, {
                totalTime: 0,
                callCount: 0,
                avgTime: 0,
                minTime: Infinity,
                maxTime: 0,
                lastCallTime: 0
            });
        }
        
        const data = this.performanceData.get(sectionToEnd)!;
        data.totalTime += duration;
        data.callCount++;
        data.avgTime = data.totalTime / data.callCount;
        data.minTime = Math.min(data.minTime, duration);
        data.maxTime = Math.max(data.maxTime, duration);
        data.lastCallTime = duration;
        
        // Remove from stack and timing map
        const stackIndex = this.sectionStack.lastIndexOf(sectionToEnd);
        if (stackIndex !== -1) {
            this.sectionStack.splice(stackIndex, 1);
        }
        this.sectionStartTimes.delete(sectionToEnd);
        
        // Log slow sections
        if (duration > this.logThreshold) {
            console.warn(`🐌 Slow section: ${sectionToEnd} took ${duration.toFixed(2)}ms`);
        }
        
        // End monitor section
        this.monitor.endSection();
    }

    /**
     * Profile a function execution
     */
    profileFunction<T>(sectionName: string, fn: () => T): T {
        this.startSection(sectionName);
        try {
            return fn();
        } finally {
            this.endSection(sectionName);
        }
    }

    /**
     * Profile an async function execution
     */
    async profileAsyncFunction<T>(sectionName: string, fn: () => Promise<T>): Promise<T> {
        this.startSection(sectionName);
        try {
            return await fn();
        } finally {
            this.endSection(sectionName);
        }
    }

    /**
     * Get performance ranking (bottlenecks first)
     */
    getPerformanceRanking(): Array<{
        section: string;
        avgTime: number;
        totalTime: number;
        callCount: number;
        impact: number; // Impact score (avgTime * callCount)
    }> {
        const ranking: Array<{
            section: string;
            avgTime: number;
            totalTime: number;
            callCount: number;
            impact: number;
        }> = [];
        
        for (const [section, data] of this.performanceData) {
            ranking.push({
                section,
                avgTime: data.avgTime,
                totalTime: data.totalTime,
                callCount: data.callCount,
                impact: data.avgTime * data.callCount
            });
        }
        
        // Sort by impact (highest first - biggest bottlenecks)
        return ranking.sort((a, b) => b.impact - a.impact);
    }

    /**
     * Get detailed performance report
     */
    getDetailedReport(): {
        summary: {
            totalSections: number;
            totalTime: number;
            totalCalls: number;
            avgTimePerCall: number;
        };
        bottlenecks: Array<{
            section: string;
            avgTime: number;
            totalTime: number;
            callCount: number;
            impact: number;
            percentage: number;
        }>;
        recommendations: string[];
    } {
        const ranking = this.getPerformanceRanking();
        const totalTime = ranking.reduce((sum, item) => sum + item.totalTime, 0);
        
        const bottlenecks = ranking.map(item => ({
            ...item,
            percentage: totalTime > 0 ? (item.totalTime / totalTime) * 100 : 0
        }));
        
        const recommendations: string[] = [];
        
        // Generate recommendations based on performance data
        for (const item of bottlenecks.slice(0, 5)) { // Top 5 bottlenecks
            if (item.avgTime > 16.67) { // More than 16.67ms (60 FPS threshold)
                recommendations.push(`🚨 ${item.section}: Consider optimizing - avg ${item.avgTime.toFixed(2)}ms per call`);
            } else if (item.callCount > 1000) {
                recommendations.push(`⚡ ${item.section}: High call count (${item.callCount}) - consider batching or reducing frequency`);
            } else if (item.percentage > 20) {
                recommendations.push(`📊 ${item.section}: High impact (${item.percentage.toFixed(1)}% of total time) - prioritize optimization`);
            }
        }
        
        return {
            summary: {
                totalSections: ranking.length,
                totalTime,
                totalCalls: ranking.reduce((sum, item) => sum + item.callCount, 0),
                avgTimePerCall: totalTime > 0 ? totalTime / ranking.reduce((sum, item) => sum + item.callCount, 0) : 0
            },
            bottlenecks,
            recommendations
        };
    }

    /**
     * Log comprehensive performance report
     */
    logDetailedReport(): void {
        const report = this.getDetailedReport();
        
        console.group('🔍 PERFORMANCE PROFILER REPORT');
        
        console.group('📊 Summary');
        console.log(`Total Sections: ${report.summary.totalSections}`);
        console.log(`Total Time: ${report.summary.totalTime.toFixed(2)}ms`);
        console.log(`Total Calls: ${report.summary.totalCalls}`);
        console.log(`Avg Time Per Call: ${report.summary.avgTimePerCall.toFixed(2)}ms`);
        console.groupEnd();
        
        console.group('🐌 Top Bottlenecks (by impact)');
        report.bottlenecks.slice(0, 10).forEach((item, index) => {
            const emoji = index < 3 ? '🚨' : index < 5 ? '⚠️' : '📊';
            console.log(`${emoji} ${item.section}: ${item.avgTime.toFixed(2)}ms avg, ${item.callCount} calls, ${item.percentage.toFixed(1)}% impact`);
        });
        console.groupEnd();
        
        if (report.recommendations.length > 0) {
            console.group('💡 Optimization Recommendations');
            report.recommendations.forEach(rec => console.log(rec));
            console.groupEnd();
        }
        
        console.groupEnd();
    }

    /**
     * Enable/disable profiling
     */
    setEnabled(enabled: boolean): void {
        this.isEnabled = enabled;
    }

    /**
     * Set logging threshold
     */
    setLogThreshold(threshold: number): void {
        this.logThreshold = threshold;
    }

    /**
     * Clear all performance data
     */
    clear(): void {
        this.performanceData.clear();
        this.sectionStack = [];
        this.sectionStartTimes.clear();
    }

    /**
     * Get current profiling state
     */
    getState(): {
        isEnabled: boolean;
        activeSections: string[];
        dataSize: number;
    } {
        return {
            isEnabled: this.isEnabled,
            activeSections: [...this.sectionStack],
            dataSize: this.performanceData.size
        };
    }
}

// Decorator for profiling class methods
export function Profile(sectionName?: string) {
    return function (target: any, propertyName: string, descriptor: PropertyDescriptor) {
        const method = descriptor.value;
        const name = sectionName || `${target.constructor.name}.${propertyName}`;
        
        descriptor.value = function (...args: any[]) {
            // Try to get profiler instance from the class
            const profiler = (this as any).profiler || (this as any).performanceProfiler;
            if (profiler && profiler instanceof PerformanceProfiler) {
                return profiler.profileFunction(name, () => method.apply(this, args));
            }
            return method.apply(this, args);
        };
        
        return descriptor;
    };
}

// Decorator for profiling async class methods
export function ProfileAsync(sectionName?: string) {
    return function (target: any, propertyName: string, descriptor: PropertyDescriptor) {
        const method = descriptor.value;
        const name = sectionName || `${target.constructor.name}.${propertyName}`;
        
        descriptor.value = async function (...args: any[]) {
            // Try to get profiler instance from the class
            const profiler = (this as any).profiler || (this as any).performanceProfiler;
            if (profiler && profiler instanceof PerformanceProfiler) {
                return await profiler.profileAsyncFunction(name, () => method.apply(this, args));
            }
            return await method.apply(this, args);
        };
        
        return descriptor;
    };
}

// Utility function for profiling any function
export function profileFunction<T>(profiler: PerformanceProfiler, sectionName: string, fn: () => T): T {
    return profiler.profileFunction(sectionName, fn);
}

// Utility function for profiling any async function
export function profileAsyncFunction<T>(profiler: PerformanceProfiler, sectionName: string, fn: () => Promise<T>): Promise<T> {
    return profiler.profileAsyncFunction(sectionName, fn);
}
