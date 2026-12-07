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
  makeTrialPlan,
  makeFreePlan,
  makeCatalog,
  makePlanPayment,
  makeApiError,
  pinBillingClock,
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
const CANCEL_URL = '/trainer/platform-plan/cancel';
const PREVIEW_PATH = '/trainer/platform-plan/change/preview';

const DS = { ConfirmDialog: 'ds-dialog', Modal: 'ds-modal' };
const PIX = { billingType: 'PIX' };
const PIX_CODE = '00020126580014br.gov.bcb.pix0136teufit-exemplo';
const NO_LINKS = { checkoutUrl: null, qrCode: null, pixCopyPaste: null };

const DISCARD = 'Descartar assinatura pendente';
const CANCEL = 'Cancelar assinatura';
const CONFIRM_CHANGE = 'Mudar de plano';
const LOADING = 'Carregando...';
const BETA_FREE_UNTIL = 'Grátis até 28/02/2027';
const BETA_PRICE = /R\$\s?29,90/;

const UPGRADE_WITH_CHARGE = 'Mudar para o Platinum? Você paga agora R$ 29,05, a diferença dos dias que faltam neste período.';
const UPGRADE_NO_CHARGE = 'Mudar para o Platinum? A mudança vale agora, sem cobrança.';
const DOWNGRADE_DATED = 'Mudar para o Starter? A mudança vale a partir de 06/01/2027.';
const GENERIC_UPGRADE = 'Mudar para o Platinum? Você paga agora só a diferença dos dias que faltam neste período.';
const GENERIC_DOWNGRADE = 'Mudar para o Starter? A mudança vale a partir da próxima renovação; até lá você continua no plano atual.';

const CURRENT_PAID = 'Cancelar assinatura? Você continua no Platinum até 04/01/2027. Depois disso a conta vai para o Grátis e nenhum dado é apagado.';
const GUARANTEE_PAID = 'Você está na garantia de 7 dias. Ao cancelar, devolvemos o valor pago e sua conta vai para o plano Grátis agora.';
const NO_REFUND_PREFIX = 'Sem reembolso';

const PREVIEW_UPGRADE = { tier: 'PLATINUM', kind: 'UPGRADE', amount: 29.05, effectiveAt: '2026-12-04' };
const PREVIEW_UPGRADE_FREE = { tier: 'PLATINUM', kind: 'UPGRADE', amount: 0, effectiveAt: '2026-12-04' };
const PREVIEW_DOWNGRADE = { tier: 'STARTER', kind: 'DOWNGRADE', amount: null, effectiveAt: '2027-01-06' };

let server;
let showToast;
let refreshUser;

/**
 * Tier a GET asked a change preview for, read from the query string or from axios `params`.
 * @param {string} url - URL of the request.
 * @param {object} [config] - axios config of the request.
 * @returns {string|null} the tier, or null when the request is not a preview.
 */
const previewTierOf = (url, config) => {
  if (typeof url !== 'string' || !url.startsWith(PREVIEW_PATH)) return null;
  const query = new URLSearchParams(url.split('?')[1] ?? '');
  return query.get('tier') ?? config?.params?.tier ?? '';
};

// Tiers of every change preview requested so far, in order.
const previewTiers = () => api.get.mock.calls.map(([url, config]) => previewTierOf(url, config)).filter((tier) => tier !== null);

// Turns a slot of the fake server into the axios answer: a Promise as is, an Error rejected, anything else as `data`.
const answer = (value) => {
  if (value instanceof Promise) return value;
  return value instanceof Error ? Promise.reject(value) : Promise.resolve({ data: value });
};

// Answers the GETs of the page from the `server` state of the current test; `server.preview(tier)` answers the change preview.
const routeApi = () => {
  api.get.mockImplementation((url, config) => {
    const previewTier = previewTierOf(url, config);
    if (previewTier !== null) return answer(server.preview(previewTier));
    const slots = {
      [PLAN_URL]: server.plan,
      [CATALOG_URL]: server.catalog,
      [PAYMENTS_URL]: { payments: server.payments },
    };
    return answer(url in slots ? slots[url] : {});
  });
};

// Sets what the API returns, renders the page and waits for the plan summary.
const renderPage = async (state = {}) => {
  Object.assign(server, state);
  const view = renderWithRouter(<Assinatura />, { route: '/assinatura' });
  const summary = await screen.findByRole('region', { name: 'Seu plano' });
  return { ...view, summary };
};

// Plan card of one tier, found by its name (waits for the catalog).
const findCard = (name) => screen.findByRole('article', { name });

// Number of GETs made to one URL so far.
const getCount = (url) => api.get.mock.calls.filter(([called]) => called === url).length;

// Presses "Mudar para <plan>" on its card.
const pressChange = async (user, name) => {
  await user.click(within(await findCard(name)).getByRole('button', { name: `Mudar para ${name}` }));
};

// The confirm dialog on screen.
const dialog = () => screen.getByRole('alertdialog');

// Opens the cancel dialog from the summary and returns it.
const openCancel = async (user, summary) => {
  await user.click(within(summary).getByRole('button', { name: CANCEL }));
  return dialog();
};

describe('Assinatura: QA gaps of the subscription page', () => {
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
      preview: () => ({}),
    };
    routeApi();
    api.post.mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('BETA trainer with an unpaid pending checkout', () => {
    it.each([
      ['with the payment method of the checkout', PIX],
      ['without a payment method', null],
    ])('shows the beta value, not the price of the checkout, in the summary (%s)', async (_label, paymentMethod) => {
      const { summary } = await renderPage({
        plan: makeBetaPlan({ checkoutPending: true, priceAmount: 29.9, billingCycle: 'MONTHLY', paymentMethod }),
        catalog: makeCatalog(),
        payments: [],
      });

      expect(within(summary).getByText(BETA_FREE_UNTIL)).toBeInTheDocument();
      expect(summary).not.toHaveTextContent(BETA_PRICE);
    });

    it('keeps the beta value of a BETA trainer with no checkout (regression guard)', async () => {
      const { summary } = await renderPage({ plan: makeBetaPlan({ checkoutPending: false }), catalog: makeCatalog(), payments: [] });

      expect(within(summary).getByText(BETA_FREE_UNTIL)).toBeInTheDocument();
    });
  });

  describe('pending checkout driven by checkoutPending', () => {
    it.each([
      ['a BETA trainer', () => makeBetaPlan({ checkoutPending: true, paymentMethod: null })],
      ['a FREE trainer', () => makeFreePlan({ checkoutPending: true, paymentMethod: null })],
      ['a DIAMOND trial', () => makeTrialPlan({ checkoutPending: true, paymentMethod: null })],
    ])('offers "Descartar assinatura pendente" to %s whose plan says checkoutPending, even without a payment method', async (_label, buildPlan) => {
      const { summary } = await renderPage({ plan: buildPlan(), catalog: makeCatalog(), payments: [] });

      const discard = within(summary).getByRole('button', { name: DISCARD });
      expect(discard).toHaveClass('btn');
      expect(discard).not.toHaveClass('btn--primary');
      expect(screen.queryByRole('button', { name: CANCEL })).not.toBeInTheDocument();
    });

    it('asks in a ConfirmDialog and discards through the cancel endpoint for a BETA trainer with checkoutPending', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { cancelAtPeriodEnd: false } });
      const { summary } = await renderPage({
        plan: makeBetaPlan({ checkoutPending: true, priceAmount: 29.9, billingCycle: 'MONTHLY', paymentMethod: null }),
        catalog: makeCatalog(),
        payments: [],
      });

      await user.click(within(summary).getByRole('button', { name: DISCARD }));

      expect(dialog()).toHaveClass(DS.ConfirmDialog);
      expect(dialog()).toHaveAccessibleName(/^Descartar a assinatura pendente\?/);
      server.plan = makeBetaPlan({ checkoutPending: false });
      await user.click(within(dialog()).getByRole('button', { name: DISCARD }));

      await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
      expect(api.post.mock.calls[0][0]).toBe(CANCEL_URL);
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      await waitFor(() => expect(screen.queryByRole('button', { name: DISCARD })).not.toBeInTheDocument());
    });

    it('offers neither discard nor cancel to a BETA trainer without checkoutPending (regression guard)', async () => {
      await renderPage({ plan: makeBetaPlan({ checkoutPending: false }), catalog: makeCatalog(), payments: [] });

      expect(screen.queryByRole('button', { name: DISCARD })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: CANCEL })).not.toBeInTheDocument();
    });

    it('keeps "Cancelar assinatura" for a paying subscriber without checkoutPending (regression guard)', async () => {
      const { summary } = await renderPage({ plan: makePlan({ checkoutPending: false }) });

      expect(within(summary).getByRole('button', { name: CANCEL })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: DISCARD })).not.toBeInTheDocument();
    });
  });

  describe('change-plan dialog with the preview of the change', () => {
    beforeEach(() => {
      server.plan = makePlan({ tier: 'PRO', priceAmount: 29.9 });
    });

    it('requests the preview of the chosen tier and states the prorated amount of an upgrade', async () => {
      const user = userEvent.setup();
      server.preview = () => PREVIEW_UPGRADE;
      await renderPage();

      await pressChange(user, 'Platinum');

      await waitFor(() => expect(previewTiers()).toEqual(['PLATINUM']));
      await waitFor(() => expect(dialog()).toHaveAccessibleName(
        /^Mudar para o Platinum\? Você paga agora R\$\s29,05, a diferença dos dias que faltam neste período\.$/,
      ));
      expect(dialog()).toHaveClass(DS.ConfirmDialog);
      expect(within(dialog()).getByRole('button', { name: CONFIRM_CHANGE })).toBeEnabled();
      expect(api.post).not.toHaveBeenCalled();
    });

    it('posts the change of tier, as today, when the previewed upgrade is confirmed', async () => {
      const user = userEvent.setup();
      server.preview = () => PREVIEW_UPGRADE;
      api.post.mockResolvedValue({ data: { tier: 'PRO', pendingTier: 'PLATINUM', ...NO_LINKS, pixCopyPaste: PIX_CODE, amount: 29.05 } });
      await renderPage();
      await pressChange(user, 'Platinum');
      await waitFor(() => expect(dialog()).toHaveAccessibleName(/Você paga agora R\$\s29,05/));

      await user.click(within(dialog()).getByRole('button', { name: CONFIRM_CHANGE }));

      await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
      expect(api.post).toHaveBeenCalledWith(CHANGE_URL, { tier: 'PLATINUM' });
      expect(await screen.findByRole('dialog', { name: 'Pague com Pix' })).toHaveClass(DS.Modal);
    });

    it('says the change is applied now with no charge when the upgrade amount is zero', async () => {
      const user = userEvent.setup();
      server.preview = () => PREVIEW_UPGRADE_FREE;
      await renderPage();

      await pressChange(user, 'Platinum');

      await waitFor(() => expect(previewTiers()).toEqual(['PLATINUM']));
      await waitFor(() => expect(dialog()).toHaveAccessibleName(UPGRADE_NO_CHARGE));
      expect(dialog()).not.toHaveTextContent(/R\$/);
      expect(within(dialog()).getByRole('button', { name: CONFIRM_CHANGE })).toBeEnabled();
    });

    it('states the day a downgrade takes effect, from the date-only effectiveAt with no time-zone shift', async () => {
      const user = userEvent.setup();
      server.preview = () => PREVIEW_DOWNGRADE;
      await renderPage();

      await pressChange(user, 'Starter');

      await waitFor(() => expect(previewTiers()).toEqual(['STARTER']));
      await waitFor(() => expect(dialog()).toHaveAccessibleName(DOWNGRADE_DATED));
      expect(dialog()).not.toHaveTextContent('05/01/2027');
    });

    it('keeps the confirm button disabled and reading "Carregando..." while the preview loads, then enables it', async () => {
      const user = userEvent.setup();
      let release;
      server.preview = () => new Promise((resolve) => { release = resolve; });
      await renderPage();

      await pressChange(user, 'Platinum');

      await waitFor(() => expect(previewTiers()).toEqual(['PLATINUM']));
      const busy = within(dialog()).getByRole('button', { name: LOADING });
      expect(busy).toBeDisabled();
      expect(within(dialog()).queryByRole('button', { name: CONFIRM_CHANGE })).not.toBeInTheDocument();
      await user.click(busy);
      expect(api.post).not.toHaveBeenCalled();

      release({ data: PREVIEW_UPGRADE });

      await waitFor(() => expect(within(dialog()).getByRole('button', { name: CONFIRM_CHANGE })).toBeEnabled());
      expect(dialog()).toHaveAccessibleName(/^Mudar para o Platinum\? Você paga agora R\$\s29,05/);
    });

    it('falls back to the generic upgrade question and still confirms when the preview fails', async () => {
      const user = userEvent.setup();
      server.preview = () => makeApiError({ status: 500, error: 'INTERNAL_ERROR', messageCode: 'server.error', userMessage: 'Erro interno.' });
      await renderPage();

      await pressChange(user, 'Platinum');

      await waitFor(() => expect(previewTiers()).toEqual(['PLATINUM']));
      await waitFor(() => expect(within(dialog()).getByRole('button', { name: CONFIRM_CHANGE })).toBeEnabled());
      expect(dialog()).toHaveAccessibleName(GENERIC_UPGRADE);
      await user.click(within(dialog()).getByRole('button', { name: CONFIRM_CHANGE }));
      await waitFor(() => expect(api.post).toHaveBeenCalledWith(CHANGE_URL, { tier: 'PLATINUM' }));
    });

    it('falls back to the generic downgrade question and still confirms when the preview fails', async () => {
      const user = userEvent.setup();
      server.preview = () => makeApiError({ status: 503, error: 'SERVICE_UNAVAILABLE', messageCode: 'server.unavailable' });
      await renderPage();

      await pressChange(user, 'Starter');

      await waitFor(() => expect(previewTiers()).toEqual(['STARTER']));
      await waitFor(() => expect(within(dialog()).getByRole('button', { name: CONFIRM_CHANGE })).toBeEnabled());
      expect(dialog()).toHaveAccessibleName(GENERIC_DOWNGRADE);
      await user.click(within(dialog()).getByRole('button', { name: CONFIRM_CHANGE }));
      await waitFor(() => expect(api.post).toHaveBeenCalledWith(CHANGE_URL, { tier: 'STARTER' }));
    });

    it('changes nothing from "Cancelar" after the preview, and previews each tier the trainer opens', async () => {
      const user = userEvent.setup();
      server.preview = (tier) => (tier === 'STARTER' ? PREVIEW_DOWNGRADE : PREVIEW_UPGRADE);
      await renderPage();

      await pressChange(user, 'Platinum');
      await waitFor(() => expect(dialog()).toHaveAccessibleName(/Você paga agora R\$\s29,05/));
      await user.click(within(dialog()).getByRole('button', { name: 'Cancelar' }));

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();

      await pressChange(user, 'Starter');

      await waitFor(() => expect(dialog()).toHaveAccessibleName(DOWNGRADE_DATED));
      expect(previewTiers()).toEqual(['PLATINUM', 'STARTER']);
      expect(api.post).not.toHaveBeenCalled();
    });
  });

  describe('cancel dialog out of the guarantee', () => {
    it.each([
      ['OTHER_PAYMENT', 'Sem reembolso: a garantia vale só para o primeiro pagamento da conta.'],
      ['WINDOW_ENDED', 'Sem reembolso: os 7 dias da garantia já passaram.'],
      ['AI_ACTIONS_EXCEEDED', 'Sem reembolso: a garantia vale para até 20 ações do iArnold.'],
      ['AI_MESSAGES_EXCEEDED', 'Sem reembolso: a garantia vale para até 50 mensagens ao iArnold.'],
    ])('adds the no-refund line of %s under the current cancel question', async (reason, line) => {
      const user = userEvent.setup();
      const { summary } = await renderPage({ plan: makePlan({ guarantee: { eligible: false, endsAt: null }, guaranteeReason: reason }) });

      const cancelDialog = await openCancel(user, summary);

      expect(cancelDialog).toHaveClass(DS.ConfirmDialog);
      expect(cancelDialog).toHaveTextContent(CURRENT_PAID);
      expect(cancelDialog).toHaveTextContent(line);
      expect(cancelDialog.textContent.split(NO_REFUND_PREFIX)).toHaveLength(2);
      expect(within(cancelDialog).getByRole('button', { name: CANCEL })).toHaveClass('btn--danger');
      expect(api.post).not.toHaveBeenCalled();
    });

    it('adds no line when the service gives no reason (regression guard)', async () => {
      const user = userEvent.setup();
      const { summary } = await renderPage({ plan: makePlan({ guarantee: { eligible: false, endsAt: null }, guaranteeReason: null }) });

      const cancelDialog = await openCancel(user, summary);

      expect(cancelDialog).toHaveAccessibleName(CURRENT_PAID);
      expect(cancelDialog).not.toHaveTextContent(NO_REFUND_PREFIX);
    });

    it('keeps the guarantee question, with no no-refund line, inside the guarantee (regression guard)', async () => {
      const user = userEvent.setup();
      const { summary } = await renderPage({
        plan: makePlan({ guarantee: { eligible: true, endsAt: '2026-12-11T15:00:00.000Z' }, guaranteeReason: null }),
      });

      const cancelDialog = await openCancel(user, summary);

      expect(cancelDialog).toHaveAccessibleName(GUARANTEE_PAID);
      expect(cancelDialog).not.toHaveTextContent(NO_REFUND_PREFIX);
    });

    it('closes without a request from "Manter assinatura" when the line is shown', async () => {
      const user = userEvent.setup();
      const { summary } = await renderPage({ plan: makePlan({ guarantee: { eligible: false, endsAt: null }, guaranteeReason: 'WINDOW_ENDED' }) });
      const cancelDialog = await openCancel(user, summary);
      expect(cancelDialog).toHaveTextContent('Sem reembolso: os 7 dias da garantia já passaram.');

      await user.click(within(cancelDialog).getByRole('button', { name: 'Manter assinatura' }));

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
    });
  });

  describe('"Já paguei" after a plan change with a charge', () => {
    it('reads the plan again and refreshes the signed-in user when the trainer says it is paid', async () => {
      const user = userEvent.setup();
      server.plan = makePlan({ tier: 'PRO', priceAmount: 29.9 });
      server.preview = () => PREVIEW_UPGRADE;
      api.post.mockResolvedValue({ data: { tier: 'PRO', pendingTier: 'PLATINUM', ...NO_LINKS, pixCopyPaste: PIX_CODE, amount: 29.05 } });
      await renderPage();
      await pressChange(user, 'Platinum');
      await waitFor(() => expect(within(dialog()).getByRole('button', { name: CONFIRM_CHANGE })).toBeEnabled());
      await user.click(within(dialog()).getByRole('button', { name: CONFIRM_CHANGE }));
      const modal = await screen.findByRole('dialog', { name: 'Pague com Pix' });
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      await waitFor(() => expect(refreshUser).toHaveBeenCalledTimes(1));
      server.plan = makePlan({ tier: 'PLATINUM', priceAmount: 59.9 });

      await user.click(within(modal).getByRole('button', { name: 'Já paguei' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(3));
      await waitFor(() => expect(refreshUser).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(within(screen.getByRole('region', { name: 'Seu plano' })).getByRole('heading', { name: 'Platinum' })).toBeInTheDocument());
    });
  });
});
