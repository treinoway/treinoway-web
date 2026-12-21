import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getPageScroller, scrollPageTo, PAGE_SCROLLER_DESKTOP_QUERY } from './pageScroller';

// Stubs window.matchMedia so only the desktop query matches when `isDesktop` is true.
const stubViewport = (isDesktop) => {
  const matchMedia = vi.fn((query) => ({ matches: isDesktop && query === PAGE_SCROLLER_DESKTOP_QUERY }));
  vi.stubGlobal('matchMedia', matchMedia);
  return matchMedia;
};

// Appends a `.main-content` element with a spied scrollTo, as the Layout renders it.
const mountMainContent = () => {
  const mainContent = document.createElement('main');
  mainContent.className = 'main-content';
  mainContent.scrollTo = vi.fn();
  document.body.appendChild(mainContent);
  return mainContent;
};

describe('pageScroller', () => {
  let mainContent;

  beforeEach(() => {
    mainContent = mountMainContent();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });

  afterEach(() => {
    mainContent.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('getPageScroller', () => {
    it('returns .main-content when the desktop query matches', () => {
      const matchMedia = stubViewport(true);

      expect(getPageScroller()).toBe(mainContent);
      expect(matchMedia).toHaveBeenCalledWith('(min-width: 768px)');
    });

    it('returns null on mobile (the window scrolls)', () => {
      stubViewport(false);

      expect(getPageScroller()).toBeNull();
    });

    it('returns null when matchMedia is unavailable', () => {
      vi.stubGlobal('matchMedia', undefined);

      expect(getPageScroller()).toBeNull();
    });

    it('returns null on desktop when there is no .main-content (no layout)', () => {
      stubViewport(true);
      mainContent.remove();

      expect(getPageScroller()).toBeNull();
    });
  });

  describe('scrollPageTo', () => {
    it('scrolls .main-content on desktop, not the window', () => {
      stubViewport(true);

      scrollPageTo(120, 'smooth');

      expect(mainContent.scrollTo).toHaveBeenCalledWith({ top: 120, behavior: 'smooth' });
      expect(window.scrollTo).not.toHaveBeenCalled();
    });

    it('scrolls the window on mobile, not .main-content', () => {
      stubViewport(false);

      scrollPageTo(300, 'smooth');

      expect(window.scrollTo).toHaveBeenCalledWith({ top: 300, behavior: 'smooth' });
      expect(mainContent.scrollTo).not.toHaveBeenCalled();
    });

    it('defaults the behavior to auto', () => {
      stubViewport(false);

      scrollPageTo(0);

      expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
    });
  });
});
