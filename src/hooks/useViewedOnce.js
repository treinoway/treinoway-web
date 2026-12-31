import { useEffect, useRef } from 'react';

/**
 * Calls `onViewed` once, the first time half of the element is on screen (at once without IntersectionObserver).
 * @param {{ current: Element|null }} elementRef - element to watch
 * @param {(() => void)|null} onViewed - callback; null turns the tracking off
 */
const useViewedOnce = (elementRef, onViewed) => {
  const reportedRef = useRef(false);

  useEffect(() => {
    if (reportedRef.current || !onViewed) return undefined;
    const node = elementRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      reportedRef.current = true;
      onViewed();
      return undefined;
    }

    const observer = new IntersectionObserver((entries) => {
      if (reportedRef.current || !entries.some((entry) => entry.isIntersecting)) return;
      reportedRef.current = true;
      onViewed();
      observer.disconnect();
    }, { threshold: 0.5 });

    observer.observe(node);
    return () => observer.disconnect();
  }, [elementRef, onViewed]);
};

export default useViewedOnce;
