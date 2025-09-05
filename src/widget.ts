import { mountPixiRive } from './main';

declare global {
  interface Window {
    pixiRiveWidget?: {
      initPixiRiveWidgets: () => void;
    };
  }
}

declare const __DEV__: boolean;

export function initPixiRiveWidgets(): void {
  const nodes = document.querySelectorAll('[data-pixi-rive]');
  nodes.forEach((node) => {
    if (!(node instanceof HTMLElement)) return;
    mountPixiRive(node);
  });
}

// Expose a tiny global for the embed to call
if (typeof window !== 'undefined') {
  window.pixiRiveWidget = {
    initPixiRiveWidgets,
  };
}

// In dev, auto-initialize for convenience on the demo index.html
if (typeof __DEV__ !== 'undefined' && __DEV__) {
  window.addEventListener('load', () => initPixiRiveWidgets());
}


