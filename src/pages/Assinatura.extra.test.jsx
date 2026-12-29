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
  RAW_SERVER_MESSAGE,
  STRIPE_CHECKOUT_URL,
  STRIPE_INVOICE_URL,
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
const CHECKOUT_URL = '/trainer/platform-plan/checkout';
const CHANGE_URL = '/trainer/platform-plan/change';
const CANCEL_URL = '/trainer/platform-plan/cancel';
const STUDENTS_URL = '/trainer/students';

const DS = { Modal: 'ds-modal', ConfirmDialog: 'ds-dialog', Banner: 'ds-banner', Badge: 'badge' };
const NO_LINKS = { checkoutUrl: null, qrCode: null, pixCopyPaste: null };

const ROSTER = [
  { id: 's1', firstName: 'Ana', lastName: 'Lima', email: 'ana@exemplo.com', blockers: [] },
  { id: 's2', firstName: 'João', lastName: 'Alves', email: 'joao@exemplo.com', blockers: ['blocked_on_plan'] },
];

const scrollIntoViewBefore = Element.prototype.scrollIntoView;

let server;
let showToast;
let refreshUser;
let assign;

// Answers the GETs of the page from the `server` state of the current test; an Error in a slot rejects that request.
const routeApi = () => {
  api.get.mockImplementation((url) => {
    const slots = {
      [PLAN_URL]: server.plan,
      [CATALOG_URL]: server.catalog,
      [PAYMENTS_URL]: server.payments instanceof Error ? server.payments : { payments: server.payments },
      [STUDENTS_URL]: server.students,
    };
    const answer = url in slots ? slots[url] : {};
    if (answer instanceof Promise) return answer;
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve({ data: answer });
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

// Diamond to Starter downgrade that waits for the renewal on 29/01/2027.
const makeDowngrade = () =>
  makePlan({ tier: 'DIAMOND', priceAmount: 89.9, pendingTier: 'STARTER', currentPeriodEnd: '2027-01-29T15:00:00.000Z' });

// Presses "Mudar para <plan>" and confirms the dialog.
const changeTo = async (user, name) => {
  await user.click(within(await findCard(name)).getByRole('button', { name: `Mudar para ${name}` }));
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Mudar de plano' }));
};

// Opens the checkout of a plan and presses "Ir para pagamento".
const checkoutOf = async (user, name) => {
  await user.click(within(await findCard(name)).getByRole('button', { name: `Assinar ${name}` }));
  const dialog = screen.getByRole('dialog', { name: `Assinar ${name}` });
  await user.click(within(dialog).getByRole('button', { name: 'Ir para pagamento' }));
};

describe('Assinatura extras', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pinBillingClock();
    Element.prototype.scrollIntoView = vi.fn();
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
      students: ROSTER,
    };
    routeApi();
    api.post.mockResolvedValue({ data: {} });
    api.put.mockResolvedValue({ data: { active: 1, blocked: 1, cap: 3 } });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    Element.prototype.scrollIntoView = scrollIntoViewBefore;
  });

  describe('change plan', () => {
    it('asks about an upgrade in a ConfirmDialog before any request', async () => {
      const user = userEvent.setup();
      await renderPage();

      await user.click(within(await findCard('Diamond')).getByRole('button', { name: 'Mudar para Diamond' }));

      const dialog = screen.getByRole('alertdialog');
      expect(dialog).toHaveClass(DS.ConfirmDialog);
      expect(dialog).toHaveAccessibleName('Mudar para o Diamond? Você paga agora só a diferença dos dias que faltam neste período.');
      expect(within(dialog).getByRole('button', { name: 'Mudar de plano' })).toHaveClass('btn--primary');
      expect(api.post).not.toHaveBeenCalled();
    });

    it('asks about a downgrade saying it applies at the next renewal', async () => {
      const user = userEvent.setup();
      await renderPage();

      await user.click(within(await findCard('Starter')).getByRole('button', { name: 'Mudar para Starter' }));

      expect(screen.getByRole('alertdialog')).toHaveAccessibleName(
        'Mudar para o Starter? A mudança vale a partir da próxima renovação; até lá você continua no plano atual.',
      );
      expect(api.post).not.toHaveBeenCalled();
    });

    it('changes nothing from "Cancelar"', async () => {
      const user = userEvent.setup();
      await renderPage();

      await user.click(within(await findCard('Diamond')).getByRole('button', { name: 'Mudar para Diamond' }));
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }));

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
      expect(getCount(PLAN_URL)).toBe(1);
      expect(showToast).not.toHaveBeenCalled();
    });

    it('posts the tier and sends the browser to the Stripe page when the upgrade answers with a checkoutUrl', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { tier: 'PRO', pendingTier: 'DIAMOND', ...NO_LINKS, checkoutUrl: STRIPE_INVOICE_URL, amount: 12.34 } });
      await renderPage();

      await changeTo(user, 'Diamond');

      await waitFor(() => expect(assign).toHaveBeenCalledWith(STRIPE_INVOICE_URL));
      expect(assign).toHaveBeenCalledTimes(1);
      expect(api.post).toHaveBeenCalledTimes(1);
      expect(api.post).toHaveBeenCalledWith(CHANGE_URL, { tier: 'DIAMOND' });
      expect(showToast).not.toHaveBeenCalled();
    });

    it('opens no payment Modal after an upgrade: no Pix code, no link, no "Já paguei"', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { tier: 'PRO', pendingTier: 'DIAMOND', ...NO_LINKS, checkoutUrl: STRIPE_INVOICE_URL, amount: 12.34 } });
      await renderPage();

      await changeTo(user, 'Diamond');

      await waitFor(() => expect(assign).toHaveBeenCalled());
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Já paguei' })).not.toBeInTheDocument();
      expect(document.body).not.toHaveTextContent(/pix|asaas/i);
    });

    it('ends in the charge banner, never a toast or a payment Modal, when an upgrade answer carries old Pix fields but no checkoutUrl', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { tier: 'DIAMOND', pendingTier: null, ...NO_LINKS, pixCopyPaste: '00020126580014br.gov.bcb.pix', amount: 12.34 } });
      await renderPage();

      await changeTo(user, 'Diamond');

      expect(await screen.findByText('Plano alterado para Diamond.')).toBeInTheDocument();
      expect(document.body).toHaveTextContent('Cobramos R$ 12,34 no seu cartão');
      expect(showToast).not.toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(assign).not.toHaveBeenCalled();
    });

    it('confirms a scheduled downgrade with the date in a success toast, with no payment Modal, and refreshes', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { tier: 'PRO', pendingTier: 'STARTER', effectiveAt: '2027-01-04T15:00:00.000Z' } });
      const { summary } = await renderPage();
      await findCard('Starter');
      server.plan = makePlan({ pendingTier: 'STARTER' });

      await changeTo(user, 'Starter');

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Seu plano muda para Starter em 04/01/2027.', 'success'));
      expect(api.post).toHaveBeenCalledWith(CHANGE_URL, { tier: 'STARTER' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      await waitFor(() => expect(getCount(PAYMENTS_URL)).toBe(2));
      expect(refreshUser).toHaveBeenCalledTimes(1);
      expect(await within(summary).findByRole('note')).toHaveTextContent('Você continua no Pro até 04/01/2027.');
    });

    it('says "na próxima renovação" when the downgrade has no date', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { tier: 'PRO', pendingTier: 'STARTER', effectiveAt: null } });
      await renderPage();

      await changeTo(user, 'Starter');

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Seu plano muda para Starter na próxima renovação.', 'success'));
      expect(showToast).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
    });

    it('says "Plano alterado" and shows the new current plan when a small upgrade is applied at once', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { tier: 'DIAMOND', pendingTier: null, ...NO_LINKS, amount: 0 } });
      await renderPage();
      await findCard('Diamond');
      server.plan = makePlan({ tier: 'DIAMOND', priceAmount: 89.9 });

      await changeTo(user, 'Diamond');

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Plano alterado para Diamond.', 'success'));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      await waitFor(() => expect(getCount(PAYMENTS_URL)).toBe(2));
      await waitFor(async () => expect(await findCard('Diamond')).toHaveClass('plan-card--current'));
      expect(within(await findCard('Diamond')).getByRole('button', { name: 'Seu plano' })).toBeDisabled();
    });

    it('shows error.userMessage in an error toast, never the raw server message, when the change is refused', async () => {
      const user = userEvent.setup();
      api.post.mockRejectedValue(makeApiError({
        status: 409,
        error: 'CONFLICT',
        messageCode: 'resource.conflict',
        userMessage: 'Já existe uma mudança de plano pendente.',
      }));
      await renderPage();

      await changeTo(user, 'Diamond');

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Já existe uma mudança de plano pendente.', 'error'));
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(showToast.mock.calls[0][0]).not.toContain(RAW_SERVER_MESSAGE);
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(getCount(PLAN_URL)).toBe(1);
      expect(screen.getByRole('article', { name: 'Pro' })).toHaveClass('plan-card--current');
    });
  });

  describe('pending tier', () => {
    it('says when a Diamond to Starter downgrade happens and the catalog price it will charge', async () => {
      const { summary } = await renderPage({ plan: makeDowngrade() });

      const badge = within(await findCard('Starter')).getByText('Começa em 29/01/2027');
      expect(badge).toHaveClass(DS.Badge, 'badge--brand');
      const banner = within(summary).getByRole('note');
      expect(banner).toHaveClass(DS.Banner);
      expect(banner).toHaveTextContent('Você continua no Diamond até 29/01/2027. Depois, seu plano muda para o Starter, por R$ 19,90 por mês.');
      expect(within(summary).getByText('Próxima cobrança').nextElementSibling).toHaveTextContent('R$ 19,90 em 29/01/2027');
      expect(within(summary).getByText('Valor').nextElementSibling).toHaveTextContent('R$ 89,90 por mês');
      expect(screen.queryByText('Mudança pendente')).not.toBeInTheDocument();
    });

    it('still says when the downgrade happens, without a price, when the catalog fails to load', async () => {
      const { summary } = await renderPage({
        plan: makeDowngrade(),
        catalog: makeApiError({ status: 500, userMessage: 'Planos indisponíveis.' }),
      });

      expect(await screen.findByText('Planos indisponíveis.')).toBeInTheDocument();
      expect(within(summary).getByRole('note')).toHaveTextContent('Você continua no Diamond até 29/01/2027. Depois, seu plano muda para o Starter.');
      expect(within(summary).getByText('Próxima cobrança').nextElementSibling).toHaveTextContent(/^29\/01\/2027$/);
    });

    it('shows neither without a pending change', async () => {
      const { summary } = await renderPage();
      await findCard('Pro');

      expect(screen.queryByText('Mudança pendente')).not.toBeInTheDocument();
      expect(screen.queryByText(/^Começa /)).not.toBeInTheDocument();
      expect(summary).not.toHaveTextContent('pendente');
      expect(within(summary).queryByRole('note')).not.toBeInTheDocument();
    });
  });

  describe('checkout', () => {
    it('posts the card checkout and sends the browser to the Stripe Checkout URL, with no payment Modal', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({
        data: { subscriptionId: 'sub-1', ...NO_LINKS, checkoutUrl: STRIPE_CHECKOUT_URL, amount: 47.9, firstChargeDate: '2027-03-30', billingCycle: 'MONTHLY', checkoutPending: true },
      });
      await renderPage({ plan: makeBetaPlan(), payments: [] });

      await checkoutOf(user, 'Pro');

      await waitFor(() => expect(assign).toHaveBeenCalledWith(STRIPE_CHECKOUT_URL));
      expect(api.post).toHaveBeenCalledWith(CHECKOUT_URL, { tier: 'PRO', billingCycle: 'MONTHLY', billingType: 'CREDIT_CARD' });
      expect(screen.queryByRole('dialog', { name: /Pague com|Assinatura registrada/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Já paguei' })).not.toBeInTheDocument();
    });

    it('does not read the plan again when the checkout is dismissed before any charge', async () => {
      const user = userEvent.setup();
      await renderPage({ plan: makeBetaPlan(), payments: [] });

      await user.click(within(await findCard('Pro')).getByRole('button', { name: 'Assinar Pro' }));
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Agora não' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(getCount(PLAN_URL)).toBe(1);
      expect(refreshUser).not.toHaveBeenCalled();
    });

    it('does not read the plan again when the checkout is closed after a refused request', async () => {
      const user = userEvent.setup();
      api.post.mockRejectedValue(makeApiError({ status: 502, messageCode: 'platformPlan.checkoutFailed', userMessage: 'Não foi possível iniciar o pagamento.' }));
      await renderPage({ plan: makeBetaPlan(), payments: [] });
      await checkoutOf(user, 'Pro');
      const dialog = screen.getByRole('dialog', { name: 'Assinar Pro' });
      await within(dialog).findByText('Não foi possível iniciar o pagamento.');
      expect(assign).not.toHaveBeenCalled();

      await user.click(within(dialog).getByRole('button', { name: 'Agora não' }));

      expect(getCount(PLAN_URL)).toBe(1);
      expect(refreshUser).not.toHaveBeenCalled();
    });
  });

  describe('catalog', () => {
    it('shows "Carregando..." in the plans section while the catalog is being read, with the summary already on screen', async () => {
      const { summary } = await renderPage({ catalog: new Promise(() => {}) });

      const plans = screen.getByRole('region', { name: 'Planos' });
      expect(within(plans).getByRole('status')).toHaveTextContent('Carregando...');
      expect(screen.queryByRole('article')).not.toBeInTheDocument();
      expect(within(summary).getByRole('heading', { name: 'Pro' })).toBeInTheDocument();
    });

    it('shows error.userMessage in an error Banner with a retry, never the raw server message', async () => {
      const failure = makeApiError({ status: 500, error: 'INTERNAL', messageCode: 'server.internal', userMessage: 'Não foi possível carregar os planos.' });
      const { summary } = await renderPage({ catalog: failure });

      const plans = screen.getByRole('region', { name: 'Planos' });
      const banner = await within(plans).findByRole('alert');
      expect(banner).toHaveClass(DS.Banner, 'ds-banner--error');
      expect(banner).toHaveTextContent('Não foi possível carregar os planos.');
      expect(plans).not.toHaveTextContent(RAW_SERVER_MESSAGE);
      expect(within(banner).getByRole('button', { name: 'Tentar novamente' })).toHaveClass('btn', 'btn--secondary');
      expect(screen.queryByRole('article')).not.toBeInTheDocument();
      expect(within(summary).getByRole('heading', { name: 'Pro' })).toBeInTheDocument();
      expect(await screen.findByRole('region', { name: 'Cobranças' })).toBeInTheDocument();
    });

    it('reads only the catalog again from "Tentar novamente" and then shows the plans', async () => {
      const user = userEvent.setup();
      await renderPage({ catalog: makeApiError({ status: 500, userMessage: 'Não foi possível carregar os planos.' }) });
      const plans = screen.getByRole('region', { name: 'Planos' });
      const banner = await within(plans).findByRole('alert');
      server.catalog = makeCatalog({ founder: true });

      await user.click(within(banner).getByRole('button', { name: 'Tentar novamente' }));

      expect(await screen.findAllByRole('article')).toHaveLength(3);
      expect(within(plans).queryByRole('alert')).not.toBeInTheDocument();
      expect(getCount(CATALOG_URL)).toBe(2);
      expect(getCount(PLAN_URL)).toBe(1);
    });

    it('shows the error again when the retry fails too', async () => {
      const user = userEvent.setup();
      await renderPage({ catalog: makeApiError({ status: 500, userMessage: 'Não foi possível carregar os planos.' }) });
      const plans = screen.getByRole('region', { name: 'Planos' });

      await user.click(within(await within(plans).findByRole('alert')).getByRole('button', { name: 'Tentar novamente' }));

      await waitFor(() => expect(getCount(CATALOG_URL)).toBe(2));
      expect(await within(plans).findByRole('alert')).toHaveTextContent('Não foi possível carregar os planos.');
      expect(screen.queryByRole('article')).not.toBeInTheDocument();
    });
  });

  describe('cancel', () => {
    it.each([
      ['a trial without a payment method', () => makeTrialPlan()],
      ['a BETA trainer without a payment method', () => makeBetaPlan()],
      ['a free trainer', () => makeFreePlan()],
    ])('is not offered to %s', async (_label, buildPlan) => {
      await renderPage({ plan: buildPlan(), payments: [] });
      await findCard('Pro');

      expect(screen.queryByRole('button', { name: 'Cancelar assinatura' })).not.toBeInTheDocument();
    });

    it('is offered to a BETA trainer who already added a payment method as the discard of the pending subscription', async () => {
      await renderPage({ plan: makeBetaPlan({ paymentMethod: { billingType: 'CREDIT_CARD' } }), payments: [] });

      expect(screen.getByRole('button', { name: 'Descartar assinatura pendente' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Cancelar assinatura' })).not.toBeInTheDocument();
    });

    it('asks a trial with an unpaid checkout to discard the pending subscription, without a date or the free plan, then cancels', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { cancelAtPeriodEnd: false } });
      await renderPage({ plan: makeTrialPlan({ paymentMethod: { billingType: 'CREDIT_CARD' } }), payments: [] });

      await user.click(screen.getByRole('button', { name: 'Descartar assinatura pendente' }));

      const dialog = screen.getByRole('alertdialog');
      expect(dialog).toHaveClass(DS.ConfirmDialog);
      expect(dialog).toHaveAccessibleName(/^Descartar a assinatura pendente\?/);
      expect(dialog).not.toHaveTextContent('Grátis');
      expect(dialog).not.toHaveTextContent('Invalid Date');
      expect(dialog).not.toHaveTextContent('Fundador');
      expect(api.post).not.toHaveBeenCalled();

      await user.click(within(dialog).getByRole('button', { name: 'Descartar assinatura pendente' }));

      await waitFor(() => expect(api.post).toHaveBeenCalledWith(CANCEL_URL));
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
    });

    it('asks a paying trainer without a period end without a date, then cancels', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { cancelAtPeriodEnd: true } });
      await renderPage({ plan: makePlan({ tier: 'DIAMOND', currentPeriodEnd: null }) });

      await user.click(screen.getByRole('button', { name: 'Cancelar assinatura' }));

      const dialog = screen.getByRole('alertdialog');
      expect(dialog).toHaveAccessibleName('Cancelar a assinatura do Diamond? A conta vai para o Grátis e nenhum dado é apagado.');
      expect(dialog).not.toHaveTextContent('Invalid Date');
      expect(api.post).not.toHaveBeenCalled();

      await user.click(within(dialog).getByRole('button', { name: 'Cancelar assinatura' }));

      await waitFor(() => expect(api.post).toHaveBeenCalledWith(CANCEL_URL));
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
    });
  });

  describe('choosing who stays active', () => {
    it('shows error.userMessage in an error toast and opens no modal when the roster cannot be read', async () => {
      const user = userEvent.setup();
      await renderPage({
        plan: makeFreePlan(),
        payments: [],
        students: makeApiError({ status: 500, userMessage: 'Não foi possível carregar os alunos.' }),
      });

      await user.click(screen.getByRole('button', { name: 'Escolher alunos ativos' }));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Não foi possível carregar os alunos.', 'error'));
      expect(showToast.mock.calls[0][0]).not.toContain(RAW_SERVER_MESSAGE);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(await screen.findByRole('button', { name: 'Escolher alunos ativos' })).toBeEnabled();
      expect(api.put).not.toHaveBeenCalled();
    });

    it('disables the button and shows "Carregando..." while the roster is being read', async () => {
      const user = userEvent.setup();
      let release;
      const roster = new Promise((resolve) => { release = resolve; });
      const { summary } = await renderPage({ plan: makeFreePlan(), payments: [], students: roster });

      await user.click(screen.getByRole('button', { name: 'Escolher alunos ativos' }));

      expect(await within(summary).findByRole('button', { name: 'Carregando...' })).toBeDisabled();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      release({ data: ROSTER });

      expect(await screen.findByRole('dialog', { name: 'Escolha quem continua ativo' })).toBeInTheDocument();
      expect(within(summary).getByRole('button', { name: 'Escolher alunos ativos' })).toBeEnabled();
    });
  });
});
