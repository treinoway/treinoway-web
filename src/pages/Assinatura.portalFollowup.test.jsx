import userEvent from '@testing-library/user-event';
import { act, renderWithRouter, screen, waitFor, within } from '../test/test-utils';
import Assinatura from './Assinatura';
import api from '../api/axios';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { isNative } from '../platform';
import { getErrorMessage } from '../utils/errorMessages';
import {
  makePlan,
  makeBetaPlan,
  makeCatalog,
  makePlanPayment,
  makeApiError,
  pinBillingClock,
  RAW_SERVER_MESSAGE,
  STRIPE_PORTAL_URL,
  stubLocationAssign,
} from '../test/platformPlanFixtures';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../platform', () => ({ isNative: vi.fn(() => false) }));

vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const PLAN_URL = '/trainer/platform-plan';
const CATALOG_URL = '/trainer/platform-plan/catalog';
const PAYMENTS_URL = '/trainer/platform-plan/payments';
const PORTAL_URL = '/trainer/platform-plan/portal';
const MANAGE_PAYMENT = 'Gerenciar pagamento';
const CANCEL = 'Cancelar assinatura';
const DISCARD = 'Descartar assinatura pendente';
const LOADING = 'Carregando...';
const PT_NO_CUSTOMER = 'Sua assinatura não tem um cartão cadastrado no Stripe para gerenciar.';
const GENERIC_CONFLICT = 'Este registro já existe.';

let server;
let showToast;
let assign;

// BETA trainer who bought PRO during the beta on a Stripe trial: nothing charged yet ($0 invoice skipped), card on file.
const makeStripeTrialBetaPlan = () => makeBetaPlan({
  pendingTier: 'PRO',
  billingCycle: 'MONTHLY',
  priceAmount: 47.9,
  currentPeriodStart: '2027-03-30T00:00:00.000Z',
  currentPeriodEnd: '2027-04-30T00:00:00.000Z',
  betaEndsAt: '2027-03-01T02:59:59.000Z',
  founder: { eligible: true, active: true, discountPercent: 40, expiresAt: null },
  paymentMethod: { billingType: 'CREDIT_CARD' },
  checkoutPending: false,
});

// The service's 409 for a portal request on a subscription with no Stripe customer, with `userMessage` set the way the interceptor sets it.
const makeNoCustomerError = () => {
  const failure = makeApiError({ status: 409, error: 'PLATFORM_PLAN_NO_BILLING_CUSTOMER', messageCode: 'resource.conflict' });
  failure.userMessage = getErrorMessage(failure);
  return failure;
};

// Fires the `pageshow` the browser sends when the page is shown again; `persisted` is true when it comes back from the back/forward cache.
const firePageShow = (persisted) => {
  const event = new Event('pageshow');
  Object.defineProperty(event, 'persisted', { value: persisted });
  act(() => {
    window.dispatchEvent(event);
  });
};

// Answers the calls of the page from the `server` state of the current test, read at call time.
const routeApi = () => {
  api.get.mockImplementation((url) => {
    if (url === PLAN_URL) return Promise.resolve({ data: server.plan });
    if (url === CATALOG_URL) return Promise.resolve({ data: server.catalog });
    if (url === PAYMENTS_URL) return Promise.resolve({ data: { payments: server.payments } });
    return Promise.resolve({ data: {} });
  });
  api.post.mockImplementation((url) => {
    if (url === PORTAL_URL) return server.portal();
    return Promise.resolve({ data: {} });
  });
};

// Sets what the API returns, renders /assinatura and waits for the plan summary and the plan cards.
const renderPage = async (state = {}) => {
  Object.assign(server, state);
  renderWithRouter(<Assinatura />, { route: '/assinatura' });
  const summary = await screen.findByRole('region', { name: 'Seu plano' });
  await screen.findByRole('article', { name: 'Pro' });
  return summary;
};

// Presses "Gerenciar pagamento" and waits until the browser was sent to the Stripe portal.
const openPortalAndLeave = async (user, summary) => {
  await user.click(within(summary).getByRole('button', { name: MANAGE_PAYMENT }));
  await waitFor(() => expect(assign).toHaveBeenCalledWith(STRIPE_PORTAL_URL));
};

describe('Assinatura: Stripe portal follow-ups', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pinBillingClock();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(useAuth).mockReturnValue({
      user: { id: 'u-1', firstName: 'Marina', lastName: 'Souza', email: 'marina@exemplo.com' },
      isAuthenticated: true,
      hasRole: (role) => role === 'TRAINER',
      refreshUser: vi.fn().mockResolvedValue(null),
    });
    vi.mocked(isNative).mockReturnValue(false);
    assign = stubLocationAssign();
    server = {
      plan: makePlan(),
      catalog: makeCatalog({ founder: true }),
      payments: [makePlanPayment()],
      portal: () => Promise.resolve({ data: { url: STRIPE_PORTAL_URL } }),
    };
    routeApi();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('"Gerenciar pagamento" back from the portal through the back/forward cache', () => {
    it('shows "Gerenciar pagamento" enabled again when the page is restored from the cache', async () => {
      const user = userEvent.setup();
      const summary = await renderPage();
      await openPortalAndLeave(user, summary);
      expect(within(summary).getByRole('button', { name: LOADING })).toBeDisabled();

      firePageShow(true);

      expect(within(summary).queryByRole('button', { name: LOADING })).not.toBeInTheDocument();
      const manage = within(summary).getByRole('button', { name: MANAGE_PAYMENT });
      expect(manage).toHaveClass('btn', 'btn--secondary');
      expect(manage).toBeEnabled();
    });

    it('opens the portal again on a click after coming back from the cache', async () => {
      const user = userEvent.setup();
      const summary = await renderPage();
      await openPortalAndLeave(user, summary);
      firePageShow(true);

      await user.click(within(summary).getByRole('button', { name: MANAGE_PAYMENT }));

      await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
      expect(api.post.mock.calls.filter(([url]) => url === PORTAL_URL)).toHaveLength(2);
    });

    it('stays on "Carregando..." on a pageshow that is not a restore from the cache', async () => {
      const user = userEvent.setup();
      const summary = await renderPage();
      await openPortalAndLeave(user, summary);

      firePageShow(false);

      expect(within(summary).getByRole('button', { name: LOADING })).toBeDisabled();
      expect(within(summary).queryByRole('button', { name: MANAGE_PAYMENT })).not.toBeInTheDocument();
    });
  });

  describe('portal refused with 409 PLATFORM_PLAN_NO_BILLING_CUSTOMER', () => {
    it('shows the specific text in an error toast, not "Este registro já existe." nor the raw server message', async () => {
      const user = userEvent.setup();
      server.portal = () => Promise.reject(makeNoCustomerError());
      const summary = await renderPage();

      await user.click(within(summary).getByRole('button', { name: MANAGE_PAYMENT }));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(PT_NO_CUSTOMER, 'error'));
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(showToast).not.toHaveBeenCalledWith(GENERIC_CONFLICT, 'error');
      expect(showToast).not.toHaveBeenCalledWith(RAW_SERVER_MESSAGE, 'error');
      expect(assign).not.toHaveBeenCalled();
      expect(await within(summary).findByRole('button', { name: MANAGE_PAYMENT })).toBeEnabled();
    });
  });

  describe('BETA trainer who bought during the beta on a Stripe trial (card on file, nothing charged yet)', () => {
    it('offers "Cancelar assinatura" and "Gerenciar pagamento", never the discard of a pending checkout', async () => {
      const summary = await renderPage({ plan: makeStripeTrialBetaPlan(), payments: [] });

      expect(within(summary).getByRole('button', { name: CANCEL })).toBeEnabled();
      expect(within(summary).getByRole('button', { name: MANAGE_PAYMENT })).toBeEnabled();
      expect(screen.queryByRole('button', { name: DISCARD })).not.toBeInTheDocument();
    });
  });
});
