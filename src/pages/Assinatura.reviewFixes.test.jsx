import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, waitFor, within } from '../test/test-utils';
import Assinatura from './Assinatura';
import api from '../api/axios';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { isNative } from '../platform';
import {
  makePlan,
  makeBetaPlan,
  makeFreePlan,
  makeCatalog,
  makePlanPayment,
  makeApiError,
  pinBillingClock,
  RAW_SERVER_MESSAGE,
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
const CANCEL_URL = '/trainer/platform-plan/cancel';

const DS = { ConfirmDialog: 'ds-dialog' };
const CANCEL = 'Cancelar assinatura';
const KEEP = 'Manter assinatura';

const GUARANTEE_PAID = 'Você está na garantia de 7 dias. Ao cancelar, devolvemos o valor pago e sua conta vai para o plano Grátis agora.';
const GUARANTEE_BETA = 'Você está na garantia de 7 dias. Ao cancelar, devolvemos o valor pago e você continua no beta.';
const FOUNDER_RULE = 'O preço de Fundador é perdido após 30 dias sem assinatura.';
const FOUNDER_LOSS = /preço de Fundador é perdido/;

const PLAIN_SUCCESS = 'Assinatura cancelada.';
const REFUND_SUCCESS = 'Assinatura cancelada. O reembolso foi solicitado e volta pelo mesmo meio de pagamento.';
const NO_REFUND_SUCCESS = 'Assinatura cancelada sem reembolso: o prazo da garantia terminou. Seu plano continua até o fim do período pago.';
const CONFLICT = 'Sua assinatura mudou enquanto você estava nesta tela. Atualizamos as informações; confira antes de tentar de novo.';
const CHECKOUT_CONFLICT_USER_MESSAGE = 'Já existe uma assinatura em andamento. Aguarde um instante e tente de novo.';
const REFUND_FAILED = 'Não foi possível solicitar o reembolso agora. Tente novamente em instantes.';

const IN_GUARANTEE = { eligible: true, endsAt: '2026-12-11T15:00:00.000Z' };
const OUT_OF_GUARANTEE = { eligible: false, endsAt: null };
const FOUNDER_ACTIVE = { eligible: true, active: true, discountPercent: 40, expiresAt: null };

let server;
let showToast;
let refreshUser;

// BETA trainer who already paid the first invoice of PRO monthly, with the founder price active.
const makeBoughtDuringBeta = (overrides = {}) => makeBetaPlan({
  pendingTier: 'PRO',
  billingCycle: 'MONTHLY',
  priceAmount: 47.9,
  currentPeriodStart: '2027-03-30T00:00:00.000Z',
  currentPeriodEnd: '2027-04-30T00:00:00.000Z',
  betaEndsAt: '2027-03-01T02:59:59.000Z',
  founder: FOUNDER_ACTIVE,
  paymentMethod: { billingType: 'CREDIT_CARD' },
  ...overrides,
});

// Answers the GETs of the page from the `server` state of the current test.
const routeApi = () => {
  api.get.mockImplementation((url) => {
    if (url === PLAN_URL) return Promise.resolve({ data: server.plan });
    if (url === CATALOG_URL) return Promise.resolve({ data: server.catalog });
    if (url === PAYMENTS_URL) return Promise.resolve({ data: { payments: server.payments } });
    return Promise.resolve({ data: [] });
  });
};

// Sets the plan the API returns, renders the page and waits for the plan summary and the plan cards.
const renderPage = async (plan) => {
  server.plan = plan;
  renderWithRouter(<Assinatura />, { route: '/assinatura' });
  const summary = await screen.findByRole('region', { name: 'Seu plano' });
  await screen.findByRole('article', { name: 'Starter' });
  return { summary };
};

// Number of GETs made to one URL so far.
const getCount = (url) => api.get.mock.calls.filter(([called]) => called === url).length;

// Presses the cancel button of the summary and returns the confirm dialog.
const openCancel = async (user, summary) => {
  await user.click(within(summary).getByRole('button', { name: CANCEL }));
  return screen.getByRole('alertdialog');
};

// Opens the cancel dialog and confirms it.
const confirmCancel = async (user, summary) => {
  const dialog = await openCancel(user, summary);
  await user.click(within(dialog).getByRole('button', { name: CANCEL }));
};

// The 409 the service answers when the plan changed between the page load and the cancel.
const makeConflictError = () => makeApiError({
  status: 409,
  error: 'PLATFORM_PLAN_CHECKOUT_CONFLICT',
  messageCode: 'resource.conflict',
  userMessage: CHECKOUT_CONFLICT_USER_MESSAGE,
});

describe('Assinatura: review fixes of the cancel flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pinBillingClock();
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
    server = {
      plan: makePlan(),
      catalog: makeCatalog({ founder: true }),
      payments: [makePlanPayment()],
    };
    routeApi();
    api.post.mockResolvedValue({ data: { cancelAtPeriodEnd: true, refunded: false } });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('founder warning in the cancel dialog', () => {
    it('leaves the founder-loss warning out for a plan bought during the beta inside the guarantee (the beta and the founder price are kept)', async () => {
      const user = userEvent.setup();
      const { summary } = await renderPage(makeBoughtDuringBeta({ guarantee: IN_GUARANTEE }));

      const dialog = await openCancel(user, summary);

      expect(dialog).toHaveClass(DS.ConfirmDialog);
      expect(dialog).toHaveAccessibleName(GUARANTEE_BETA);
      expect(dialog).not.toHaveTextContent(FOUNDER_LOSS);
      expect(within(dialog).getByRole('button', { name: KEEP })).toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
    });

    it.each([
      ['inside the guarantee', IN_GUARANTEE],
      ['outside the guarantee', OUT_OF_GUARANTEE],
    ])('keeps the founder-loss warning for a paid tier with the founder price %s (regression guard)', async (_label, guarantee) => {
      const user = userEvent.setup();
      const { summary } = await renderPage(makePlan({ guarantee, founder: FOUNDER_ACTIVE }));

      const dialog = await openCancel(user, summary);

      expect(dialog).toHaveClass(DS.ConfirmDialog);
      expect(dialog).toHaveTextContent(FOUNDER_RULE);
    });
  });

  describe('guarantee that ended while the page was open', () => {
    it.each([
      ['a subscriber', () => makePlan({ guarantee: IN_GUARANTEE })],
      ['a plan bought during the beta', () => makeBoughtDuringBeta({ guarantee: IN_GUARANTEE })],
    ])('tells %s that nothing was refunded and the plan lasts until the end of the paid period', async (_label, buildPlan) => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { cancelAtPeriodEnd: true, refunded: false } });
      const { summary } = await renderPage(buildPlan());

      await confirmCancel(user, summary);

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(NO_REFUND_SUCCESS, 'success'));
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(showToast).not.toHaveBeenCalledWith(PLAIN_SUCCESS, 'success');
      expect(showToast).not.toHaveBeenCalledWith(REFUND_SUCCESS, 'success');
      expect(api.post).toHaveBeenCalledTimes(1);
      expect(api.post.mock.calls[0][0]).toBe(CANCEL_URL);
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      await waitFor(() => expect(getCount(PAYMENTS_URL)).toBe(2));
      await waitFor(() => expect(refreshUser).toHaveBeenCalled());
    });

    it('keeps "Assinatura cancelada." when the page already knew the guarantee was over (regression guard)', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { cancelAtPeriodEnd: true, refunded: false } });
      const { summary } = await renderPage(makePlan({ guarantee: OUT_OF_GUARANTEE }));

      await confirmCancel(user, summary);

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(PLAIN_SUCCESS, 'success'));
      expect(showToast).toHaveBeenCalledTimes(1);
    });

    it('keeps the refund toast when the service refunded inside the guarantee (regression guard)', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { cancelAtPeriodEnd: false, refunded: true } });
      const { summary } = await renderPage(makePlan({ guarantee: IN_GUARANTEE }));

      await confirmCancel(user, summary);

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(REFUND_SUCCESS, 'success'));
      expect(showToast).toHaveBeenCalledTimes(1);
    });
  });

  describe('plan changed elsewhere (409 on cancel)', () => {
    it.each([
      ['a subscriber inside the guarantee', () => makePlan({ guarantee: IN_GUARANTEE })],
      ['a subscriber outside the guarantee', () => makePlan({ guarantee: OUT_OF_GUARANTEE })],
      ['a plan bought during the beta inside the guarantee', () => makeBoughtDuringBeta({ guarantee: IN_GUARANTEE })],
    ])('shows the conflict toast and reloads plan, charges and user for %s', async (_label, buildPlan) => {
      const user = userEvent.setup();
      api.post.mockRejectedValue(makeConflictError());
      const { summary } = await renderPage(buildPlan());
      server.plan = makeFreePlan();
      server.payments = [makePlanPayment({ status: 'REFUNDED' })];

      await confirmCancel(user, summary);

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(CONFLICT, 'error'));
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(showToast).not.toHaveBeenCalledWith(CHECKOUT_CONFLICT_USER_MESSAGE, 'error');
      expect(showToast).not.toHaveBeenCalledWith(RAW_SERVER_MESSAGE, 'error');
      expect(api.post).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      await waitFor(() => expect(getCount(PAYMENTS_URL)).toBe(2));
      await waitFor(() => expect(refreshUser).toHaveBeenCalled());
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      await waitFor(() => expect(screen.queryByRole('button', { name: CANCEL })).not.toBeInTheDocument());
    });

    it('keeps error.userMessage and reloads nothing for a failed refund (regression guard)', async () => {
      const user = userEvent.setup();
      api.post.mockRejectedValue(makeApiError({ status: 502, error: 'PLATFORM_PLAN_REFUND_FAILED', messageCode: 'platformPlan.refundFailed', userMessage: REFUND_FAILED }));
      const { summary } = await renderPage(makePlan({ guarantee: IN_GUARANTEE }));

      await confirmCancel(user, summary);

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(REFUND_FAILED, 'error'));
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(showToast).not.toHaveBeenCalledWith(CONFLICT, 'error');
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(getCount(PLAN_URL)).toBe(1);
      expect(getCount(PAYMENTS_URL)).toBe(1);
      expect(refreshUser).not.toHaveBeenCalled();
    });
  });

  describe('cancel of a plan already set not to renew, inside the guarantee', () => {
    it.each([
      ['a subscriber', () => makePlan({ guarantee: IN_GUARANTEE, cancelAtPeriodEnd: true }), GUARANTEE_PAID],
      ['a plan bought during the beta', () => makeBoughtDuringBeta({ guarantee: IN_GUARANTEE, cancelAtPeriodEnd: true }), GUARANTEE_BETA],
    ])('offers "Cancelar assinatura" to %s and asks with the guarantee message', async (_label, buildPlan, guaranteeMessage) => {
      const user = userEvent.setup();
      const { summary } = await renderPage(buildPlan());

      const control = within(summary).getByRole('button', { name: CANCEL });
      expect(control).toHaveClass('btn', 'btn--ghost');

      const dialog = await openCancel(user, summary);

      expect(dialog).toHaveClass(DS.ConfirmDialog);
      expect(dialog).toHaveAccessibleName(guaranteeMessage);
      expect(within(dialog).getByRole('button', { name: CANCEL })).toHaveClass('btn--danger');
      expect(api.post).not.toHaveBeenCalled();
    });

    it('calls the cancel endpoint once on confirm and shows the refund toast', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { cancelAtPeriodEnd: false, refunded: true } });
      const { summary } = await renderPage(makePlan({ guarantee: IN_GUARANTEE, cancelAtPeriodEnd: true }));
      server.plan = makeFreePlan();

      await confirmCancel(user, summary);

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(REFUND_SUCCESS, 'success'));
      expect(api.post).toHaveBeenCalledTimes(1);
      expect(api.post.mock.calls[0][0]).toBe(CANCEL_URL);
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
    });

    it('closes without any request from "Manter assinatura"', async () => {
      const user = userEvent.setup();
      const { summary } = await renderPage(makePlan({ guarantee: IN_GUARANTEE, cancelAtPeriodEnd: true }));
      const dialog = await openCancel(user, summary);

      await user.click(within(dialog).getByRole('button', { name: KEEP }));

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
      expect(showToast).not.toHaveBeenCalled();
    });

    it.each([
      ['a subscriber', () => makePlan({ guarantee: OUT_OF_GUARANTEE, cancelAtPeriodEnd: true })],
      ['a subscriber with an old payload that has no guarantee field', () => makePlan({ cancelAtPeriodEnd: true })],
    ])('offers no cancel to %s outside the guarantee (regression guard)', async (_label, buildPlan) => {
      const { summary } = await renderPage(buildPlan());

      expect(within(summary).queryByRole('button', { name: CANCEL })).not.toBeInTheDocument();
    });

    it('offers no cancel inside the guarantee in the Teufit Coach build (regression guard)', async () => {
      vi.mocked(isNative).mockReturnValue(true);
      server.plan = makePlan({ guarantee: IN_GUARANTEE, cancelAtPeriodEnd: true });

      renderWithRouter(<Assinatura />, { route: '/assinatura' });
      await screen.findByRole('region', { name: 'Seu plano' });

      expect(screen.queryByRole('button', { name: CANCEL })).not.toBeInTheDocument();
    });
  });
});
