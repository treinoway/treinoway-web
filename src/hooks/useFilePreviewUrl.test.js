import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '../test/test-utils';
import useFilePreviewUrl from './useFilePreviewUrl';

const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;

describe('useFilePreviewUrl', () => {
  let counter;

  beforeEach(() => {
    counter = 0;
    URL.createObjectURL = vi.fn(() => {
      counter += 1;
      return `blob:preview-${counter}`;
    });
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
  });

  it('starts with no URL', () => {
    const { result } = renderHook(() => useFilePreviewUrl());

    expect(result.current[0]).toBeNull();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('creates an object URL for the selected file', () => {
    const file = new File(['a'], 'a.png', { type: 'image/png' });
    const { result } = renderHook(() => useFilePreviewUrl());

    act(() => result.current[1](file));

    expect(URL.createObjectURL).toHaveBeenCalledWith(file);
    expect(result.current[0]).toBe('blob:preview-1');
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  });

  it('revokes the previous URL when the file changes', () => {
    const { result } = renderHook(() => useFilePreviewUrl());

    act(() => result.current[1](new File(['a'], 'a.png')));
    act(() => result.current[1](new File(['b'], 'b.png')));

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview-1');
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:preview-2');
    expect(result.current[0]).toBe('blob:preview-2');
  });

  it('clears the URL and revokes it when the file is set to null', () => {
    const { result } = renderHook(() => useFilePreviewUrl());

    act(() => result.current[1](new File(['a'], 'a.png')));
    act(() => result.current[1](null));

    expect(result.current[0]).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview-1');
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it('revokes the current URL on unmount', () => {
    const { result, unmount } = renderHook(() => useFilePreviewUrl());

    act(() => result.current[1](new File(['a'], 'a.png')));
    unmount();

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview-1');
  });

  it('does not revoke anything on unmount without a file', () => {
    const { unmount } = renderHook(() => useFilePreviewUrl());

    unmount();

    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  });
});
