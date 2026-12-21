import { describe, it, expect, vi } from 'vitest';
import { act, renderHook } from '../test/test-utils';
import usePhotoLoadRecovery from './usePhotoLoadRecovery';

const URL_A = 'https://files.test/a.jpg?sig=1';
const URL_B = 'https://files.test/b.jpg?sig=1';
const URL_A_RENEWED = 'https://files.test/a.jpg?sig=2';

// Refresh whose end the test controls: `resolve` and `reject` settle the promise every call returns
const deferredRefresh = () => {
  let resolve;
  let reject;
  const promise = new Promise((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { refresh: vi.fn(() => promise), resolve, reject };
};

// Reports a load error the way a frame does, without waiting for the refresh
const reportError = (result, url) =>
  act(() => {
    result.current.report(url).catch(() => {});
  });

describe('usePhotoLoadRecovery: before any error', () => {
  it('has no failed URL and does not refresh', () => {
    const refresh = vi.fn();
    const { result } = renderHook(() => usePhotoLoadRecovery(refresh));

    expect(result.current.hasFailed(URL_A)).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('usePhotoLoadRecovery: first error', () => {
  it('runs the refresh exactly once, however many photos fail while it runs', () => {
    const { refresh } = deferredRefresh();
    const { result } = renderHook(() => usePhotoLoadRecovery(refresh));

    reportError(result, URL_A);
    reportError(result, URL_B);
    reportError(result, URL_A);

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('shows no URL as failed while the refresh runs', () => {
    const { refresh } = deferredRefresh();
    const { result } = renderHook(() => usePhotoLoadRecovery(refresh));

    reportError(result, URL_A);
    reportError(result, URL_B);

    expect(result.current.hasFailed(URL_A)).toBe(false);
    expect(result.current.hasFailed(URL_B)).toBe(false);
  });

  it('shows the URLs that errored as failed once the refresh ends, and no other', async () => {
    const { refresh, resolve } = deferredRefresh();
    const { result } = renderHook(() => usePhotoLoadRecovery(refresh));
    reportError(result, URL_A);
    reportError(result, URL_B);

    await act(async () => {
      resolve();
    });

    expect(result.current.hasFailed(URL_A)).toBe(true);
    expect(result.current.hasFailed(URL_B)).toBe(true);
    expect(result.current.hasFailed(URL_A_RENEWED)).toBe(false);
  });

  it('calls the refresh of the latest render', async () => {
    const first = vi.fn().mockResolvedValue();
    const latest = vi.fn().mockResolvedValue();
    const { result, rerender } = renderHook(({ refresh }) => usePhotoLoadRecovery(refresh), { initialProps: { refresh: first } });
    rerender({ refresh: latest });

    await act(() => result.current.report(URL_A));

    expect(latest).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });
});

describe('usePhotoLoadRecovery: error after the refresh', () => {
  it('marks the renewed URL as failed at once and does not refresh again', async () => {
    const refresh = vi.fn().mockResolvedValue();
    const { result } = renderHook(() => usePhotoLoadRecovery(refresh));
    await act(() => result.current.report(URL_A));
    expect(result.current.hasFailed(URL_A_RENEWED)).toBe(false);

    await act(() => result.current.report(URL_A_RENEWED));

    expect(result.current.hasFailed(URL_A_RENEWED)).toBe(true);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

describe('usePhotoLoadRecovery: refresh that fails', () => {
  it('still marks the URLs that errored as failed and never refreshes again', async () => {
    const { refresh, reject } = deferredRefresh();
    const { result } = renderHook(() => usePhotoLoadRecovery(refresh));
    reportError(result, URL_A);

    await act(async () => {
      reject(new Error('network'));
    });
    reportError(result, URL_B);

    expect(result.current.hasFailed(URL_A)).toBe(true);
    expect(result.current.hasFailed(URL_B)).toBe(true);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('does not reject the report, so a frame that ignores its result leaves no unhandled rejection', async () => {
    const refresh = vi.fn().mockRejectedValue(new Error('network'));
    const { result } = renderHook(() => usePhotoLoadRecovery(refresh));
    let outcome;

    await act(async () => {
      outcome = await result.current.report(URL_A).then(() => 'resolved', () => 'rejected');
    });

    expect(outcome).toBe('resolved');
  });
});
