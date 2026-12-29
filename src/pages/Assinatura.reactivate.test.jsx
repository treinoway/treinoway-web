import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, waitFor, within } from '../test/test-utils';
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
  STRIPE_INVOICE_URL,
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
const REACTIVATE_URL = '/trainer/platform-plan/reactivate';
const PORTAL_URL = '/trainer/platform-plan/portal';
const REACTIVATE = 'Reativar assinatura';
const PERIOD_END = '2027-01-29T15:00:00.000Z';
const MISSING_TEXT = 'Nenhum cartão salvo para a renovação. Cadastre um até 29/01/2027 para não perder o Pro.';
const EXPIRING_TEXT = 'O cartão final 4242 vence antes da próxima cobrança. Atualize-o até 29/01/2027 para não perder o Pro.';
const ANSWER = {
  cancelAtPeriodEnd: false,
  nextChargeAt: PERIOD_END,
  nextChargeAmount: 79.9,
  cardStatus: 'OK',
  card: { brand: 'visa', last4: '4242' },
};

let server;
let showToast;
let assign;

// PRO subscriber at full price, renewing on 29/01/2027.
const makePro = (overrides = {}) => makePlan({ priceAmount: 79.9, currentPeriodEnd: PERIOD_END, ...overrides });

// STARTER subscriber whose upgrade to PRO has an open invoice at the given address.
const makeAwaiting = (invoiceUrl) => makePlan({
  tier: 'STARTER',
  pendingTier: 'PRO',
  priceAmount: 19.9,
  pendingUpgradePayment: { amount: 60, invoiceUrl, expiresAt: '2026-12-30T17:23:00.000Z' },
});

// Answers the API from the `server` state of the current test, read at call time.
const routeApi = () => {
  api.get.mockImplementation(async (url) => {
    const answers = {
      [PLAN_URL]: server.plan,
      [`${PLAN_URL}/catalog`]: makeCatalog(),
      [`${PLAN_URL}/payments`]: { payments: [makePlanPayment()] },
    };
    return { data: answers[url] ?? {} };
  });
  api.post.mockImplementation(async (url) => {
    if (url === PORTAL_URL) return { data: { url: STRIPE_PORTAL_URL } };
    return url === REACTIVATE_URL ? server.reactivate() : { data: {} };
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

// Reactivates a cancelled plan whose answer has the given card fields, and returns the warning Banner that shows the text.
const reactivateWithNotice = async (user, cardFields, text) => {
  server.reactivate = async () => {
    server.plan = makePro();
    return { data: { ...ANSWER, ...cardFields } };
  };
  await renderPage(makePro({ cancelAtPeriodEnd: true }));
  await user.click(screen.getByRole('button', { name: REACTIVATE }));
  const banner = (await screen.findByText(text)).closest('.ds-banner');
  await waitFor(() => expect(screen.queryByRole('button', { name: REACTIVATE })).not.toBeInTheDocument());
  return banner;
};

// Number of POSTs made to one URL so far.
const postCount = (url) => api.post.mock.calls.filter(([called]) => called === url).length;

describe('Assinatura: reactivation and open upgrade invoice', () => {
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
    server = { plan: makePro(), reactivate: async () => ({ data: ANSWER }) };
    routeApi();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('reactivates at once, with no dialog, and shows the plan renewing again', async () => {
    const user = userEvent.setup();
    const summary = await renderPage(makePro({ cancelAtPeriodEnd: true }));
    server.reactivate = async () => {
      server.plan = makePro();
      return { data: ANSWER };
    };

    await user.click(within(summary).getByRole('button', { name: REACTIVATE }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Assinatura cancelada')).not.toBeInTheDocument());
    expect(postCount(REACTIVATE_URL)).toBe(1);
    expect(showToast).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/^Assinatura reativada\./), 'success');
    expect(screen.getByRole('button', { name: 'Mudar para Diamond' })).toBeEnabled();
  });

  it('disables the button with "Carregando..." while the request runs', async () => {
    const user = userEvent.setup();
    server.reactivate = () => new Promise(() => {});
    const summary = await renderPage(makePro({ cancelAtPeriodEnd: true }));

    await user.click(within(summary).getByRole('button', { name: REACTIVATE }));

    expect(within(within(summary).getByRole('note')).getByRole('button', { name: 'Carregando...' })).toBeDisabled();
  });

  it('says the catalog price of the lower plan scheduled before the cancel', async () => {
    const summary = await renderPage(makePro({ cancelAtPeriodEnd: true, pendingTier: 'STARTER' }));

    await waitFor(() => expect(within(summary).getByRole('note')).toHaveTextContent('a próxima cobrança será de R$ 19,90, do Starter, em 29/01/2027.'));
  });

  it('shows the state of the plan after a 409', async () => {
    const user = userEvent.setup();
    const summary = await renderPage(makePro({ cancelAtPeriodEnd: true }));
    server.reactivate = async () => {
      server.plan = makePro({ tier: 'FREE', cancelAtPeriodEnd: false, paymentMethod: null });
      throw makeApiError({ status: 409, error: 'PLATFORM_PLAN_CHANGE_NOT_ALLOWED', userMessage: 'Conflito.' });
    };

    await user.click(within(summary).getByRole('button', { name: REACTIVATE }));

    expect(await within(summary).findByRole('heading', { name: 'Grátis' })).toBeInTheDocument();
    expect(showToast.mock.calls).toEqual([
      ['Não dá mais para reativar esta assinatura. Atualizamos a página com a situação atual do plano.', 'error'],
    ]);
  });

  it('says only until when the plan lasts in the native build', async () => {
    vi.mocked(isNative).mockReturnValue(true);
    const summary = await renderPage(makePro({ cancelAtPeriodEnd: true }));

    const banner = within(summary).getByRole('note');
    expect(banner).toHaveTextContent('Seu Pro continua ativo até 29/01/2027 e não será renovado.');
    expect(banner).not.toHaveTextContent('reativar');
    expect(screen.queryByRole('button', { name: REACTIVATE })).not.toBeInTheDocument();
  });

  it.each([
    ['MISSING', null, MISSING_TEXT],
    ['EXPIRING', ANSWER.card, EXPIRING_TEXT],
  ])('warns about a %s card after the refresh, with a way into the portal', async (cardStatus, card, text) => {
    const user = userEvent.setup();
    const banner = await reactivateWithNotice(user, { cardStatus, card }, text);

    expect(banner).toBeInTheDocument();
    expect(banner).toHaveClass('ds-banner--warning');
    const manage = within(banner).getByRole('button', { name: 'Gerenciar pagamento' });
    expect(manage).toHaveClass('btn', 'btn--secondary');
    await user.click(manage);

    await waitFor(() => expect(assign).toHaveBeenCalledWith(STRIPE_PORTAL_URL));
  });

  it('removes the card warning from "Fechar aviso"', async () => {
    const user = userEvent.setup();
    const banner = await reactivateWithNotice(user, { cardStatus: 'MISSING', card: null }, MISSING_TEXT);

    await user.click(within(banner).getByRole('button', { name: 'Fechar aviso' }));

    expect(screen.queryByText(MISSING_TEXT)).not.toBeInTheDocument();
  });

  it('removes the card warning when a plan change is asked', async () => {
    const user = userEvent.setup();
    await reactivateWithNotice(user, { cardStatus: 'MISSING', card: null }, MISSING_TEXT);

    await user.click(screen.getByRole('button', { name: 'Mudar para Diamond' }));

    expect(screen.queryByText(MISSING_TEXT)).not.toBeInTheDocument();
  });

  it('sends "Pagar fatura" straight to the open invoice', async () => {
    const user = userEvent.setup();
    await renderPage(makeAwaiting(STRIPE_INVOICE_URL));

    await user.click(screen.getByRole('button', { name: 'Pagar fatura' }));

    await waitFor(() => expect(assign.mock.calls).toEqual([[STRIPE_INVOICE_URL]]));
    expect(postCount(PORTAL_URL)).toBe(0);
  });

  it.each([
    ['missing', null],
    ['not https', 'http://invoice.stripe.com/i/acct_test/in_upgrade_1'],
    ['a script', 'javascript:alert(1)'],
  ])('opens the portal from "Pagar fatura" when the invoice address is %s', async (_label, invoiceUrl) => {
    const user = userEvent.setup();
    await renderPage(makeAwaiting(invoiceUrl));

    await user.click(screen.getByRole('button', { name: 'Pagar fatura' }));

    await waitFor(() => expect(assign.mock.calls).toEqual([[STRIPE_PORTAL_URL]]));
  });
});
