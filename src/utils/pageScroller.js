// Viewport from which `.main-content` is its own scroll container (mirrors the `.main-content` rule in index.css).
export const PAGE_SCROLLER_DESKTOP_QUERY = '(min-width: 768px)';

// True when the desktop query matches; false where matchMedia is unavailable (window scrolls).
const isDesktopViewport = () =>
  typeof window.matchMedia === 'function' && window.matchMedia(PAGE_SCROLLER_DESKTOP_QUERY).matches;

// The element that scrolls the page: `.main-content` from 768px, or null when the window scrolls (mobile, no layout).
export const getPageScroller = () => (isDesktopViewport() ? document.querySelector('.main-content') : null);

// Scrolls whatever scrolls the page (the `.main-content` element or the window) to `top`.
export const scrollPageTo = (top, behavior = 'auto') => {
  const target = getPageScroller() ?? window;
  target.scrollTo({ top, behavior });
};
