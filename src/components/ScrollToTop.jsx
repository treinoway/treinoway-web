import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { scrollPageTo } from '../utils/pageScroller';

// Resets the page scroll on every route change (window on mobile, `.main-content` from 768px); hash links keep their anchor.
const ScrollToTop = () => {
  const { pathname, hash } = useLocation();

  // why: layout effect so the reset lands before the new route paints (no one-frame flash at the stale offset); client-only SPA, no SSR.
  useLayoutEffect(() => {
    if (hash) return;
    scrollPageTo(0);
  }, [pathname, hash]);

  return null;
};

export default ScrollToTop;
