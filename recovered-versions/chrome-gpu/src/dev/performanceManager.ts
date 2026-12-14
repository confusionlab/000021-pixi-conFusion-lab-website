import * as PIXI from 'pixi.js';
import { PerformanceMonitor, withPerformanceTiming, withAsyncPerformanceTiming } from './performanceMonitor';

export interface PerformanceManagerContext {
    performanceMonitor?: PerformanceMonitor;
    renderTextureMonitor?: any; // Type will be resolved dynamically in dev mode
    displayElement?: HTMLElement;
}

/**
 * Creates a performance manager context for handling all performance monitoring.
 */
export function createPerformanceManager(): PerformanceManagerContext {
    return {
        performanceMonitor: undefined,
        renderTextureMonitor: undefined,
        displayElement: undefined,
    };
}

/**
 * Initializes the performance monitoring system.
 */
export async function initializePerformanceManager(
    app: PIXI.Application,
    ctx: PerformanceManagerContext,
    pipeline?: any
): Promise<void> {
    if (!__DEV__) return;

    try {
        // Initialize render texture performance monitor (general FPS monitor removed)
        const { RenderTexturePerformanceMonitor } = await import('./renderTexturePerformanceMonitor');
        ctx.renderTextureMonitor = new RenderTexturePerformanceMonitor(app.renderer as PIXI.Renderer);
        
        // Set the pipeline reference after initialization
        if (pipeline) {
            ctx.renderTextureMonitor.setPipeline(pipeline);
        }

        console.log('📊 Performance monitoring system initialized');
    } catch (error) {
        console.warn('Failed to load performance monitoring system:', error);
    }
}

/**
 * Updates the performance monitoring system (call this every frame).
 */
export function updatePerformanceManager(ctx: PerformanceManagerContext): void {
    if (!__DEV__ || !ctx.performanceMonitor) return;
    
    ctx.performanceMonitor.update();
}

/**
 * Starts timing a performance section.
 */
export function startPerformanceSection(ctx: PerformanceManagerContext, sectionName: string): void {
    if (!__DEV__ || !ctx.performanceMonitor) return;
    
    ctx.performanceMonitor.startSection(sectionName);
}

/**
 * Ends timing a performance section.
 */
export function endPerformanceSection(ctx: PerformanceManagerContext): void {
    if (!__DEV__ || !ctx.performanceMonitor) return;
    
    ctx.performanceMonitor.endSection();
}

/**
 * Logs a detailed performance report.
 */
export function logPerformanceReport(ctx: PerformanceManagerContext): void {
    if (!__DEV__ || !ctx.performanceMonitor) return;
    
    ctx.performanceMonitor.logPerformanceReport();
}

/**
 * Clears all performance data.
 */
export function clearPerformanceData(ctx: PerformanceManagerContext): void {
    if (!__DEV__ || !ctx.performanceMonitor) return;
    
    ctx.performanceMonitor.clear();
}

/**
 * Toggles performance monitoring on/off.
 */
export function togglePerformanceMonitoring(ctx: PerformanceManagerContext): boolean {
    if (!__DEV__ || !ctx.renderTextureMonitor) return false;
    
    const stats = ctx.renderTextureMonitor.getStatistics();
    const newState = stats.totalCalls === 0; // If no calls yet, enable it
    ctx.renderTextureMonitor.setEnabled(newState);
    return newState;
}

/**
 * Toggles performance overlay visibility.
 */
export function togglePerformanceOverlay(ctx: PerformanceManagerContext): boolean {
    if (!__DEV__ || !ctx.renderTextureMonitor) return false;
    
    // Get current overlay state and toggle it
    const currentState = ctx.renderTextureMonitor.getOverlayVisible();
    const newState = !currentState;
    ctx.renderTextureMonitor.setOverlayVisible(newState);
    return newState;
}

/**
 * Enables Chrome DevTools Performance integration.
 * When enabled, render texture calls appear as labeled entries in Chrome's Performance profiler.
 * 
 * Usage:
 * 1. Call this function: enableChromeDevToolsPerformance(ctx, true)
 * 2. Open Chrome DevTools > Performance tab
 * 3. Click Record, let it run, then Stop
 * 4. Look for entries labeled "🎨 [RenderTextureName]" in the Timings section
 */
export function enableChromeDevToolsPerformance(ctx: PerformanceManagerContext, enabled: boolean): boolean {
    if (!__DEV__ || !ctx.renderTextureMonitor) return false;
    
    ctx.renderTextureMonitor.setChromeDevToolsEnabled(enabled);
    return enabled;
}

/**
 * Gets the current state of Chrome DevTools Performance integration.
 */
export function getChromeDevToolsPerformanceEnabled(ctx: PerformanceManagerContext): boolean {
    if (!__DEV__ || !ctx.renderTextureMonitor) return false;
    
    return ctx.renderTextureMonitor.getChromeDevToolsEnabled();
}

/**
 * Wraps a function with performance timing.
 */
export function withPerformanceTimingWrapper<T extends (...args: any[]) => any>(
    ctx: PerformanceManagerContext,
    sectionName: string,
    fn: T
): T {
    if (!__DEV__ || !ctx.performanceMonitor) return fn;
    
    return withPerformanceTiming(ctx.performanceMonitor, sectionName, fn);
}

/**
 * Wraps an async function with performance timing.
 */
export async function withAsyncPerformanceTimingWrapper<T>(
    ctx: PerformanceManagerContext,
    sectionName: string,
    fn: () => Promise<T>
): Promise<T> {
    if (!__DEV__ || !ctx.performanceMonitor) return await fn();
    
    return await withAsyncPerformanceTiming(ctx.performanceMonitor, sectionName, fn);
}

/**
 * Handles resize events for the performance monitoring system.
 */
export function handlePerformanceResize(ctx: PerformanceManagerContext): void {
    if (!__DEV__ || !ctx.displayElement) return;
    
    // Performance display element positioning is handled by CSS
    // No specific resize handling needed for the performance monitor
}

/**
 * Cleans up the performance monitoring system.
 */
export function cleanupPerformanceManager(ctx: PerformanceManagerContext): void {
    if (!__DEV__) return;
    
    // Clean up render texture monitor
    if (ctx.renderTextureMonitor) {
        ctx.renderTextureMonitor.destroy();
    }
    
    // Clear performance data
    if (ctx.performanceMonitor) {
        ctx.performanceMonitor.clear();
    }
}

/**
 * Gets performance statistics from the monitoring system.
 */
export function getPerformanceStatistics(ctx: PerformanceManagerContext): any {
    if (!__DEV__ || !ctx.performanceMonitor) return null;
    
    return ctx.performanceMonitor.getOverallReport();
}

/**
 * Gets render texture performance statistics.
 */
export function getRenderTextureStatistics(ctx: PerformanceManagerContext): any {
    if (!__DEV__ || !ctx.renderTextureMonitor) return null;
    
    return ctx.renderTextureMonitor.getStatistics();
}

declare const __DEV__: boolean;
