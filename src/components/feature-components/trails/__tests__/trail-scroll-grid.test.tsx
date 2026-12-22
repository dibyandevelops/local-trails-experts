import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TrailScrollGrid } from '../trail-scroll-grid';

afterEach(() => vi.unstubAllGlobals());

describe('TrailScrollGrid', () => {
  it('reveals cards when they enter the viewport', () => {
    let onIntersect: IntersectionObserverCallback = () => {};
    const observe = vi.fn();
    const unobserve = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback) { onIntersect = callback; }
      observe = observe;
      unobserve = unobserve;
      disconnect = disconnect;
    });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ top: window.innerHeight + 100 } as DOMRect);
    const { container, unmount } = render(
      <TrailScrollGrid resultsKey="one"><div data-trail-scroll-item>Trail</div></TrailScrollGrid>
    );
    const item = container.querySelector<HTMLElement>('[data-trail-scroll-item]')!;
    expect(item.dataset.reveal).toBe('pending');
    onIntersect([{ target: item, isIntersecting: true } as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
    expect(item.dataset.reveal).toBe('visible');
    expect(unobserve).toHaveBeenCalledWith(item);
    unmount();
    expect(disconnect).toHaveBeenCalled();
    rect.mockRestore();
  });
});
