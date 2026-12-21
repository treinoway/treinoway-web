import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderHook, act, fireEvent } from '../test/test-utils';
import useStickToBottom from './useStickToBottom';

// Stubs window.matchMedia: only the 768px desktop query can match (reduced motion stays off).
const stubViewport = (isDesktop) => {
  vi.stubGlobal('matchMedia', vi.fn((query) => ({ matches: isDesktop && query === '(min-width: 768px)' })));
};

// Sets the window/document scroll metrics the hook reads on mobile.
const setWindowMetrics = ({ scrollY, innerHeight, scrollHeight }) => {
  Object.defineProperty(window, 'scrollY', { value: scrollY, writable: true, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: innerHeight, writable: true, configurable: true });
  Object.defineProperty(document.documentElement, 'scrollHeight', { value: scrollHeight, writable: true, configurable: true });
  Object.defineProperty(document.documentElement, 'scrollTop', { value: scrollY, writable: true, configurable: true });
};

// Sets the scroll metrics of an element (jsdom reports zero for all of them).
const setElementMetrics = (el, { scrollTop, clientHeight, scrollHeight }) => {
  Object.defineProperty(el, 'scrollTop', { value: scrollTop, writable: true, configurable: true });
  Object.defineProperty(el, 'clientHeight', { value: clientHeight, writable: true, configurable: true });
  Object.defineProperty(el, 'scrollHeight', { value: scrollHeight, writable: true, configurable: true });
};

// Appends a `.main-content` element with a spied scrollTo, as the Layout renders it.
const mountMainContent = () => {
  const mainContent = document.createElement('main');
  mainContent.className = 'main-content';
  mainContent.scrollTo = vi.fn();
  document.body.appendChild(mainContent);
  return mainContent;
};

describe('useStickToBottom page scroller', () => {
  let mainContent;

  beforeEach(() => {
    mainContent = mountMainContent();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb();
      return 1;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  });

  afterEach(() => {
    mainContent.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('desktop (.main-content scrolls)', () => {
    beforeEach(() => {
      stubViewport(true);
      setWindowMetrics({ scrollY: 0, innerHeight: 800, scrollHeight: 800 });
    });

    it('listens to scroll on .main-content and stops on unmount', () => {
      const addSpy = vi.spyOn(mainContent, 'addEventListener');
      const removeSpy = vi.spyOn(mainContent, 'removeEventListener');

      const { unmount } = renderHook(() => useStickToBottom());
      expect(addSpy).toHaveBeenCalledWith('scroll', expect.any(Function), { passive: true });

      unmount();
      expect(removeSpy).toHaveBeenCalledWith('scroll', expect.any(Function));
    });

    it('measures the distance from bottom on .main-content, not the window', () => {
      setElementMetrics(mainContent, { scrollTop: 0, clientHeight: 800, scrollHeight: 2000 });
      const { result } = renderHook(() => useStickToBottom({ threshold: 80 }));

      act(() => {
        result.current.onScroll();
      });

      expect(result.current.isNearBottom).toBe(false);
      expect(result.current.shouldFollow).toBe(false);
    });

    it('is near the bottom when .main-content is within the threshold even if the window is not', () => {
      setWindowMetrics({ scrollY: 0, innerHeight: 800, scrollHeight: 5000 });
      setElementMetrics(mainContent, { scrollTop: 1180, clientHeight: 800, scrollHeight: 2000 });
      const { result } = renderHook(() => useStickToBottom({ threshold: 80 }));

      act(() => {
        result.current.onScroll();
      });

      expect(result.current.isNearBottom).toBe(true);
      expect(result.current.shouldFollow).toBe(true);
    });

    it('updates when .main-content fires a scroll event', () => {
      setElementMetrics(mainContent, { scrollTop: 0, clientHeight: 800, scrollHeight: 2000 });
      const { result } = renderHook(() => useStickToBottom({ threshold: 80 }));

      act(() => {
        fireEvent.scroll(mainContent);
      });

      expect(result.current.isNearBottom).toBe(false);
    });

    it('scrollToBottom without a bottom ref scrolls .main-content to its scrollHeight', () => {
      setElementMetrics(mainContent, { scrollTop: 0, clientHeight: 800, scrollHeight: 2000 });
      const { result } = renderHook(() => useStickToBottom());

      act(() => {
        result.current.scrollToBottom({ behavior: 'smooth' });
      });

      expect(mainContent.scrollTo).toHaveBeenCalledWith({ top: 2000, behavior: 'smooth' });
      expect(window.scrollTo).not.toHaveBeenCalled();
      expect(result.current.isNearBottom).toBe(true);
    });
  });

  describe('mobile (the window scrolls)', () => {
    beforeEach(() => {
      stubViewport(false);
      setElementMetrics(mainContent, { scrollTop: 1180, clientHeight: 800, scrollHeight: 2000 });
    });

    it('does not listen to scroll on .main-content', () => {
      const addSpy = vi.spyOn(mainContent, 'addEventListener');

      renderHook(() => useStickToBottom());

      expect(addSpy).not.toHaveBeenCalled();
    });

    it('measures the distance from bottom on the window, ignoring .main-content', () => {
      setWindowMetrics({ scrollY: 0, innerHeight: 800, scrollHeight: 2000 });
      const { result } = renderHook(() => useStickToBottom({ threshold: 80 }));

      act(() => {
        result.current.onScroll();
      });

      expect(result.current.isNearBottom).toBe(false);
    });

    it('scrollToBottom without a bottom ref scrolls the window to the document scrollHeight', () => {
      setWindowMetrics({ scrollY: 0, innerHeight: 800, scrollHeight: 3000 });
      const { result } = renderHook(() => useStickToBottom());

      act(() => {
        result.current.scrollToBottom();
      });

      expect(window.scrollTo).toHaveBeenCalledWith({ top: 3000, behavior: 'auto' });
      expect(mainContent.scrollTo).not.toHaveBeenCalled();
    });
  });
});
