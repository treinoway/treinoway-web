import { MemoryRouter, useLocation } from 'react-router-dom';
import { act, renderHook } from '../test/test-utils';
import useCheckoutReturn from './useCheckoutReturn';
import { useToast } from '../contexts/ToastContext';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));

const SUCCESS_TOAST = 'Assinatura concluída.';
const CANCEL_TOAST = 'Pagamento não concluído. Seu plano continua o mesmo.';

let showToast;

// Renders the hook under a router at `route`, exposing its result and the current location; `props` can change through `rerender`.
const renderAt = (route, props) => renderHook(
  (current) => ({ ...useCheckoutReturn(current), location: useLocation() }),
  {
    initialProps: props,
    wrapper: ({ children }) => <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>,
  },
);

// Moves the fake clock and lets every promise and render that follows it settle.
const advance = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));

// Query string the router holds now.
const searchOf = (result) => result.current.location.search;

describe('useCheckoutReturn', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('toast and query string', () => {
    it('shows the success toast once and removes ?checkout=success, keeping the path', async () => {
      const { result } = renderAt('/assinatura?checkout=success', { checkoutPending: false, refresh: vi.fn() });
      await advance(0);

      expect(showToast).toHaveBeenCalledTimes(1);
      expect(showToast).toHaveBeenCalledWith(SUCCESS_TOAST, 'success');
      expect(result.current.location.pathname).toBe('/assinatura');
      expect(searchOf(result)).toBe('');
    });

    it('shows a neutral info toast for ?checkout=cancel and removes the param', async () => {
      const { result } = renderAt('/assinatura?checkout=cancel', { checkoutPending: false, refresh: vi.fn() });
      await advance(0);

      expect(showToast).toHaveBeenCalledTimes(1);
      expect(showToast).toHaveBeenCalledWith(CANCEL_TOAST, 'info');
      expect(searchOf(result)).toBe('');
    });

    it('keeps the other query params when it removes ?checkout=', async () => {
      const { result } = renderAt('/assinatura?checkout=success&from=email', { checkoutPending: false, refresh: vi.fn() });
      await advance(0);

      expect(searchOf(result)).toBe('?from=email');
    });

    it('shows no toast for an unknown ?checkout= value, and still removes it', async () => {
      const { result } = renderAt('/assinatura?checkout=whatever', { checkoutPending: true, refresh: vi.fn() });
      await advance(0);

      expect(showToast).not.toHaveBeenCalled();
      expect(searchOf(result)).toBe('');
      expect(result.current.confirming).toBe(false);
    });

    it('does nothing without the param: no toast, URL untouched, not confirming', async () => {
      const refresh = vi.fn();
      const { result } = renderAt('/assinatura?from=email', { checkoutPending: true, refresh });
      await advance(15_000);

      expect(showToast).not.toHaveBeenCalled();
      expect(searchOf(result)).toBe('?from=email');
      expect(result.current.confirming).toBe(false);
      expect(refresh).not.toHaveBeenCalled();
    });

    it('never shows the toast again when the page re-renders with new props', async () => {
      const { rerender } = renderAt('/assinatura?checkout=success', { checkoutPending: false, refresh: vi.fn() });
      await advance(0);

      rerender({ checkoutPending: true, refresh: vi.fn() });
      rerender({ checkoutPending: false, refresh: vi.fn() });
      await advance(0);

      expect(showToast).toHaveBeenCalledTimes(1);
    });
  });

  describe('confirming the payment after a success', () => {
    it('is confirming while the checkout is still pending, and re-reads the plan a few times then stops', async () => {
      const refresh = vi.fn().mockResolvedValue(undefined);
      const { result } = renderAt('/assinatura?checkout=success', { checkoutPending: true, refresh });
      await advance(0);

      expect(result.current.confirming).toBe(true);
      expect(refresh).not.toHaveBeenCalled();

      await advance(12_000);
      const readsAfterPolling = refresh.mock.calls.length;
      await advance(60_000);

      expect(readsAfterPolling).toBeGreaterThanOrEqual(3);
      expect(refresh).toHaveBeenCalledTimes(readsAfterPolling);
      expect(result.current.confirming).toBe(true);
    });

    it('stops confirming and polling as soon as the checkout is no longer pending', async () => {
      const refresh = vi.fn().mockResolvedValue(undefined);
      const { result, rerender } = renderAt('/assinatura?checkout=success', { checkoutPending: true, refresh });
      await advance(3_000);
      expect(refresh).toHaveBeenCalledTimes(1);

      rerender({ checkoutPending: false, refresh });
      await advance(60_000);

      expect(result.current.confirming).toBe(false);
      expect(refresh).toHaveBeenCalledTimes(1);
    });

    it('calls the latest refresh it was given, not the one of the first render', async () => {
      const firstRefresh = vi.fn().mockResolvedValue(undefined);
      const latestRefresh = vi.fn().mockResolvedValue(undefined);
      const { rerender } = renderAt('/assinatura?checkout=success', { checkoutPending: true, refresh: firstRefresh });
      await advance(0);

      rerender({ checkoutPending: true, refresh: latestRefresh });
      await advance(3_000);

      expect(latestRefresh).toHaveBeenCalledTimes(1);
      expect(firstRefresh).not.toHaveBeenCalled();
    });

    it('does not confirm nor poll when the plan is already paid on return', async () => {
      const refresh = vi.fn();
      const { result } = renderAt('/assinatura?checkout=success', { checkoutPending: false, refresh });
      await advance(15_000);

      expect(result.current.confirming).toBe(false);
      expect(refresh).not.toHaveBeenCalled();
    });

    it('does not confirm nor poll after a cancel, even with a pending checkout', async () => {
      const refresh = vi.fn();
      const { result } = renderAt('/assinatura?checkout=cancel', { checkoutPending: true, refresh });
      await advance(15_000);

      expect(result.current.confirming).toBe(false);
      expect(refresh).not.toHaveBeenCalled();
    });

    it('stops polling when the page unmounts', async () => {
      const refresh = vi.fn().mockResolvedValue(undefined);
      const { unmount } = renderAt('/assinatura?checkout=success', { checkoutPending: true, refresh });
      await advance(0);

      unmount();
      await advance(15_000);

      expect(refresh).not.toHaveBeenCalled();
    });
  });
});
