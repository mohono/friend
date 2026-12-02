import '@testing-library/jest-dom/vitest';

// jsdom never loads index.html, so mirror the document attributes the real page ships with.
document.documentElement.lang = 'fa';
document.documentElement.dir = 'rtl';
document.documentElement.dataset.theme = 'light';

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

if (!('ResizeObserver' in globalThis)) {
  // framer-motion's layout animations need it.
  globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
}

// jsdom has no matchMedia, and the app reads the system theme through it.
window.matchMedia ??= (query: string) =>
  ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }) as unknown as MediaQueryList;
