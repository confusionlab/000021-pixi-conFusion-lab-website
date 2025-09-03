export class PerformanceMonitor {
    private frameCount = 0;
    private lastTime = performance.now();

    constructor(private displayElement: HTMLElement, private interval = 1000) {}

    update(): void {
        this.frameCount++;
        const now = performance.now();
        const delta = now - this.lastTime;
        if (delta >= this.interval) {
            const fps = (this.frameCount * 1000) / delta;
            this.displayElement.textContent = `${fps.toFixed(1)} FPS`;
            this.frameCount = 0;
            this.lastTime = now;
        }
    }
}
