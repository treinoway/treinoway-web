import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '../test/test-utils';
import { UiVersionProvider, useUiVersion } from './UiVersionContext';

const root = document.documentElement;
const STORAGE_KEY = 'treinoway:uiVersion';

// Renders the hook inside its provider.
const renderUiVersion = () => renderHook(() => useUiVersion(), { wrapper: UiVersionProvider });

describe('UiVersionContext', () => {
  beforeEach(() => {
    localStorage.clear();
    root.removeAttribute('data-ui');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    root.removeAttribute('data-ui');
  });

  it('starts classic, without the attribute, on the first visit', () => {
    const { result } = renderUiVersion();

    expect(result.current).toMatchObject({ uiVersion: 'classic', isNext: false });
    expect(root).not.toHaveAttribute('data-ui');
  });

  it('toggles to next and back, keeping state, storage and attribute together', () => {
    const { result } = renderUiVersion();

    act(() => result.current.toggleUiVersion());
    expect(result.current).toMatchObject({ uiVersion: 'next', isNext: true });
    expect(localStorage.getItem(STORAGE_KEY)).toBe('next');
    expect(root).toHaveAttribute('data-ui', 'next');

    act(() => result.current.toggleUiVersion());
    expect(result.current).toMatchObject({ uiVersion: 'classic', isNext: false });
    expect(localStorage.getItem(STORAGE_KEY)).not.toBe('next');
    expect(root).not.toHaveAttribute('data-ui');
  });

  it('setUiVersion chooses a version directly', () => {
    const { result } = renderUiVersion();

    act(() => result.current.setUiVersion('next'));

    expect(result.current.isNext).toBe(true);
    expect(localStorage.getItem(STORAGE_KEY)).toBe('next');
    expect(root).toHaveAttribute('data-ui', 'next');
  });

  it('restores a stored next', () => {
    localStorage.setItem(STORAGE_KEY, 'next');

    expect(renderUiVersion().result.current).toMatchObject({ uiVersion: 'next', isNext: true });
  });

  it('starts classic for an unknown stored value', () => {
    localStorage.setItem(STORAGE_KEY, 'v3');

    expect(renderUiVersion().result.current).toMatchObject({ uiVersion: 'classic', isNext: false });
  });

  it('still switches for the session when the storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    const { result } = renderUiVersion();
    expect(result.current.uiVersion).toBe('classic');

    act(() => result.current.toggleUiVersion());

    expect(result.current.isNext).toBe(true);
    expect(root).toHaveAttribute('data-ui', 'next');
  });

  it('is classic with no-op setters when there is no provider', () => {
    const { result } = renderHook(() => useUiVersion());

    act(() => {
      result.current.toggleUiVersion();
      result.current.setUiVersion('next');
    });

    expect(result.current).toMatchObject({ uiVersion: 'classic', isNext: false });
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(root).not.toHaveAttribute('data-ui');
  });
});
