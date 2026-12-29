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
const DISCARD = 'Descartar assinatura pendente';

const GUARANTEE_PAID = 'Você está na garantia de 7 dias. Ao cancelar, devolvemos o valor pago e sua conta vai para o plano Grátis agora.';
const GUARANTEE_BETA = 'Você está na garantia de 7 dias. Ao cancelar, devolvemos o valor pago e você continua no beta.';
const NO_REFUND_BETA = 'Seu plano Pro começa em 30/03/2027 e não será renovado. O valor pago não é devolvido.';
const NO_REFUND_BETA_NO_DATE = 'Seu plano Pro não será renovado. O valor pago não é devolvido.';
const CURRENT_PAID = 'Cancelar assinatura? Você continua no Pro até 04/01/2027. Depois disso a conta vai para o Grátis e nenhum dado é apagado.';

const REFUND_SUCCESS = 'Assinatura cancelada. O reembolso foi solicitado e volta pelo mesmo meio de pagamento.';
const PLAIN_SUCCESS = 'Assinatura cancelada.';
const REFUND_FAILED = 'Não foi possível solicitar o reembolso agora. Tente novamente em instantes.';

const FOOTNOTE = 'Garantia de 7 dias no primeiro pagamento da conta, para quem usou até 20 ações e 50 mensagens do iArnold.';
const CHECKOUT_TERMS = 'Garantia de 7 dias no primeiro pagamento da conta: cancele nesta tela e devolvemos o valor, desde que tenha usado até 20 ações e 50 mensagens do iArnold. Não vale depois de renovação, troca de plano ou assinatura anterior. Renova a cada mês; cancele quando quiser.';

const IN_GUARANTEE = { eligible: true, endsAt: '2026-12-11T15:00:00.000Z' };
const OUT_OF_GUARANTEE = { eligible: false, endsAt: null };
const BROKEN_VALUE = /Invalid Date|undefined|null|NaN/;

let server;
let showToast;
let refreshUser;

// BETA trainer who already paid the first invoice of PRO monthly: the plan starts on `currentPeriodStart`.
const makeBoughtDuringBeta = (overrides = {}) => makeBetaPlan({
  pendingTier: 'PRO',
  billingCycle: 'MONTHLY',
  priceAmount: 47.9,
  currentPeriodStart: '2027-03-30T00:00:00.000Z',
  currentPeriodEnd: '2027-04-30T00:00:00.000Z',
  betaEndsAt: '2027-03-01T02:59:59.000Z',
  founder: { eligible: true, active: true, discountPercent: 40, expiresAt: null },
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

// Sets the plan the API returns, renders the page and waits for the plan summary.
const renderSummaryOnly = async (plan) => {
  server.plan = plan;
  const view = renderWithRouter(<Assinatura />, { route: '/assinatura' });
  const summary = await screen.findByRole('region', { name: 'Seu plano' });
  return { ...view, summary };
};

// Renders the page and waits for the plan summary and the plan cards.
const renderPage = async (plan) => {
  const view = await renderSummaryOnly(plan);
  await screen.findByRole('article', { name: 'Starter' });
  return { ...view, plans: screen.getByRole('region', { name: 'Planos' }) };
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

describe('Assinatura: 7-day guarantee', () => {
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

  describe('guarantee copy', () => {
    it('states the first-payment and 20-action rule in the footnote of the plans', async () => {
      const { plans } = await renderPage(makeFreePlan());

      expect(plans).toHaveTextContent(FOOTNOTE);
      expect(plans).not.toHaveTextContent(/pix|boleto|asaas/i);
    });

    it('states the rule and how to get the refund in the terms of the checkout', async () => {
      const user = userEvent.setup();
      await renderPage(makeFreePlan());

      await user.click(screen.getByRole('button', { name: 'Assinar Pro' }));

      expect(await screen.findByRole('dialog')).toHaveTextContent(CHECKOUT_TERMS);
    });
  });

  describe('cancel button of a plan bought during the beta', () => {
    it.each([
      ['inside the guarantee', { guarantee: IN_GUARANTEE }],
      ['outside the guarantee', { guarantee: OUT_OF_GUARANTEE }],
      ['with an old payload that has no guarantee field', {}],
    ])('offers "Cancelar assinatura", the control of a subscriber, %s', async (_label, overrides) => {
      const { summary } = await renderPage(makeBoughtDuringBeta(overrides));

      expect(within(summary).getByRole('button', { name: CANCEL })).toHaveClass('btn', 'btn--ghost');
      expect(screen.queryByRole('button', { name: DISCARD })).not.toBeInTheDocument();
    });

    it('offers no cancel once the plan is already set not to renew (regression guard)', async () => {
      await renderPage(makeBoughtDuringBeta({ cancelAtPeriodEnd: true, guarantee: OUT_OF_GUARANTEE }));

      expect(screen.queryByRole('button', { name: CANCEL })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: DISCARD })).not.toBeInTheDocument();
    });

    it('offers no cancel in the Teufit Coach build (regression guard)', async () => {
      vi.mocked(isNative).mockReturnValue(true);

      await renderSummaryOnly(makeBoughtDuringBeta({ guarantee: IN_GUARANTEE }));

      expect(screen.queryByRole('button', { name: CANCEL })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: DISCARD })).not.toBeInTheDocument();
    });
  });

  describe('cancel confirmation', () => {
    it('tells a subscriber inside the guarantee that the value is refunded and the account goes to the free plan now', async () => {
      const user = userEvent.setup();
      const { summary } = await renderPage(makePlan({ guarantee: IN_GUARANTEE }));

      const dialog = await openCancel(user, summary);

      expect(dialog).toHaveClass(DS.ConfirmDialog);
      expect(dialog).toHaveAccessibleName(GUARANTEE_PAID);
      expect(dialog).not.toHaveTextContent('04/01/2027');
      expect(within(dialog).getByRole('button', { name: CANCEL })).toHaveClass('btn--danger');
      expect(within(dialog).getByRole('button', { name: KEEP })).toHaveClass('btn--secondary');
      expect(api.post).not.toHaveBeenCalled();
    });

    it('tells a trainer who bought during the beta, inside the guarantee, that the value is refunded and the beta continues', async () => {
      const user = userEvent.setup();
      const { summary } = await renderPage(makeBoughtDuringBeta({ guarantee: IN_GUARANTEE }));

      const dialog = await openCancel(user, summary);

      expect(dialog).toHaveClass(DS.ConfirmDialog);
      expect(dialog).toHaveAccessibleName(GUARANTEE_BETA);
      expect(dialog).not.toHaveTextContent(/Grátis/);
      expect(within(dialog).getByRole('button', { name: CANCEL })).toHaveClass('btn--danger');
      expect(within(dialog).getByRole('button', { name: KEEP })).toHaveClass('btn--secondary');
      expect(within(dialog).queryByRole('button', { name: DISCARD })).not.toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
    });

    it.each([
      ['outside the guarantee', { guarantee: OUT_OF_GUARANTEE }],
      ['with an old payload that has no guarantee field', {}],
    ])('tells a trainer who bought during the beta, %s, when the plan starts and that nothing is refunded', async (_label, overrides) => {
      const user = userEvent.setup();
      const { summary } = await renderPage(makeBoughtDuringBeta(overrides));

      const dialog = await openCancel(user, summary);

      expect(dialog).toHaveAccessibleName(NO_REFUND_BETA);
      expect(dialog).not.toHaveTextContent(/garantia/i);
      expect(within(dialog).getByRole('button', { name: CANCEL })).toHaveClass('btn--danger');
      expect(within(dialog).queryByRole('button', { name: DISCARD })).not.toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
    });

    it('leaves the date out, with nothing broken, when the bought plan has no usable start date', async () => {
      const user = userEvent.setup();
      const { summary } = await renderPage(makeBoughtDuringBeta({ guarantee: OUT_OF_GUARANTEE, currentPeriodStart: undefined }));

      const dialog = await openCancel(user, summary);

      expect(dialog).toHaveAccessibleName(NO_REFUND_BETA_NO_DATE);
      expect(dialog).not.toHaveTextContent(BROKEN_VALUE);
    });

    it('closes without any request from "Manter assinatura", for a plan bought during the beta', async () => {
      const user = userEvent.setup();
      const { summary } = await renderPage(makeBoughtDuringBeta({ guarantee: IN_GUARANTEE }));
      const dialog = await openCancel(user, summary);

      await user.click(within(dialog).getByRole('button', { name: KEEP }));

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
      expect(showToast).not.toHaveBeenCalled();
      expect(within(summary).getByRole('button', { name: CANCEL })).toBeInTheDocument();
    });

    it.each([
      ['outside the guarantee', { guarantee: OUT_OF_GUARANTEE }],
      ['with an old payload that has no guarantee field', {}],
    ])('keeps the current message of a subscriber %s (regression guard)', async (_label, overrides) => {
      const user = userEvent.setup();
      const { summary } = await renderPage(makePlan(overrides));

      const dialog = await openCancel(user, summary);

      expect(dialog).toHaveAccessibleName(CURRENT_PAID);
      expect(dialog).not.toHaveTextContent(/garantia de 7 dias/i);
    });
  });

  describe('confirming the cancel', () => {
    it('refunds a subscriber inside the guarantee: one request, the refund toast, plan and charges reloaded', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { cancelAtPeriodEnd: false, refunded: true } });
      const { summary } = await renderPage(makePlan({ guarantee: IN_GUARANTEE }));
      const dialog = await openCancel(user, summary);
      server.plan = makeFreePlan();
      server.payments = [makePlanPayment({ status: 'REFUNDED' })];

      await user.click(within(dialog).getByRole('button', { name: CANCEL }));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(REFUND_SUCCESS, 'success'));
      expect(api.post).toHaveBeenCalledTimes(1);
      expect(api.post.mock.calls[0][0]).toBe(CANCEL_URL);
      expect(showToast).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      await waitFor(() => expect(getCount(PAYMENTS_URL)).toBe(2));
      await waitFor(() => expect(refreshUser).toHaveBeenCalled());
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      await waitFor(() => expect(screen.queryByRole('button', { name: CANCEL })).not.toBeInTheDocument());
    });

    it('refunds a plan bought during the beta: one request, the refund toast, and the page goes back to a plain beta', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { cancelAtPeriodEnd: false, refunded: true } });
      const { summary } = await renderPage(makeBoughtDuringBeta({ guarantee: IN_GUARANTEE }));
      const dialog = await openCancel(user, summary);
      server.plan = makeBetaPlan();

      await user.click(within(dialog).getByRole('button', { name: CANCEL }));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(REFUND_SUCCESS, 'success'));
      expect(api.post).toHaveBeenCalledTimes(1);
      expect(api.post.mock.calls[0][0]).toBe(CANCEL_URL);
      expect(showToast).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      await waitFor(() => expect(getCount(PAYMENTS_URL)).toBe(2));
      await waitFor(() => expect(screen.getByRole('region', { name: 'Seu plano' })).not.toHaveTextContent(/contratado/));
      expect(screen.queryByRole('button', { name: CANCEL })).not.toBeInTheDocument();
    });

    it('cancels a plan bought during the beta outside the guarantee with the plain success message', async () => {
      const user = userEvent.setup();
      const { summary } = await renderPage(makeBoughtDuringBeta({ guarantee: OUT_OF_GUARANTEE }));
      const dialog = await openCancel(user, summary);
      server.plan = makeBoughtDuringBeta({ guarantee: OUT_OF_GUARANTEE, cancelAtPeriodEnd: true });

      await user.click(within(dialog).getByRole('button', { name: CANCEL }));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(PLAIN_SUCCESS, 'success'));
      expect(api.post).toHaveBeenCalledTimes(1);
      expect(api.post.mock.calls[0][0]).toBe(CANCEL_URL);
      expect(showToast).not.toHaveBeenCalledWith(REFUND_SUCCESS, 'success');
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      await waitFor(() => expect(screen.queryByRole('button', { name: CANCEL })).not.toBeInTheDocument());
    });

    it('keeps the plain success message when the service did not refund a subscriber (regression guard)', async () => {
      const user = userEvent.setup();
      const { summary } = await renderPage(makePlan({ guarantee: OUT_OF_GUARANTEE }));
      server.plan = makePlan({ guarantee: OUT_OF_GUARANTEE, cancelAtPeriodEnd: true });

      await confirmCancel(user, summary);

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(PLAIN_SUCCESS, 'success'));
      expect(api.post).toHaveBeenCalledTimes(1);
      expect(showToast).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      await waitFor(() => expect(getCount(PAYMENTS_URL)).toBe(2));
    });

    it('keeps the plain success message for an old service answer without "refunded" (regression guard)', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { cancelAtPeriodEnd: true } });
      const { summary } = await renderPage(makePlan());

      await confirmCancel(user, summary);

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(PLAIN_SUCCESS, 'success'));
      expect(showToast).toHaveBeenCalledTimes(1);
    });

    it('shows error.userMessage and reloads nothing when the refund of a plan bought during the beta fails', async () => {
      const user = userEvent.setup();
      api.post.mockRejectedValue(makeApiError({ status: 502, error: 'PLATFORM_PLAN_REFUND_FAILED', messageCode: 'platformPlan.refundFailed', userMessage: REFUND_FAILED }));
      const { summary } = await renderPage(makeBoughtDuringBeta({ guarantee: IN_GUARANTEE }));

      await confirmCancel(user, summary);

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(REFUND_FAILED, 'error'));
      expect(api.post).toHaveBeenCalledTimes(1);
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(showToast).not.toHaveBeenCalledWith(RAW_SERVER_MESSAGE, 'error');
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(getCount(PLAN_URL)).toBe(1);
      expect(getCount(PAYMENTS_URL)).toBe(1);
      expect(refreshUser).not.toHaveBeenCalled();
      expect(within(summary).getByRole('button', { name: CANCEL })).toBeInTheDocument();
    });

    it('shows error.userMessage and reloads nothing when the refund of a subscriber fails (regression guard)', async () => {
      const user = userEvent.setup();
      api.post.mockRejectedValue(makeApiError({ status: 502, error: 'PLATFORM_PLAN_REFUND_FAILED', messageCode: 'platformPlan.refundFailed', userMessage: REFUND_FAILED }));
      const { summary } = await renderPage(makePlan({ guarantee: IN_GUARANTEE }));

      await confirmCancel(user, summary);

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(REFUND_FAILED, 'error'));
      expect(api.post).toHaveBeenCalledTimes(1);
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(getCount(PLAN_URL)).toBe(1);
      expect(getCount(PAYMENTS_URL)).toBe(1);
      expect(refreshUser).not.toHaveBeenCalled();
      expect(within(summary).getByRole('button', { name: CANCEL })).toBeInTheDocument();
    });
  });
});
