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
        // Create performance display element
        ctx.displayElement = document.createElement('div');
        ctx.displayElement.id = 'performance-monitor';
        ctx.displayElement.style.cssText = `
            position: fixed;
            top: 10px;
            right: 10px;
            background: rgba(0, 0, 0, 0.8);
            color: #00ff00;
            padding: 10px;
            border-radius: 5px;
            font-family: monospace;
            font-size: 12px;
            z-index: 1000;
            pointer-events: none;
            user-select: none;
        `;
        document.body.appendChild(ctx.displayElement);

        // Initialize the main performance monitor
        ctx.performanceMonitor = new PerformanceMonitor(ctx.displayElement);

        // Initialize render texture performance monitor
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
    
    const isVisible = ctx.renderTextureMonitor.getStatistics().totalCalls > 0; // Simple check
    ctx.renderTextureMonitor.setOverlayVisible(!isVisible);
    return !isVisible;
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
    
    // Remove display element
    if (ctx.displayElement && ctx.displayElement.parentNode) {
        ctx.displayElement.parentNode.removeChild(ctx.displayElement);
    }
    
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
