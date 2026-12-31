import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '../test/test-utils';
import useViewedOnce from './useViewedOnce';

const observers = [];

// Records each observer so a test can fire its callback.
class FakeObserver {
  // Keeps the callback and options for the test.
  constructor(callback, options) {
    Object.assign(this, { callback, options, observe: vi.fn(), disconnect: vi.fn() });
    observers.push(this);
  }
}

// Reports the element of the latest observer as visible or not.
const intersect = (isIntersecting) => act(() => observers.at(-1).callback([{ isIntersecting }]));

// Renders the hook over a stable ref.
const setup = (onViewed, node = document.createElement('div')) => {
  const ref = { current: node };
  return { ref, ...renderHook((props) => useViewedOnce(ref, props.onViewed), { initialProps: { onViewed } }) };
};

describe('useViewedOnce', () => {
  beforeEach(() => {
    observers.length = 0;
    vi.stubGlobal('IntersectionObserver', FakeObserver);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('watches for half of the element and waits until it shows', () => {
    const onViewed = vi.fn();
    const { ref } = setup(onViewed);
    expect(observers[0].options).toEqual({ threshold: 0.5 });
    expect(observers[0].observe).toHaveBeenCalledWith(ref.current);
    intersect(false);
    expect(onViewed).not.toHaveBeenCalled();
  });

  it('reports once and stops watching', () => {
    const onViewed = vi.fn();
    setup(onViewed);
    intersect(true);
    intersect(true);
    expect(onViewed).toHaveBeenCalledTimes(1);
    expect(observers[0].disconnect).toHaveBeenCalled();
  });

  it('calls only the latest callback and does not report again when it changes later', () => {
    const first = vi.fn();
    const second = vi.fn();
    const third = vi.fn();
    const { rerender } = setup(first);
    rerender({ onViewed: second });
    expect(observers[0].disconnect).toHaveBeenCalled();
    intersect(true);
    rerender({ onViewed: third });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(third).not.toHaveBeenCalled();
    expect(observers).toHaveLength(2);
  });

  it('stays off with a null callback and starts when one arrives', () => {
    const onViewed = vi.fn();
    const { rerender } = setup(null);
    expect(observers).toHaveLength(0);
    rerender({ onViewed });
    intersect(true);
    expect(onViewed).toHaveBeenCalledTimes(1);
  });

  it('stops watching on unmount without reporting', () => {
    const onViewed = vi.fn();
    const { unmount } = setup(onViewed);
    unmount();
    expect(observers[0].disconnect).toHaveBeenCalled();
    expect(onViewed).not.toHaveBeenCalled();
  });

  it('reports at once, a single time, without IntersectionObserver or without an element', () => {
    const withoutElement = vi.fn();
    setup(withoutElement, null);
    expect(withoutElement).toHaveBeenCalledTimes(1);

    vi.stubGlobal('IntersectionObserver', undefined);
    const onViewed = vi.fn();
    const { rerender } = setup(onViewed);
    rerender({ onViewed: () => onViewed() });
    expect(onViewed).toHaveBeenCalledTimes(1);
  });
});
