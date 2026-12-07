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
const VALID_CPF_TYPED = '529.982.247-25';
const PIX_CODE = '00020126580014br.gov.bcb.pix0136teufit-exemplo';
const CARD_PAGE = 'https://asaas.example/i/upgrade-1';
const NO_LINKS = { checkoutUrl: null, qrCode: null, pixCopyPaste: null };

const ROSTER = [
  { id: 's1', firstName: 'Ana', lastName: 'Lima', email: 'ana@exemplo.com', blockers: [] },
  { id: 's2', firstName: 'João', lastName: 'Alves', email: 'joao@exemplo.com', blockers: ['blocked_on_plan'] },
];

let server;
let showToast;
let refreshUser;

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

// Presses "Mudar para <plan>" and confirms the dialog.
const changeTo = async (user, name) => {
  await user.click(within(await findCard(name)).getByRole('button', { name: `Mudar para ${name}` }));
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Mudar de plano' }));
};

// Opens the checkout of a plan, fills the tax id and continues.
const checkoutOf = async (user, name) => {
  await user.click(within(await findCard(name)).getByRole('button', { name: `Assinar ${name}` }));
  const dialog = screen.getByRole('dialog', { name: `Assinar ${name}` });
  await user.type(within(dialog).getByLabelText('CPF ou CNPJ'), VALID_CPF_TYPED);
  await user.click(within(dialog).getByRole('button', { name: 'Continuar' }));
};

describe('Assinatura extras', () => {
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
      students: ROSTER,
    };
    routeApi();
    api.post.mockResolvedValue({ data: {} });
    api.put.mockResolvedValue({ data: { active: 1, blocked: 1, cap: 3 } });
  });

  afterEach(() => {
    vi.useRealTimers();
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

    it('posts the tier and opens the payment Modal with the Pix code of the prorated charge', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { tier: 'PLATINUM', pendingTier: 'DIAMOND', ...NO_LINKS, pixCopyPaste: PIX_CODE, amount: 12.34 } });
      await renderPage();

      await changeTo(user, 'Diamond');

      const modal = await screen.findByRole('dialog', { name: 'Pague com Pix' });
      expect(modal).toHaveClass(DS.Modal);
      expect(api.post).toHaveBeenCalledTimes(1);
      expect(api.post).toHaveBeenCalledWith(CHANGE_URL, { tier: 'DIAMOND' });
      expect(within(modal).getByRole('textbox', { name: 'Pix copia e cola' })).toHaveValue(PIX_CODE);
      expect(modal).toHaveTextContent(/Valor: R\$\s12,34/);
      expect(within(modal).queryByRole('link', { name: 'Abrir página de pagamento' })).not.toBeInTheDocument();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(showToast).not.toHaveBeenCalled();
    });

    it('opens the payment Modal with the link to the hosted page for a card charge', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { tier: 'PLATINUM', pendingTier: 'DIAMOND', ...NO_LINKS, checkoutUrl: CARD_PAGE, amount: 12.34 } });
      await renderPage();

      await changeTo(user, 'Diamond');

      const modal = await screen.findByRole('dialog', { name: 'Pague com cartão' });
      const link = within(modal).getByRole('link', { name: 'Abrir página de pagamento' });
      expect(link).toHaveAttribute('href', CARD_PAGE);
      expect(link).toHaveAttribute('target', '_blank');
      expect(within(modal).queryByRole('textbox')).not.toBeInTheDocument();
    });

    it('closes the payment Modal from its secondary "Já paguei" button', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { tier: 'PLATINUM', pendingTier: 'DIAMOND', ...NO_LINKS, pixCopyPaste: PIX_CODE, amount: 12.34 } });
      await renderPage();
      await changeTo(user, 'Diamond');
      const modal = await screen.findByRole('dialog', { name: 'Pague com Pix' });

      const done = within(modal).getByRole('button', { name: 'Já paguei' });
      expect(done).toHaveClass('btn', 'btn--secondary');
      await user.click(done);

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(api.post).toHaveBeenCalledTimes(1);
    });

    it('closes the payment Modal from the "Fechar" icon button too', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { tier: 'PLATINUM', pendingTier: 'DIAMOND', ...NO_LINKS, pixCopyPaste: PIX_CODE, amount: 12.34 } });
      await renderPage();
      await changeTo(user, 'Diamond');
      const modal = await screen.findByRole('dialog', { name: 'Pague com Pix' });

      await user.click(within(modal).getByRole('button', { name: 'Fechar' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('reads plan and charges again and refreshes the signed-in user after an upgrade with a charge', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { tier: 'PLATINUM', pendingTier: 'DIAMOND', ...NO_LINKS, pixCopyPaste: PIX_CODE, amount: 12.34 } });
      await renderPage();
      await findCard('Diamond');
      await waitFor(() => expect(getCount(PAYMENTS_URL)).toBe(1));
      server.plan = makePlan({ pendingTier: 'DIAMOND' });

      await changeTo(user, 'Diamond');

      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      await waitFor(() => expect(getCount(PAYMENTS_URL)).toBe(2));
      expect(getCount(CATALOG_URL)).toBe(1);
      expect(refreshUser).toHaveBeenCalledTimes(1);
      expect(await within(await findCard('Diamond')).findByText('Mudança pendente')).toBeInTheDocument();
    });

    it('confirms a scheduled downgrade with the date in a success toast, with no payment Modal, and refreshes', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { tier: 'PLATINUM', pendingTier: 'PRO', effectiveAt: '2027-01-04T15:00:00.000Z' } });
      const { summary } = await renderPage();
      await findCard('Pro');
      server.plan = makePlan({ pendingTier: 'PRO' });

      await changeTo(user, 'Pro');

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Seu plano muda para Pro em 04/01/2027.', 'success'));
      expect(api.post).toHaveBeenCalledWith(CHANGE_URL, { tier: 'PRO' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      await waitFor(() => expect(getCount(PAYMENTS_URL)).toBe(2));
      expect(refreshUser).toHaveBeenCalledTimes(1);
      expect(await within(summary).findByText('Mudança para o Pro pendente.')).toBeInTheDocument();
    });

    it('says "na próxima renovação" when the downgrade has no date', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { tier: 'PLATINUM', pendingTier: 'STARTER', effectiveAt: null } });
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
      expect(screen.getByRole('article', { name: 'Platinum' })).toHaveClass('plan-card--current');
    });
  });

  describe('pending tier', () => {
    it('tags the card of the pending plan and says it in the summary', async () => {
      const { summary } = await renderPage({ plan: makePlan({ pendingTier: 'PRO' }) });

      const badge = within(await findCard('Pro')).getByText('Mudança pendente');
      expect(badge).toHaveClass(DS.Badge, 'badge--warning');
      expect(screen.getAllByText('Mudança pendente')).toHaveLength(1);
      expect(within(summary).getByText('Mudança para o Pro pendente.')).toBeInTheDocument();
    });

    it('shows neither without a pending change', async () => {
      const { summary } = await renderPage();
      await findCard('Pro');

      expect(screen.queryByText('Mudança pendente')).not.toBeInTheDocument();
      expect(summary).not.toHaveTextContent('pendente');
    });
  });

  describe('checkout', () => {
    it('says "Assinatura registrada", with a "Fechar" button and no "Já paguei", when the charge is not created yet', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({
        data: { subscriptionId: 'sub-1', ...NO_LINKS, amount: 59.9, dueDate: '2027-03-30', firstChargeDate: '2027-03-30', billingCycle: 'MONTHLY' },
      });
      await renderPage({ plan: makeBetaPlan(), payments: [] });

      await checkoutOf(user, 'Platinum');

      const modal = await screen.findByRole('dialog', { name: 'Assinatura registrada' });
      expect(modal).toHaveClass(DS.Modal);
      expect(modal).toHaveTextContent('A cobrança ainda não foi gerada. Ela aparece nesta página quando estiver disponível.');
      expect(modal).toHaveTextContent('Primeira cobrança em 30/03/2027');
      expect(within(modal).queryByRole('textbox')).not.toBeInTheDocument();
      expect(within(modal).queryByRole('link')).not.toBeInTheDocument();
      const footerButtons = within(modal).getAllByRole('button').filter((button) => button.textContent.trim() !== '');
      expect(footerButtons).toHaveLength(1);
      expect(footerButtons[0]).toHaveTextContent(/^Fechar$/);
      expect(footerButtons[0]).toHaveClass('btn', 'btn--secondary');
      expect(within(modal).queryByRole('button', { name: 'Já paguei' })).not.toBeInTheDocument();
    });

    it('reads plan and charges again and refreshes the signed-in user when the checkout closes after a charge was created', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({
        data: { subscriptionId: 'sub-1', ...NO_LINKS, pixCopyPaste: PIX_CODE, amount: 59.9, dueDate: '2026-12-04', firstChargeDate: '2026-12-04', billingCycle: 'MONTHLY' },
      });
      await renderPage({ plan: makeBetaPlan(), payments: [] });
      await checkoutOf(user, 'Platinum');
      const modal = await screen.findByRole('dialog', { name: 'Pague com Pix' });
      expect(api.post).toHaveBeenCalledWith(CHECKOUT_URL, expect.objectContaining({ tier: 'PLATINUM' }));
      expect(getCount(PLAN_URL)).toBe(1);
      server.plan = makeBetaPlan({ paymentMethod: { billingType: 'PIX' } });

      await user.click(within(modal).getByRole('button', { name: 'Já paguei' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      await waitFor(() => expect(getCount(PAYMENTS_URL)).toBe(2));
      expect(refreshUser).toHaveBeenCalledTimes(1);
      expect(await screen.findByText('Pix')).toBeInTheDocument();
    });

    it('refreshes too when the checkout with a charge is closed from the "Fechar" icon button', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({
        data: { subscriptionId: 'sub-1', ...NO_LINKS, pixCopyPaste: PIX_CODE, amount: 59.9, dueDate: '2026-12-04', firstChargeDate: '2026-12-04', billingCycle: 'MONTHLY' },
      });
      await renderPage({ plan: makeBetaPlan(), payments: [] });
      await checkoutOf(user, 'Platinum');
      const modal = await screen.findByRole('dialog', { name: 'Pague com Pix' });

      await user.click(within(modal).getByRole('button', { name: 'Fechar' }));

      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      expect(refreshUser).toHaveBeenCalledTimes(1);
    });

    it('does not read the plan again when the checkout is dismissed before any charge', async () => {
      const user = userEvent.setup();
      await renderPage({ plan: makeBetaPlan(), payments: [] });

      await user.click(within(await findCard('Platinum')).getByRole('button', { name: 'Assinar Platinum' }));
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Agora não' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(getCount(PLAN_URL)).toBe(1);
      expect(refreshUser).not.toHaveBeenCalled();
    });

    it('does not read the plan again when the checkout is closed after a refused request', async () => {
      const user = userEvent.setup();
      api.post.mockRejectedValue(makeApiError({ status: 400, messageCode: 'platformPlan.invalidTaxId', userMessage: 'CPF ou CNPJ inválido.' }));
      await renderPage({ plan: makeBetaPlan(), payments: [] });
      await checkoutOf(user, 'Platinum');
      const dialog = screen.getByRole('dialog', { name: 'Assinar Platinum' });
      await within(dialog).findByText('CPF ou CNPJ inválido.');

      await user.click(within(dialog).getByRole('button', { name: 'Agora não' }));

      expect(getCount(PLAN_URL)).toBe(1);
      expect(refreshUser).not.toHaveBeenCalled();
    });
  });

  describe('billing off', () => {
    it('shows only the plan summary and the usage, and reads neither the catalog nor the charges', async () => {
      const { summary, container } = await renderPage({ plan: makeBetaPlan({ billingEnabled: false, betaEndsAt: null }) });

      expect(within(summary).getByRole('heading', { name: 'Beta' })).toBeInTheDocument();
      expect(summary).toHaveTextContent('Alunos ativos');
      expect(summary).toHaveTextContent('Ações do iArnold neste mês');
      expect(screen.queryByRole('region', { name: 'Planos' })).not.toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Cobranças' })).not.toBeInTheDocument();
      expect(screen.queryByRole('article')).not.toBeInTheDocument();
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^(Assinar|Mudar para) / })).not.toBeInTheDocument();
      expect(container.querySelectorAll('.btn--primary')).toHaveLength(0);
      expect(getCount(PLAN_URL)).toBe(1);
      expect(getCount(CATALOG_URL)).toBe(0);
      expect(getCount(PAYMENTS_URL)).toBe(0);
    });

    it('treats a plan that does not say whether billing is on as off', async () => {
      const { billingEnabled: _omitted, ...legacyPlan } = makeBetaPlan({ betaEndsAt: null });
      await renderPage({ plan: legacyPlan });

      expect(screen.queryByRole('region', { name: 'Planos' })).not.toBeInTheDocument();
      expect(getCount(CATALOG_URL)).toBe(0);
      expect(getCount(PAYMENTS_URL)).toBe(0);
    });
  });

  describe('catalog', () => {
    it('shows "Carregando..." in the plans section while the catalog is being read, with the summary already on screen', async () => {
      const { summary } = await renderPage({ catalog: new Promise(() => {}) });

      const plans = screen.getByRole('region', { name: 'Planos' });
      expect(within(plans).getByRole('status')).toHaveTextContent('Carregando...');
      expect(screen.queryByRole('article')).not.toBeInTheDocument();
      expect(within(summary).getByRole('heading', { name: 'Platinum' })).toBeInTheDocument();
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
      expect(within(summary).getByRole('heading', { name: 'Platinum' })).toBeInTheDocument();
      expect(await screen.findByRole('region', { name: 'Cobranças' })).toBeInTheDocument();
    });

    it('reads only the catalog again from "Tentar novamente" and then shows the plans', async () => {
      const user = userEvent.setup();
      await renderPage({ catalog: makeApiError({ status: 500, userMessage: 'Não foi possível carregar os planos.' }) });
      const plans = screen.getByRole('region', { name: 'Planos' });
      const banner = await within(plans).findByRole('alert');
      server.catalog = makeCatalog({ founder: true });

      await user.click(within(banner).getByRole('button', { name: 'Tentar novamente' }));

      expect(await screen.findAllByRole('article')).toHaveLength(4);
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
      await renderPage({ plan: makeBetaPlan({ paymentMethod: { billingType: 'PIX' } }), payments: [] });

      expect(screen.getByRole('button', { name: 'Descartar assinatura pendente' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Cancelar assinatura' })).not.toBeInTheDocument();
    });

    it('asks a trial with an unpaid checkout to discard the pending subscription, without a date or the free plan, then cancels', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { cancelAtPeriodEnd: false } });
      await renderPage({ plan: makeTrialPlan({ paymentMethod: { billingType: 'PIX' } }), payments: [] });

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
