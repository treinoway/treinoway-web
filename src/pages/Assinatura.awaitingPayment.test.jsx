import userEvent from '@testing-library/user-event';
import { act, renderWithRouter, screen, waitFor, within } from '../test/test-utils';
import Assinatura from './Assinatura';
import api from '../api/axios';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { isNative } from '../platform';
import {
  makeApiError,
  makeCatalog,
  makePlan,
  makePlanPayment,
  pinBillingClock,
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
const PREVIEW_URL = '/trainer/platform-plan/change/preview';
const CHANGE_URL = '/trainer/platform-plan/change';
const PORTAL_URL = '/trainer/platform-plan/portal';
const AWAITING_TITLE = 'Upgrade para o Pro aguardando pagamento';
const NOT_ALLOWED_TEXT = 'Não foi possível mudar de plano agora. Atualizamos a página com a situação da sua assinatura.';

let server;
let showToast;
let assign;

// STARTER subscriber, before any change.
const makeStarter = (overrides = {}) => makePlan({ tier: 'STARTER', priceAmount: 19.9, ...overrides });

// The same subscriber after the card was declined on the upgrade to PRO.
const makeAwaiting = () => makeStarter({ pendingTier: 'PRO' });

// Answers the API from the `server` state of the current test, read at call time.
const routeApi = () => {
  api.get.mockImplementation(async (url, config) => {
    const answers = {
      [PLAN_URL]: server.plan,
      [CATALOG_URL]: makeCatalog(),
      [PAYMENTS_URL]: { payments: server.payments },
      [PREVIEW_URL]: { tier: config?.params?.tier, kind: 'UPGRADE', amount: 59.92, effectiveAt: '2026-12-04' },
    };
    return { data: answers[url] ?? {} };
  });
  api.post.mockImplementation(async (url) => {
    if (url === PORTAL_URL) return { data: { url: STRIPE_PORTAL_URL } };
    return url === CHANGE_URL ? server.change() : { data: {} };
  });
};

// Renders the page for a plan and waits for its summary and its cards.
const renderPage = async (plan) => {
  server.plan = plan;
  renderWithRouter(<Assinatura />, { route: '/assinatura' });
  const summary = await screen.findByRole('region', { name: 'Seu plano' });
  if (!isNative()) await screen.findByRole('article', { name: 'Pro' });
  return summary;
};

// Number of GETs made to one URL so far.
const getCount = (url) => api.get.mock.calls.filter(([called]) => called === url).length;

// Fires the `pageshow` the browser sends when the page is shown again; `persisted` is true when it comes back from the back/forward cache.
const firePageShow = async (persisted) => {
  const event = new Event('pageshow');
  Object.defineProperty(event, 'persisted', { value: persisted });
  await act(async () => { window.dispatchEvent(event); });
};

describe('Assinatura: upgrade waiting for payment', () => {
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
    server = { plan: makeStarter(), payments: [makePlanPayment()], change: async () => ({ data: {} }) };
    routeApi();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('opens the payment portal from "Pagar fatura" in the warning Banner', async () => {
    const user = userEvent.setup();
    const summary = await renderPage(makeAwaiting());

    const banner = within(summary).getByRole('note');
    expect(banner).toHaveClass('ds-banner--warning');
    expect(banner).toHaveTextContent(AWAITING_TITLE);
    await user.click(within(banner).getByRole('button', { name: 'Pagar fatura' }));

    await waitFor(() => expect(assign).toHaveBeenCalledWith(STRIPE_PORTAL_URL));
  });

  it('says the upgrade waits, without a way to pay, in the native build', async () => {
    vi.mocked(isNative).mockReturnValue(true);
    const summary = await renderPage(makeAwaiting());

    expect(within(summary).getByRole('note')).toHaveTextContent(AWAITING_TITLE);
    expect(screen.queryByRole('button', { name: 'Pagar fatura' })).not.toBeInTheDocument();
    expect(summary).not.toHaveTextContent('fatura');
  });

  it('reads plan and charges again when the page is restored from the back/forward cache, and shows the upgrade that waits', async () => {
    const summary = await renderPage(makeStarter());
    await waitFor(() => expect(getCount(PAYMENTS_URL)).toBe(1));
    expect(getCount(PLAN_URL)).toBe(1);
    expect(within(summary).queryByRole('note')).not.toBeInTheDocument();
    server.plan = makeAwaiting();

    await firePageShow(true);

    expect(await screen.findByText(AWAITING_TITLE)).toBeInTheDocument();
    expect(within(screen.getByRole('article', { name: 'Pro' })).getByText('Aguardando pagamento')).toHaveClass('badge', 'badge--warning');
    expect(getCount(PLAN_URL)).toBe(2);
    expect(getCount(PAYMENTS_URL)).toBe(2);
  });

  it('reads nothing again on a pageshow that is not a restore', async () => {
    await renderPage(makeStarter());
    await waitFor(() => expect(getCount(PAYMENTS_URL)).toBe(1));

    await firePageShow(false);

    expect(getCount(PLAN_URL)).toBe(1);
    expect(getCount(PAYMENTS_URL)).toBe(1);
  });

  it('shows the upgrade that waits after the service refuses another change from a stale page', async () => {
    const user = userEvent.setup();
    await renderPage(makeStarter());
    server.change = async () => {
      server.plan = makeAwaiting();
      throw makeApiError({ status: 409, error: 'PLATFORM_PLAN_CHANGE_NOT_ALLOWED', userMessage: 'Não é possível mudar de plano agora.' });
    };

    await user.click(within(screen.getByRole('article', { name: 'Pro' })).getByRole('button', { name: 'Mudar para Pro' }));
    const confirm = await within(screen.getByRole('alertdialog')).findByRole('button', { name: 'Mudar de plano' });
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);

    expect(await screen.findByText(AWAITING_TITLE)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(showToast.mock.calls).toEqual([[NOT_ALLOWED_TEXT, 'error']]);
    expect(within(screen.getByRole('article', { name: 'Starter' })).getByRole('button', { name: 'Manter Starter' })).toBeEnabled();
  });
});
