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
  makeCatalog,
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
const CHANGE_URL = '/trainer/platform-plan/change';
const PORTAL_URL = '/trainer/platform-plan/portal';
const MANAGE_PAYMENT = 'Gerenciar pagamento';

const DS = { PlanCard: 'plan-card', CurrentPlanCard: 'plan-card--current', Badge: 'badge' };
const TIER_NAMES = ['Starter', 'Pro', 'Diamond'];
const PURCHASE_ACTION = /^(Assinar|Mudar para|Manter) /;
const SUMMARY_STARTS_ON = 'Plano Pro contratado: começa em 30/03/2027.';
const SUMMARY_STARTS_AFTER_BETA = 'Plano Pro contratado: começa depois do beta.';
const CARD_STARTS_ON = 'Começa em 30/03/2027';
const CARD_STARTS_AFTER_BETA = 'Começa depois do beta';
const BOUGHT_LABEL = 'Plano contratado';
const CHANGE_LATER = 'Você poderá mudar de plano depois que o Pro começar.';
const BROKEN_VALUE = /Invalid Date|undefined|null|NaN/;

let server;
let showToast;
let assign;

// BETA trainer who already paid the first invoice of PRO monthly: the beta lasts until `currentPeriodStart`.
const makeEarlyPaidBetaPlan = (overrides = {}) => makeBetaPlan({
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

// Sets what the API returns, renders the page and waits for the plan summary.
const renderSummaryOnly = async (state = {}) => {
  Object.assign(server, state);
  const view = renderWithRouter(<Assinatura />, { route: '/assinatura' });
  const summary = await screen.findByRole('region', { name: 'Seu plano' });
  return { ...view, summary };
};

// Renders the page and waits for the plan summary and the plan cards.
const renderPage = async (state = {}) => {
  const view = await renderSummaryOnly(state);
  await screen.findByRole('article', { name: 'Starter' });
  return { ...view, plans: screen.getByRole('region', { name: 'Planos' }) };
};

// Plan card of one tier, found by its name.
const cardOf = (name) => screen.getByRole('article', { name });

describe('Assinatura: BETA trainer who already paid a plan', () => {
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
    server = {
      plan: makeEarlyPaidBetaPlan(),
      catalog: makeCatalog({ founder: true }),
      payments: [makePlanPayment({ description: 'Pro, mensal', amount: 47.9, billingType: 'CREDIT_CARD' })],
    };
    routeApi();
    api.post.mockResolvedValue({ data: {} });
    assign = stubLocationAssign();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('summary', () => {
    it('says the plan is bought, when it starts and what it costs', async () => {
      const { summary } = await renderPage();

      expect(within(summary).getByText(SUMMARY_STARTS_ON)).toBeInTheDocument();
      expect(within(summary).getByText('Valor').nextElementSibling).toHaveTextContent(/R\$\s47,90 por mês/);
      expect(summary).not.toHaveTextContent('Mudança para o Pro pendente.');
      expect(summary).not.toHaveTextContent(/Grátis/);
    });

    it('falls back to wording without a date, with nothing broken on the page, when the API sends no currentPeriodStart', async () => {
      const { summary, plans, container } = await renderPage({ plan: makeEarlyPaidBetaPlan({ currentPeriodStart: undefined }) });

      expect(within(summary).getByText(SUMMARY_STARTS_AFTER_BETA)).toBeInTheDocument();
      expect(within(cardOf('Pro')).getByText(CARD_STARTS_AFTER_BETA)).toHaveClass(DS.Badge);
      expect(within(plans).getByText(CHANGE_LATER)).toBeInTheDocument();
      expect(container).not.toHaveTextContent(BROKEN_VALUE);
    });

    it('keeps the sentence in the Teufit Coach build, where the plans section is hidden', async () => {
      vi.mocked(isNative).mockReturnValue(true);

      const { summary } = await renderSummaryOnly();

      expect(within(summary).getByText(SUMMARY_STARTS_ON)).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Planos' })).not.toBeInTheDocument();
    });

    it('does not offer to discard a pending checkout: the first invoice is already paid', async () => {
      const { summary } = await renderPage();

      expect(within(summary).getByText(SUMMARY_STARTS_ON)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Descartar assinatura pendente' })).not.toBeInTheDocument();
    });
  });

  describe('plans section', () => {
    it('marks the bought plan as the chosen one, with the day it starts', async () => {
      await renderPage();

      const bought = cardOf('Pro');
      expect(bought).toHaveClass(DS.PlanCard, DS.CurrentPlanCard);
      expect(within(bought).getByText(CARD_STARTS_ON)).toHaveClass(DS.Badge, 'badge--tag');
      const marker = within(bought).getByRole('button', { name: BOUGHT_LABEL });
      expect(marker).toBeDisabled();
      expect(marker).toHaveClass('btn', 'btn--secondary');
    });

    it('offers no subscribe, change or keep action and explains when a change is possible', async () => {
      const { plans } = await renderPage();

      expect(within(plans).getByText(CHANGE_LATER)).toBeInTheDocument();
      expect(screen.queryAllByRole('button', { name: PURCHASE_ACTION })).toHaveLength(0);
      expect(within(plans).queryByText('Mudança pendente')).not.toBeInTheDocument();
      expect(within(plans).getAllByRole('button')).toHaveLength(1);
    });

    it('opens no checkout or dialog and posts nothing when the marker is pressed', async () => {
      const user = userEvent.setup();
      await renderPage();

      await user.click(within(cardOf('Pro')).getByRole('button', { name: BOUGHT_LABEL }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
    });
  });

  describe('regression guards', () => {
    it('keeps the page of a BETA trainer who bought nothing: free until the beta ends, four "Assinar" cards', async () => {
      const { summary, plans } = await renderPage({ plan: makeBetaPlan(), payments: [] });

      expect(within(summary).getByText('Valor').nextElementSibling).toHaveTextContent('Grátis até 28/02/2027');
      expect(summary).not.toHaveTextContent(/contratado|começa/);
      TIER_NAMES.forEach((name) => {
        expect(within(cardOf(name)).getByRole('button', { name: `Assinar ${name}` })).toBeEnabled();
        expect(cardOf(name)).not.toHaveClass(DS.CurrentPlanCard);
      });
      expect(within(plans).queryByText(BOUGHT_LABEL)).not.toBeInTheDocument();
      expect(within(plans).queryByText(/Você poderá mudar de plano/)).not.toBeInTheDocument();
    });

    it('keeps the pending change of a subscriber with a scheduled downgrade, and undoes it with "Manter Diamond"', async () => {
      const user = userEvent.setup();
      const { summary, plans } = await renderPage({ plan: makePlan({ tier: 'DIAMOND', pendingTier: 'PRO', priceAmount: 89.9 }) });

      expect(within(summary).getByRole('note')).toHaveTextContent('Você continua no Diamond até 04/01/2027. Depois, seu plano muda para o Pro');
      expect(summary).not.toHaveTextContent(/contratado|começa/);
      expect(cardOf('Diamond')).toHaveClass(DS.CurrentPlanCard);
      expect(within(cardOf('Pro')).getByText('Começa em 04/01/2027')).toHaveClass(DS.Badge);
      expect(within(plans).queryByText(BOUGHT_LABEL)).not.toBeInTheDocument();

      await user.click(within(cardOf('Diamond')).getByRole('button', { name: 'Manter Diamond' }));

      await waitFor(() => expect(api.post).toHaveBeenCalledWith(CHANGE_URL, { tier: 'DIAMOND' }));
      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Mudança de plano cancelada.', 'success'));
    });

    it('keeps "Cancelar assinatura" for a paying subscriber', async () => {
      await renderPage({ plan: makePlan() });

      expect(screen.getByRole('button', { name: 'Cancelar assinatura' })).toHaveClass('btn', 'btn--ghost');
    });
  });

  describe('"Gerenciar pagamento"', () => {
    it('offers the portal to a BETA trainer who already paid a plan, and opens it on click', async () => {
      const user = userEvent.setup();
      api.post.mockImplementation((url) => Promise.resolve({ data: url === PORTAL_URL ? { url: STRIPE_PORTAL_URL } : {} }));
      const { summary } = await renderPage();

      const manage = within(summary).getByRole('button', { name: MANAGE_PAYMENT });
      expect(manage).toHaveClass('btn', 'btn--secondary');
      await user.click(manage);

      await waitFor(() => expect(assign).toHaveBeenCalledWith(STRIPE_PORTAL_URL));
      expect(api.post).toHaveBeenCalledTimes(1);
      expect(api.post.mock.calls[0][0]).toBe(PORTAL_URL);
    });

    it('does not offer the portal to a BETA trainer who bought nothing', async () => {
      await renderPage({ plan: makeBetaPlan(), payments: [] });

      expect(screen.queryByRole('button', { name: MANAGE_PAYMENT })).not.toBeInTheDocument();
    });

    it('does not offer the portal in the Teufit Coach build, even for a plan bought during the beta', async () => {
      vi.mocked(isNative).mockReturnValue(true);
      const { summary } = await renderSummaryOnly();
      await waitFor(() => expect(api.get).toHaveBeenCalledWith(PAYMENTS_URL, expect.anything()));

      expect(within(summary).getByText(SUMMARY_STARTS_ON)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: MANAGE_PAYMENT })).not.toBeInTheDocument();
    });
  });
});
