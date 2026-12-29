import { act, renderHook } from '../test/test-utils';
import usePageRestore from './usePageRestore';

// Fires a real `pageshow` on window, restored from the back/forward cache or not.
const firePageShow = (persisted) => {
  act(() => {
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted }));
  });
};

describe('usePageRestore', () => {
  let onRestore;

  beforeEach(() => {
    vi.restoreAllMocks();
    onRestore = vi.fn();
  });

  it('does not call onRestore on mount', () => {
    renderHook(() => usePageRestore(onRestore));

    expect(onRestore).not.toHaveBeenCalled();
  });

  it('calls onRestore when the page is restored from the back/forward cache', () => {
    renderHook(() => usePageRestore(onRestore));

    firePageShow(true);

    expect(onRestore).toHaveBeenCalledTimes(1);
  });

  it('calls onRestore again on each restore', () => {
    renderHook(() => usePageRestore(onRestore));

    firePageShow(true);
    firePageShow(true);

    expect(onRestore).toHaveBeenCalledTimes(2);
  });

  it('ignores a pageshow that is a fresh load, not a restore', () => {
    renderHook(() => usePageRestore(onRestore));

    firePageShow(false);

    expect(onRestore).not.toHaveBeenCalled();
  });

  it('ignores other window events', () => {
    renderHook(() => usePageRestore(onRestore));

    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    });

    expect(onRestore).not.toHaveBeenCalled();
  });

  it('calls the latest onRestore passed on re-render, not the first one', () => {
    const first = vi.fn();
    const latest = vi.fn();
    const { rerender } = renderHook(({ callback }) => usePageRestore(callback), {
      initialProps: { callback: first },
    });

    rerender({ callback: latest });
    firePageShow(true);

    expect(latest).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it('subscribes to pageshow only once across re-renders', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    const { rerender } = renderHook(({ callback }) => usePageRestore(callback), {
      initialProps: { callback: vi.fn() },
    });

    rerender({ callback: vi.fn() });
    rerender({ callback: vi.fn() });

    expect(addSpy.mock.calls.filter(([type]) => type === 'pageshow')).toHaveLength(1);
  });

  it('removes its pageshow listener on unmount and stops calling onRestore', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const { unmount } = renderHook(() => usePageRestore(onRestore));
    const [, handler] = addSpy.mock.calls.find(([type]) => type === 'pageshow');

    unmount();
    firePageShow(true);

    expect(removeSpy).toHaveBeenCalledWith('pageshow', handler);
    expect(onRestore).not.toHaveBeenCalled();
  });
});
