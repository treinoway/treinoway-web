import { act, renderHook, waitFor } from '../test/test-utils';
import useBillingPortal from './useBillingPortal';
import { useToast } from '../contexts/ToastContext';
import { openBillingPortal } from '../api/platformPlan';
import { makeApiError, RAW_SERVER_MESSAGE, STRIPE_PORTAL_URL, stubLocationAssign } from '../test/platformPlanFixtures';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/platformPlan', () => ({ openBillingPortal: vi.fn() }));

const PORTAL_FAILED = 'Não foi possível abrir a página de pagamento. Tente de novo.';
const OFFLINE = 'Sem conexão com o servidor. Verifique sua internet e tente novamente.';

let showToast;
let assign;

describe('useBillingPortal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    assign = stubLocationAssign();
    openBillingPortal.mockResolvedValue({ url: STRIPE_PORTAL_URL });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is not opening before open() is called and asks for nothing', () => {
    const { result } = renderHook(() => useBillingPortal());

    expect(result.current.opening).toBe(false);
    expect(openBillingPortal).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });

  it('asks for a portal session and sends the browser to its URL in the same tab', async () => {
    const { result } = renderHook(() => useBillingPortal());

    await act(() => result.current.open());

    expect(openBillingPortal).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledWith(STRIPE_PORTAL_URL);
    expect(showToast).not.toHaveBeenCalled();
  });

  it('is opening while the session is requested, without leaving the page yet', async () => {
    openBillingPortal.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useBillingPortal());

    act(() => {
      result.current.open();
    });

    await waitFor(() => expect(result.current.opening).toBe(true));
    expect(assign).not.toHaveBeenCalled();
  });

  it('stays opening once the browser is leaving for the portal', async () => {
    const { result } = renderHook(() => useBillingPortal());

    await act(() => result.current.open());

    expect(result.current.opening).toBe(true);
  });

  it('shows error.userMessage in an error toast, never the raw server message, and can be tried again', async () => {
    openBillingPortal.mockRejectedValue(makeApiError({
      status: 502,
      error: 'PLATFORM_PLAN_CHECKOUT_FAILED',
      messageCode: 'platformPlan.checkoutFailed',
      userMessage: PORTAL_FAILED,
    }));
    const { result } = renderHook(() => useBillingPortal());

    await act(() => result.current.open());

    expect(showToast).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith(PORTAL_FAILED, 'error');
    expect(showToast).not.toHaveBeenCalledWith(RAW_SERVER_MESSAGE, 'error');
    expect(result.current.opening).toBe(false);
    expect(assign).not.toHaveBeenCalled();

    openBillingPortal.mockResolvedValue({ url: STRIPE_PORTAL_URL });
    await act(() => result.current.open());

    expect(assign).toHaveBeenCalledWith(STRIPE_PORTAL_URL);
  });

  it('translates an error without userMessage (no response from the server) into the offline message', async () => {
    openBillingPortal.mockRejectedValue(new Error('Network Error'));
    const { result } = renderHook(() => useBillingPortal());

    await act(() => result.current.open());

    expect(showToast).toHaveBeenCalledWith(OFFLINE, 'error');
    expect(showToast).not.toHaveBeenCalledWith('Network Error', 'error');
    expect(result.current.opening).toBe(false);
  });
});
