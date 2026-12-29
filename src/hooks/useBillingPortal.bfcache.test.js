import { act, renderHook } from '../test/test-utils';
import useBillingPortal from './useBillingPortal';
import { useToast } from '../contexts/ToastContext';
import { openBillingPortal } from '../api/platformPlan';
import { STRIPE_PORTAL_URL, stubLocationAssign } from '../test/platformPlanFixtures';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/platformPlan', () => ({ openBillingPortal: vi.fn() }));

let assign;

// Fires the `pageshow` the browser sends when the page is shown again; `persisted` is true when it comes back from the back/forward cache.
const firePageShow = (persisted) => {
  const event = new Event('pageshow');
  Object.defineProperty(event, 'persisted', { value: persisted });
  act(() => {
    window.dispatchEvent(event);
  });
};

describe('useBillingPortal back from the portal through the back/forward cache', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    assign = stubLocationAssign();
    openBillingPortal.mockResolvedValue({ url: STRIPE_PORTAL_URL });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('stops opening when the page is restored from the cache', async () => {
    const { result } = renderHook(() => useBillingPortal());
    await act(() => result.current.open());
    expect(result.current.opening).toBe(true);
    expect(assign).toHaveBeenCalledWith(STRIPE_PORTAL_URL);

    firePageShow(true);

    expect(result.current.opening).toBe(false);
  });

  it('keeps opening on a pageshow that is not a restore from the cache', async () => {
    const { result } = renderHook(() => useBillingPortal());
    await act(() => result.current.open());

    firePageShow(false);

    expect(result.current.opening).toBe(true);
  });
});
