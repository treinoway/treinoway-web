import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { act, renderWithRouter, screen, waitFor, within } from '../test/test-utils';
import Assinatura from './Assinatura';
import api from '../api/axios';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { isNative } from '../platform';
import {
  BILLING_NOW,
  makePlan,
  makeBetaPlan,
  makeTrialPlan,
  makeFreePlan,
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

const DS = { Banner: 'ds-banner' };
const MANAGE_PAYMENT = 'Gerenciar pagamento';
const CONFIRMING = /confirmando/i;
const PROVIDER_OR_METHOD = /\bpix\b|boleto|asaas/i;

// Plan of a FREE trainer back from Stripe before the webhook arrived: the checkout is still pending.
const makePendingPlan = () => makeFreePlan({ checkoutPending: true, usage: { students: { active: 3, blocked: 0, cap: 3 }, aiActions: { total: 0, byStudent: [] } } });

// Plan of the same trainer once the webhook made the PRO subscription active.
const makePaidPlan = () => makePlan({ checkoutPending: false });

let server;
let showToast;
let refreshUser;
let assign;

// Prints the current router location so the tests can see the query string the page leaves behind.
const LocationProbe = () => {
  const location = useLocation();
  return <p>{`location:${location.pathname}${location.search}`}</p>;
};

// Answers the GETs of the page from the `server` state of the current test, read at call time.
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

// Renders the page with the location probe at the given URL.
const renderAt = (route) => renderWithRouter(<><Assinatura /><LocationProbe /></>, { route });

// Sets what the API returns, renders /assinatura and waits for the summary of the plan.
const renderPage = async (state = {}) => {
  Object.assign(server, state);
  renderAt('/assinatura');
  return screen.findByRole('region', { name: 'Seu plano' });
};

// Number of GETs made to one URL so far.
const getCount = (url) => api.get.mock.calls.filter(([called]) => called === url).length;

// Toasts shown so far with the given type.
const toastsOf = (type) => showToast.mock.calls.filter(([, called]) => called === type);

// Text the location probe shows.
const shownLocation = () => screen.getByText(/^location:/).textContent;

// The "confirmando pagamento" note, or null when it is not on screen.
const confirmingNote = () => screen.queryByText(CONFIRMING)?.closest(`.${DS.Banner}`) ?? null;

// The "confirmando pagamento" note; throws when its text is not on screen.
const getConfirmingNote = () => screen.getByText(CONFIRMING).closest(`.${DS.Banner}`);

// Moves the fake clock and lets every promise and render that follows it settle.
const advance = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('Assinatura with Stripe', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    showToast = vi.fn();
    refreshUser = vi.fn().mockResolvedValue(null);
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(useAuth).mockReturnValue({
      user: { id: 'u-1', firstName: 'Marina', lastName: 'Souza', email: 'marina@exemplo.com' },
      isAuthenticated: true,
      hasRole: (role) => role === 'TRAINER',
      refreshUser,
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

  describe('back from Stripe Checkout', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
      vi.setSystemTime(BILLING_NOW);
    });

    it('shows one success toast for ?checkout=success and removes the param, staying on /assinatura', async () => {
      server.plan = makePendingPlan();
      renderAt('/assinatura?checkout=success');

      await advance(0);

      expect(screen.getByRole('region', { name: 'Seu plano' })).toBeInTheDocument();
      expect(toastsOf('success')).toHaveLength(1);
      expect(toastsOf('success')[0][0]).not.toMatch(PROVIDER_OR_METHOD);
      expect(shownLocation()).toBe('location:/assinatura');
    });

    it('shows the "confirmando pagamento" DS Banner while the checkout is pending and reads the plan again until it is not', async () => {
      server.plan = makePendingPlan();
      renderAt('/assinatura?checkout=success');
      await advance(0);

      const note = getConfirmingNote();
      expect(note).toHaveClass(DS.Banner);
      expect(note).not.toHaveTextContent(PROVIDER_OR_METHOD);

      server.plan = makePaidPlan();
      await advance(10_000);

      expect(confirmingNote()).toBeNull();
      expect(within(screen.getByRole('region', { name: 'Seu plano' })).getByRole('heading', { name: 'Pro' })).toBeInTheDocument();
      expect(getCount(PLAN_URL)).toBeGreaterThanOrEqual(2);
      expect(refreshUser).toHaveBeenCalled();
    });

    it('stops reading the plan once checkoutPending is false', async () => {
      server.plan = makePendingPlan();
      renderAt('/assinatura?checkout=success');
      await advance(0);
      server.plan = makePaidPlan();
      await advance(10_000);
      const readsWhenPaid = getCount(PLAN_URL);

      await advance(30_000);

      expect(getCount(PLAN_URL)).toBe(readsWhenPaid);
    });

    it('polls for about 10 s at most and keeps the note on screen when the webhook has not arrived', async () => {
      server.plan = makePendingPlan();
      renderAt('/assinatura?checkout=success');
      await advance(0);

      await advance(12_000);
      const readsAfterPolling = getCount(PLAN_URL);
      await advance(30_000);

      expect(readsAfterPolling).toBeGreaterThanOrEqual(3);
      expect(getCount(PLAN_URL)).toBe(readsAfterPolling);
      expect(getConfirmingNote()).toHaveClass(DS.Banner);
    });

    it('shows no note when the plan is already paid on return, and still says the payment went through', async () => {
      server.plan = makePaidPlan();
      renderAt('/assinatura?checkout=success');
      await advance(0);

      await advance(15_000);

      expect(confirmingNote()).toBeNull();
      expect(toastsOf('success')).toHaveLength(1);
      expect(getCount(PLAN_URL)).toBeLessThanOrEqual(2);
      expect(shownLocation()).toBe('location:/assinatura');
    });

    it('shows a neutral toast for ?checkout=cancel, reads the plan once, shows no note and removes the param', async () => {
      server.plan = makeFreePlan();
      renderAt('/assinatura?checkout=cancel');
      await advance(0);

      await advance(15_000);

      expect(toastsOf('info')).toHaveLength(1);
      expect(toastsOf('info')[0][0]).not.toMatch(PROVIDER_OR_METHOD);
      expect(toastsOf('success')).toHaveLength(0);
      expect(toastsOf('error')).toHaveLength(0);
      expect(confirmingNote()).toBeNull();
      expect(getCount(PLAN_URL)).toBe(1);
      expect(shownLocation()).toBe('location:/assinatura');
    });

    it('neither toasts nor polls nor shows the note without the param, even with a pending checkout', async () => {
      server.plan = makePendingPlan();
      renderAt('/assinatura');
      await advance(0);

      await advance(15_000);

      expect(showToast).not.toHaveBeenCalled();
      expect(confirmingNote()).toBeNull();
      expect(getCount(PLAN_URL)).toBe(1);
    });
  });

  describe('"Gerenciar pagamento" (Stripe Customer Portal)', () => {
    beforeEach(() => {
      pinBillingClock();
    });

    it.each([
      ['an active subscriber', () => makePlan()],
      ['a past-due subscriber', () => makePlan({ status: 'PAST_DUE', currentPeriodEnd: '2026-12-04T15:00:00.000Z' })],
      ['a subscriber cancelled at the period end', () => makePlan({ cancelAtPeriodEnd: true })],
    ])('shows a secondary "Gerenciar pagamento" button in the plan summary of %s', async (_label, buildPlan) => {
      const summary = await renderPage({ plan: buildPlan() });

      const button = within(summary).getByRole('button', { name: MANAGE_PAYMENT });
      expect(button).toHaveClass('btn', 'btn--secondary');
      expect(button).toBeEnabled();
    });

    it('posts to the portal endpoint and sends the browser to the portal URL in the same tab', async () => {
      const user = userEvent.setup();
      const summary = await renderPage();

      await user.click(within(summary).getByRole('button', { name: MANAGE_PAYMENT }));

      await waitFor(() => expect(assign).toHaveBeenCalledWith(STRIPE_PORTAL_URL));
      expect(assign).toHaveBeenCalledTimes(1);
      expect(api.post).toHaveBeenCalledTimes(1);
      expect(api.post.mock.calls[0][0]).toBe(PORTAL_URL);
    });

    it('disables the button and shows "Carregando..." while the portal is being opened', async () => {
      const user = userEvent.setup();
      server.portal = () => new Promise(() => {});
      const summary = await renderPage();

      await user.click(within(summary).getByRole('button', { name: MANAGE_PAYMENT }));

      expect(await within(summary).findByRole('button', { name: 'Carregando...' })).toBeDisabled();
      expect(assign).not.toHaveBeenCalled();
    });

    it('shows error.userMessage in an error toast, never the raw server message, and stays on the page', async () => {
      const user = userEvent.setup();
      server.portal = () => Promise.reject(makeApiError({
        status: 502,
        error: 'PLATFORM_PLAN_CHECKOUT_FAILED',
        messageCode: 'platformPlan.checkoutFailed',
        userMessage: 'Não foi possível abrir a página de pagamento. Tente de novo.',
      }));
      const summary = await renderPage();

      await user.click(within(summary).getByRole('button', { name: MANAGE_PAYMENT }));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Não foi possível abrir a página de pagamento. Tente de novo.', 'error'));
      expect(showToast).not.toHaveBeenCalledWith(RAW_SERVER_MESSAGE, 'error');
      expect(assign).not.toHaveBeenCalled();
      expect(await within(summary).findByRole('button', { name: MANAGE_PAYMENT })).toBeEnabled();
    });

    it.each([
      ['a BETA trainer', () => makeBetaPlan()],
      ['a trainer on the trial', () => makeTrialPlan()],
      ['a FREE trainer', () => makeFreePlan()],
      ['a FREE trainer whose checkout is still pending', () => makePendingPlan()],
    ])('is not offered to %s, who has no paid subscription', async (_label, buildPlan) => {
      await renderPage({ plan: buildPlan(), payments: [] });
      await screen.findByRole('article', { name: 'Pro' });

      expect(screen.queryByRole('button', { name: MANAGE_PAYMENT })).not.toBeInTheDocument();
    });

    it('is not offered in the Teufit Coach build, even to a subscriber', async () => {
      vi.mocked(isNative).mockReturnValue(true);
      const summary = await renderPage();
      await waitFor(() => expect(api.get).toHaveBeenCalledWith(PAYMENTS_URL, expect.anything()));

      expect(within(summary).getByRole('heading', { name: 'Pro' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: MANAGE_PAYMENT })).not.toBeInTheDocument();
    });
  });

  describe('copy: card only', () => {
    beforeEach(() => {
      pinBillingClock();
    });

    it('names the card "Cartão de crédito" and never Pix, boleto or Asaas on a subscriber page with charges', async () => {
      server.payments = [makePlanPayment(), makePlanPayment({ id: 'pp-2', description: 'Pro, mensal (anterior)', status: 'REFUNDED' })];
      renderAt('/assinatura');
      const summary = await screen.findByRole('region', { name: 'Seu plano' });
      const charges = await screen.findByRole('region', { name: 'Cobranças' });
      await screen.findByRole('article', { name: 'Pro' });

      expect(within(summary).getByText('Cartão de crédito')).toBeInTheDocument();
      expect(within(charges).getAllByRole('link', { name: 'Ver fatura' })).toHaveLength(2);
      expect(document.body).not.toHaveTextContent(PROVIDER_OR_METHOD);
    });

    it('never mentions Pix, boleto or Asaas on the plans of a BETA trainer or in their checkout', async () => {
      const user = userEvent.setup();
      server.plan = makeBetaPlan();
      server.payments = [];
      renderAt('/assinatura');
      const card = await screen.findByRole('article', { name: 'Pro' });

      expect(document.body).not.toHaveTextContent(PROVIDER_OR_METHOD);

      await user.click(within(card).getByRole('button', { name: 'Assinar Pro' }));

      expect(screen.getByRole('dialog', { name: 'Assinar Pro' })).not.toHaveTextContent(PROVIDER_OR_METHOD);
    });
  });
});
