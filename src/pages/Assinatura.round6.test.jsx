import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, waitFor, within } from '../test/test-utils';
import Assinatura from './Assinatura';
import api from '../api/axios';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { isNative } from '../platform';
import { makePlan, makeBetaPlan, makeCatalog, makePlanPayment, pinBillingClock } from '../test/platformPlanFixtures';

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
const NO_REFUND_PREFIX = 'Sem reembolso';
const PAID_NOT_REFUNDED = 'O valor pago não é devolvido.';

const BOUGHT_OUT_OF_GUARANTEE = 'Seu plano Pro começa em 30/03/2027 e não será renovado. O valor pago não é devolvido.';
const BOUGHT_OUT_OF_GUARANTEE_NO_DATE = 'Seu plano Pro não será renovado. O valor pago não é devolvido.';
const CURRENT_PAID = 'Cancelar assinatura? Você continua no Pro até 04/01/2027. Depois disso a conta vai para o Grátis e nenhum dado é apagado.';
const FOUNDER_RULE = 'Ao cancelar, você perde o preço de Fundador. Se assinar de novo, paga o preço cheio.';
const PLAIN_SUCCESS = 'Assinatura cancelada.';

const OUT_OF_GUARANTEE = { eligible: false, endsAt: null };
const FOUNDER_ACTIVE = { eligible: true, active: true, discountPercent: 40, expiresAt: null };

const NO_REFUND_LINES = [
  ['OTHER_PAYMENT', 'Sem reembolso: a garantia vale só para o primeiro pagamento da conta.'],
  ['WINDOW_ENDED', 'Sem reembolso: os 7 dias da garantia já passaram.'],
  ['AI_ACTIONS_EXCEEDED', 'Sem reembolso: a garantia vale para até 20 ações do iArnold.'],
  ['AI_MESSAGES_EXCEEDED', 'Sem reembolso: a garantia vale para até 50 mensagens ao iArnold.'],
];

let server;
let showToast;

// BETA trainer who already paid the first invoice of PRO monthly, out of the guarantee, with the founder price active.
const makeBoughtDuringBeta = (overrides = {}) => makeBetaPlan({
  pendingTier: 'PRO',
  billingCycle: 'MONTHLY',
  priceAmount: 47.9,
  currentPeriodStart: '2027-03-30T00:00:00.000Z',
  currentPeriodEnd: '2027-04-30T00:00:00.000Z',
  betaEndsAt: '2027-03-01T02:59:59.000Z',
  founder: FOUNDER_ACTIVE,
  paymentMethod: { billingType: 'CREDIT_CARD' },
  guarantee: OUT_OF_GUARANTEE,
  ...overrides,
});

// Answers the GETs of the page from the `server` state of the current test.
const routeApi = () => {
  api.get.mockImplementation((url) => {
    if (url === PLAN_URL) return Promise.resolve({ data: server.plan });
    if (url === CATALOG_URL) return Promise.resolve({ data: server.catalog });
    if (url === PAYMENTS_URL) return Promise.resolve({ data: { payments: server.payments } });
    return Promise.resolve({ data: {} });
  });
};

// Sets the plan the API returns, renders the page and waits for the plan summary.
const renderPage = async (plan) => {
  server.plan = plan;
  renderWithRouter(<Assinatura />, { route: '/assinatura' });
  return screen.findByRole('region', { name: 'Seu plano' });
};

// Presses the cancel button of the summary and returns the confirm dialog.
const openCancel = async (user, summary) => {
  await user.click(within(summary).getByRole('button', { name: CANCEL }));
  return screen.getByRole('alertdialog');
};

// Number of times a text occurs in the dialog.
const countIn = (element, text) => element.textContent.split(text).length - 1;

describe('Assinatura: cancel dialog says "no refund" only once (round 6)', () => {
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
    server = { plan: makePlan(), catalog: makeCatalog({ founder: true }), payments: [makePlanPayment()] };
    routeApi();
    api.post.mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('plan bought during the beta, out of the guarantee', () => {
    it.each(NO_REFUND_LINES)('adds no "Sem reembolso" line for %s, since the question already says the paid amount is not refunded', async (reason, line) => {
      const user = userEvent.setup();
      const summary = await renderPage(makeBoughtDuringBeta({ guaranteeReason: reason }));

      const cancelDialog = await openCancel(user, summary);

      expect(cancelDialog).toHaveClass(DS.ConfirmDialog);
      expect(cancelDialog).toHaveAccessibleName(BOUGHT_OUT_OF_GUARANTEE);
      expect(cancelDialog).not.toHaveTextContent(line);
      expect(cancelDialog).not.toHaveTextContent(NO_REFUND_PREFIX);
      expect(countIn(cancelDialog, PAID_NOT_REFUNDED)).toBe(1);
      expect(api.post).not.toHaveBeenCalled();
    });

    it('adds no "Sem reembolso" line when the bought plan has no start date either', async () => {
      const user = userEvent.setup();
      const summary = await renderPage(makeBoughtDuringBeta({ currentPeriodStart: undefined, guaranteeReason: 'WINDOW_ENDED' }));

      const cancelDialog = await openCancel(user, summary);

      expect(cancelDialog).toHaveAccessibleName(BOUGHT_OUT_OF_GUARANTEE_NO_DATE);
      expect(cancelDialog).not.toHaveTextContent(NO_REFUND_PREFIX);
      expect(countIn(cancelDialog, PAID_NOT_REFUNDED)).toBe(1);
    });

    it('still warns about the founder price while leaving the "Sem reembolso" line out', async () => {
      const user = userEvent.setup();
      const summary = await renderPage(makeBoughtDuringBeta({ guaranteeReason: 'WINDOW_ENDED' }));

      const cancelDialog = await openCancel(user, summary);

      expect(cancelDialog).toHaveTextContent(FOUNDER_RULE);
      expect(cancelDialog).not.toHaveTextContent(NO_REFUND_PREFIX);
    });

    it('posts the cancel and shows the plain success toast when confirmed (regression guard)', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { cancelAtPeriodEnd: true } });
      const summary = await renderPage(makeBoughtDuringBeta({ guaranteeReason: 'WINDOW_ENDED' }));
      const cancelDialog = await openCancel(user, summary);

      await user.click(within(cancelDialog).getByRole('button', { name: CANCEL }));

      await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
      expect(api.post.mock.calls[0][0]).toBe(CANCEL_URL);
      await waitFor(() => expect(showToast).toHaveBeenCalledWith(PLAIN_SUCCESS, 'success'));
    });

    it('closes without a request from "Manter assinatura" (regression guard)', async () => {
      const user = userEvent.setup();
      const summary = await renderPage(makeBoughtDuringBeta({ guaranteeReason: 'WINDOW_ENDED' }));
      const cancelDialog = await openCancel(user, summary);

      await user.click(within(cancelDialog).getByRole('button', { name: KEEP }));

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
      expect(showToast).not.toHaveBeenCalled();
    });
  });

  describe('regular paid subscriber, out of the guarantee', () => {
    it.each(NO_REFUND_LINES)('keeps the "Sem reembolso" line of %s once under the question (regression guard)', async (reason, line) => {
      const user = userEvent.setup();
      const summary = await renderPage(makePlan({ guarantee: OUT_OF_GUARANTEE, guaranteeReason: reason }));

      const cancelDialog = await openCancel(user, summary);

      expect(cancelDialog).toHaveClass(DS.ConfirmDialog);
      expect(cancelDialog).toHaveAccessibleName(CURRENT_PAID);
      expect(cancelDialog).toHaveTextContent(line);
      expect(countIn(cancelDialog, NO_REFUND_PREFIX)).toBe(1);
    });
  });
});
