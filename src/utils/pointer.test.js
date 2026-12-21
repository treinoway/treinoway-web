import { describe, it, expect, vi, afterEach } from 'vitest';
import { COARSE_POINTER_QUERY, isCoarsePointer } from './pointer';

// Stubs window.matchMedia so only the coarse-pointer query reports `coarse`.
const stubMatchMedia = (coarse) => {
  const matchMedia = vi.fn((query) => ({ matches: query === COARSE_POINTER_QUERY ? coarse : false, media: query }));
  vi.stubGlobal('matchMedia', matchMedia);
  return matchMedia;
};

describe('isCoarsePointer', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is true on a touch device and asks for "(pointer: coarse)"', () => {
    const matchMedia = stubMatchMedia(true);

    expect(isCoarsePointer()).toBe(true);
    expect(matchMedia).toHaveBeenCalledWith('(pointer: coarse)');
  });

  it('is false with a mouse (fine pointer)', () => {
    stubMatchMedia(false);

    expect(isCoarsePointer()).toBe(false);
  });

  it('is false when matchMedia is unavailable', () => {
    vi.stubGlobal('matchMedia', undefined);

    expect(isCoarsePointer()).toBe(false);
  });
});
