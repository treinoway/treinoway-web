import { useEffect } from 'react';

export const VISUAL_VIEWPORT_HEIGHT_VAR = '--visual-viewport-height';

// Writes the visual viewport height (the area left above the on-screen keyboard) onto `element`.
const writeViewportHeight = (element, viewport) => {
  element.style.setProperty(VISUAL_VIEWPORT_HEIGHT_VAR, `${viewport.height}px`);
};

// Brings the focused field of `element` back into view after the viewport shrank around it.
const revealFocusedField = (element) => {
  const focused = document.activeElement;
  if (focused && focused !== element && element.contains(focused)) focused.scrollIntoView?.({ block: 'nearest' });
};

/**
 * Mirrors `visualViewport.height` into `--visual-viewport-height` on the element in `ref` (sheets shrink above the keyboard).
 * @param {{ current: HTMLElement | null }} ref - Element that receives the custom property.
 */
const useVisualViewportHeight = (ref) => {
  useEffect(() => {
    const element = ref.current;
    const viewport = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!element || !viewport) return undefined;
    const handleResize = () => {
      writeViewportHeight(element, viewport);
      revealFocusedField(element);
    };
    writeViewportHeight(element, viewport);
    viewport.addEventListener('resize', handleResize);
    return () => viewport.removeEventListener('resize', handleResize);
  }, [ref]);
};

export default useVisualViewportHeight;
