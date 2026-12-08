import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, within } from '../test/test-utils';
import Assinatura from './Assinatura';
import api from '../api/axios';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { isNative } from '../platform';
import { makeBetaPlan, makeTrialPlan, makeFreePlan, makeCatalog, pinBillingClock } from '../test/platformPlanFixtures';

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

const DS = { PriceTag: 'price-tag', CurrentPlanCard: 'plan-card--current' };
const CARD_HINT = 'Pagamento na página segura do Asaas.';
const CARD_HINT_DEFERRED = 'Cobrado na hora do pagamento, na página segura do Asaas. O plano começa a valer depois do beta.';
const PIX_HINT = 'Pague com QR Code ou Pix copia e cola.';
const BETA_END_LAST_SECOND = '2027-03-01T02:59:59.000Z';

let server;

// BETA trainer who already paid the first invoice of PRO: the beta lasts until `currentPeriodStart`.
const makeBoughtDuringBeta = (overrides = {}) => makeBetaPlan({
  pendingTier: 'PRO',
  billingCycle: 'MONTHLY',
  priceAmount: 29.9,
  currentPeriodStart: '2027-03-30T00:00:00.000Z',
  currentPeriodEnd: '2027-04-30T00:00:00.000Z',
  betaEndsAt: BETA_END_LAST_SECOND,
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

// Sets the plan the API returns, renders the page and waits for the summary and the plan cards.
const renderPage = async (plan) => {
  server.plan = plan;
  renderWithRouter(<Assinatura />, { route: '/assinatura' });
  const summary = await screen.findByRole('region', { name: 'Seu plano' });
  await screen.findByRole('article', { name: 'Starter' });
  return { summary, plans: screen.getByRole('region', { name: 'Planos' }) };
};

// Plan card of one tier, found by its name.
const cardOf = (name) => screen.getByRole('article', { name });

// Presses "Assinar Pro" and returns the checkout dialog.
const openProCheckout = async (user) => {
  await user.click(within(cardOf('Pro')).getByRole('button', { name: 'Assinar Pro' }));
  return screen.findByRole('dialog', { name: 'Assinar Pro' });
};

// The monthly / yearly switch of the plans section.
const cycleTab = (plans, name) => within(within(plans).getByRole('tablist', { name: 'Ciclo de cobrança' })).getByRole('tab', { name });

// Value shown under one labelled fact of the plan summary.
const factOf = (label) => screen.getByText(label).nextElementSibling;

describe('Assinatura: loose ends of the beta', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pinBillingClock();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(useAuth).mockReturnValue({
      user: { id: 'u-1', firstName: 'Marina', lastName: 'Souza', email: 'marina@exemplo.com' },
      isAuthenticated: true,
      hasRole: (role) => role === 'TRAINER',
      refreshUser: vi.fn().mockResolvedValue(null),
    });
    vi.mocked(isNative).mockReturnValue(false);
    server = { plan: makeBetaPlan(), catalog: makeCatalog({ founder: true }), payments: [] };
    routeApi();
    api.post.mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  describe('card warning in the checkout', () => {
    it('warns a BETA trainer whose beta is still running that the card is charged at once and the plan starts after the beta', async () => {
      const user = userEvent.setup();
      await renderPage(makeBetaPlan({ betaEndsAt: '2027-02-28T15:00:00.000Z' }));

      const dialog = await openProCheckout(user);

      expect(within(dialog).getByText(CARD_HINT_DEFERRED)).toBeInTheDocument();
      expect(within(dialog).queryByText(CARD_HINT)).not.toBeInTheDocument();
      expect(within(dialog).getByText(PIX_HINT)).toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
    });

    it('warns up to the last second of the beta', async () => {
      const user = userEvent.setup();
      vi.setSystemTime(new Date('2027-03-01T02:59:00.000Z'));
      await renderPage(makeBetaPlan({ betaEndsAt: BETA_END_LAST_SECOND }));

      const dialog = await openProCheckout(user);

      expect(within(dialog).getByText(CARD_HINT_DEFERRED)).toBeInTheDocument();
      expect(within(dialog).queryByText(CARD_HINT)).not.toBeInTheDocument();
    });

    it('warns in the checkout of any plan, not only the recommended one', async () => {
      const user = userEvent.setup();
      await renderPage(makeBetaPlan());

      await user.click(within(cardOf('Starter')).getByRole('button', { name: 'Assinar Starter' }));
      const dialog = await screen.findByRole('dialog', { name: 'Assinar Starter' });

      expect(within(dialog).getByText(CARD_HINT_DEFERRED)).toBeInTheDocument();
    });

    it.each([
      ['a FREE trainer', () => makeFreePlan()],
      ['a trainer on the trial', () => makeTrialPlan()],
      ['a BETA trainer without a beta end', () => makeBetaPlan({ betaEndsAt: null })],
      ['a BETA trainer whose beta end is not a date', () => makeBetaPlan({ betaEndsAt: 'not-a-date' })],
      ['a BETA trainer whose beta already ended', () => makeBetaPlan({ betaEndsAt: '2026-11-30T15:00:00.000Z' })],
      ['a BETA trainer whose beta ended a second ago', () => makeBetaPlan({ betaEndsAt: '2026-12-04T14:59:59.000Z' })],
    ])('keeps the current card hint for %s (regression guard)', async (_label, buildPlan) => {
      const user = userEvent.setup();
      await renderPage(buildPlan());

      const dialog = await openProCheckout(user);

      expect(within(dialog).getByText(CARD_HINT)).toBeInTheDocument();
      expect(within(dialog).getByText(PIX_HINT)).toBeInTheDocument();
      expect(dialog).not.toHaveTextContent('depois do beta');
    });
  });

  describe('cycle of a plan bought during the beta', () => {
    it('opens on the yearly tab, with the yearly price on the bought card, for a yearly plan', async () => {
      const { plans } = await renderPage(makeBoughtDuringBeta({ billingCycle: 'YEARLY', priceAmount: 299 }));

      expect(cycleTab(plans, 'Anual')).toHaveAttribute('aria-selected', 'true');
      expect(cycleTab(plans, 'Anual')).toHaveClass('segmented-item--active');
      expect(cycleTab(plans, 'Mensal')).toHaveAttribute('aria-selected', 'false');
      expect(cardOf('Pro')).toHaveClass(DS.CurrentPlanCard);
      expect(cardOf('Pro').querySelector(`.${DS.PriceTag}`)).toHaveTextContent(/R\$\s299,00\s*por ano/);
      expect(within(cardOf('Pro')).getByRole('button', { name: 'Plano contratado' })).toBeDisabled();
    });

    it('still lets the trainer look at the monthly prices from the yearly tab', async () => {
      const user = userEvent.setup();
      const { plans } = await renderPage(makeBoughtDuringBeta({ billingCycle: 'YEARLY', priceAmount: 299 }));
      expect(cycleTab(plans, 'Anual')).toHaveAttribute('aria-selected', 'true');

      await user.click(cycleTab(plans, 'Mensal'));

      expect(cycleTab(plans, 'Mensal')).toHaveAttribute('aria-selected', 'true');
      expect(cardOf('Pro').querySelector(`.${DS.PriceTag}`)).toHaveTextContent(/R\$\s29,90\s*por mês/);
    });

    it.each([
      ['monthly', 'MONTHLY', 29.9],
      ['without a cycle', null, null],
    ])('opens on the monthly tab for a plan bought %s (regression guard)', async (_label, billingCycle, priceAmount) => {
      const { plans } = await renderPage(makeBoughtDuringBeta({ billingCycle, priceAmount }));

      expect(cycleTab(plans, 'Mensal')).toHaveAttribute('aria-selected', 'true');
      expect(cycleTab(plans, 'Anual')).toHaveAttribute('aria-selected', 'false');
      expect(cardOf('Pro').querySelector(`.${DS.PriceTag}`)).toHaveTextContent(/R\$\s29,90\s*por mês/);
    });
  });

  describe.each(['UTC', 'America/Sao_Paulo', 'Asia/Tokyo'])('dates of the summary with the machine on %s', (zone) => {
    beforeEach(() => {
      // why: the day shown must not follow the time zone of the machine; the pool applies TZ to Date at once.
      vi.stubEnv('TZ', zone);
    });

    it('shows the beta end on the Brazilian day: 23:59:59 of 28/02 in Brasília is 28/02/2027', async () => {
      const { summary } = await renderPage(makeBetaPlan({ betaEndsAt: BETA_END_LAST_SECOND }));

      expect(factOf('Valor')).toHaveTextContent('Grátis até 28/02/2027');
      expect(summary).not.toHaveTextContent('01/03/2027');
    });

    it('shows the trial end on the Brazilian day: 22:30 of 19/12 in Brasília is 19/12/2026', async () => {
      const { summary } = await renderPage(makeTrialPlan({ trialEndsAt: '2026-12-20T01:30:00.000Z' }));

      expect(factOf('Valor')).toHaveTextContent('Grátis até 19/12/2026');
      expect(summary).not.toHaveTextContent('20/12/2026');
    });

    it('keeps the day a bought plan starts, from currentPeriodStart (regression guard)', async () => {
      const { summary } = await renderPage(makeBoughtDuringBeta());

      expect(within(summary).getByText('Plano Pro contratado: começa em 30/03/2027.')).toBeInTheDocument();
      expect(within(cardOf('Pro')).getByText('Começa em 30/03/2027')).toBeInTheDocument();
    });
  });
});
