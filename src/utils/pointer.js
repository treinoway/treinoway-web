// Media query of a touch-first device (finger as the primary pointer).
export const COARSE_POINTER_QUERY = '(pointer: coarse)';

// True when the primary pointer is coarse (touch), where focusing a text field on open would raise the keyboard; false where matchMedia is unavailable.
export const isCoarsePointer = () =>
  typeof window !== 'undefined'
  && typeof window.matchMedia === 'function'
  && window.matchMedia(COARSE_POINTER_QUERY).matches;
