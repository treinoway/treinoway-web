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
const CHANGE_URL = '/trainer/platform-plan/change';
const CANCEL_URL = '/trainer/platform-plan/cancel';

const DS = { Modal: 'ds-modal', ConfirmDialog: 'ds-dialog', Banner: 'ds-banner', Badge: 'badge' };
const TIER_NAMES = ['Starter', 'Pro', 'Platinum', 'Diamond'];
const PIX = { billingType: 'PIX' };
const KEEP_TOAST = expect.stringMatching(/^Mudança de plano cancelada\.?$/);
const DISCARD_TOAST = expect.stringMatching(/^Assinatura pendente descartada\.?$/);
const DISCARD_LABEL = 'Descartar assinatura pendente';

const PENDING_CHECKOUTS = [
  ['a DIAMOND trial', () => makeTrialPlan({ paymentMethod: PIX })],
  ['a BETA trainer', () => makeBetaPlan({ paymentMethod: PIX })],
  ['a FREE trainer', () => makeFreePlan({ paymentMethod: PIX })],
];

let server;
let showToast;
let refreshUser;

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
const renderPage = async (state = {}) => {
  Object.assign(server, state);
  const view = renderWithRouter(<Assinatura />, { route: '/assinatura' });
  const summary = await screen.findByRole('region', { name: 'Seu plano' });
  return { ...view, summary };
};

// Plan card of one tier, found by its name (waits for the catalog).
const findCard = (name) => screen.findByRole('article', { name });

// Price element (DS PriceTag, `.price-tag`) of the plan card of one tier.
const priceOf = (name) => screen.getByRole('article', { name }).querySelector('.price-tag');

// Number of GETs made to one URL so far.
const getCount = (url) => api.get.mock.calls.filter(([called]) => called === url).length;

// Renders the page of a trainer with a pending change to PRO and waits for cards and charges.
const renderWithPendingChange = async () => {
  const view = await renderPage({ plan: makePlan({ pendingTier: 'PRO' }) });
  await findCard('Platinum');
  await waitFor(() => expect(getCount(PAYMENTS_URL)).toBe(1));
  return view;
};

// Opens the discard confirmation of an unpaid pending checkout and returns the dialog.
const openDiscard = async (user) => {
  await user.click(screen.getByRole('button', { name: DISCARD_LABEL }));
  return screen.getByRole('alertdialog');
};

describe('Assinatura (review fixes)', () => {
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
    api.post.mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('unpaid checkout: not a subscriber', () => {
    it.each(PENDING_CHECKOUTS)('offers "Assinar" on every plan, and no "Mudar para", to %s with a payment method', async (_label, buildPlan) => {
      await renderPage({ plan: buildPlan(), catalog: makeCatalog(), payments: [] });
      await findCard('Starter');

      TIER_NAMES.forEach((name) => {
        expect(within(screen.getByRole('article', { name })).getByRole('button', { name: `Assinar ${name}` })).toBeEnabled();
      });
      expect(screen.queryByRole('button', { name: /^Mudar para / })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Seu plano' })).not.toBeInTheDocument();
    });

    it('opens the checkout Modal, with no confirm dialog and no change request, when a FREE trainer with an unpaid checkout picks a plan', async () => {
      const user = userEvent.setup();
      await renderPage({ plan: makeFreePlan({ paymentMethod: PIX }), catalog: makeCatalog(), payments: [] });

      await user.click(within(await findCard('Pro')).getByRole('button', { name: 'Assinar Pro' }));

      const dialog = screen.getByRole('dialog', { name: 'Assinar Pro' });
      expect(dialog).toHaveClass(DS.Modal);
      expect(within(dialog).getByLabelText('CPF ou CNPJ')).toBeInTheDocument();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
    });

    it('keeps one primary button, on the recommended plan, for a FREE trainer with an unpaid checkout', async () => {
      const { container } = await renderPage({ plan: makeFreePlan({ paymentMethod: PIX }), catalog: makeCatalog(), payments: [] });

      expect(within(await findCard('Starter')).getByRole('button', { name: 'Assinar Starter' })).toHaveClass('btn', 'btn--primary');
      expect(container.querySelectorAll('.btn--primary')).toHaveLength(1);
    });
  });

  describe('cancelled subscription', () => {
    it('offers no plan change that can be pressed while the subscription ends at the period end', async () => {
      const { container } = await renderPage({ plan: makePlan({ cancelAtPeriodEnd: true }) });
      await findCard('Platinum');

      const changes = screen.queryAllByRole('button', { name: /^Mudar para / });
      expect(changes.filter((button) => !button.disabled)).toHaveLength(0);
      expect(screen.queryByRole('button', { name: /^Assinar / })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Manter / })).not.toBeInTheDocument();
      expect(screen.getByRole('article', { name: 'Platinum' })).toHaveClass('plan-card--current');
      expect(container.querySelectorAll('.btn--primary').length).toBeLessThanOrEqual(1);
    });
  });

  describe('pending change', () => {
    it('disables the other change buttons and offers a secondary "Manter Platinum" on the current plan', async () => {
      const { container } = await renderWithPendingChange();

      ['Starter', 'Pro', 'Diamond'].forEach((name) => {
        expect(within(screen.getByRole('article', { name })).getByRole('button', { name: `Mudar para ${name}` })).toBeDisabled();
      });
      const keep = within(screen.getByRole('article', { name: 'Platinum' })).getByRole('button', { name: 'Manter Platinum' });
      expect(keep).toBeEnabled();
      expect(keep).toHaveClass('btn', 'btn--secondary');
      expect(within(screen.getByRole('article', { name: 'Pro' })).getByText('Mudança pendente')).toHaveClass(DS.Badge, 'badge--warning');
      expect(container.querySelectorAll('.btn--primary').length).toBeLessThanOrEqual(1);
    });

    it('changes to the current tier at once from "Manter Platinum", with no confirm dialog', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { tier: 'PLATINUM', pendingTier: null } });
      await renderWithPendingChange();

      await user.click(screen.getByRole('button', { name: 'Manter Platinum' }));

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
      expect(api.post).toHaveBeenCalledWith(CHANGE_URL, { tier: 'PLATINUM' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('confirms with the toast "Mudança de plano cancelada", then reads plan and charges again and refreshes the signed-in user', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { tier: 'PLATINUM', pendingTier: null } });
      const { summary } = await renderWithPendingChange();
      server.plan = makePlan();

      await user.click(screen.getByRole('button', { name: 'Manter Platinum' }));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(KEEP_TOAST, 'success'));
      expect(showToast).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      await waitFor(() => expect(getCount(PAYMENTS_URL)).toBe(2));
      await waitFor(() => expect(refreshUser).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(screen.queryByText('Mudança pendente')).not.toBeInTheDocument());
      expect(screen.queryByRole('button', { name: 'Manter Platinum' })).not.toBeInTheDocument();
      expect(within(screen.getByRole('article', { name: 'Platinum' })).getByRole('button', { name: 'Seu plano' })).toBeDisabled();
      expect(summary).not.toHaveTextContent('pendente');
    });

    it('shows error.userMessage in an error toast, never the raw server message or the success toast, when keeping is refused', async () => {
      const user = userEvent.setup();
      api.post.mockRejectedValue(makeApiError({
        status: 409,
        error: 'PLATFORM_PLAN_CHANGE_NOT_ALLOWED',
        messageCode: 'resource.conflict',
        userMessage: 'Não é possível mudar de plano agora. Há uma mudança pendente ou a assinatura foi cancelada.',
      }));
      await renderWithPendingChange();

      await user.click(screen.getByRole('button', { name: 'Manter Platinum' }));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(
        'Não é possível mudar de plano agora. Há uma mudança pendente ou a assinatura foi cancelada.',
        'error',
      ));
      expect(showToast).not.toHaveBeenCalledWith(expect.anything(), 'success');
      expect(showToast).not.toHaveBeenCalledWith(RAW_SERVER_MESSAGE, 'error');
      expect(screen.getByRole('button', { name: 'Manter Platinum' })).toBeInTheDocument();
    });
  });

  describe('billing cycle of a subscriber', () => {
    it('shows every card at the yearly price to a yearly subscriber when the page opens', async () => {
      await renderPage({ plan: makePlan({ billingCycle: 'YEARLY', priceAmount: 599 }) });
      await findCard('Starter');

      expect(priceOf('Starter')).toHaveTextContent(/R\$ 199,00\s*por ano/);
      expect(priceOf('Pro')).toHaveTextContent(/R\$ 299,00\s*por ano/);
      expect(priceOf('Platinum')).toHaveTextContent(/R\$ 599,00\s*por ano/);
      expect(priceOf('Diamond')).toHaveTextContent(/R\$ 899,00\s*por ano/);
      TIER_NAMES.forEach((name) => {
        expect(priceOf(name)).not.toHaveTextContent('por mês');
      });
    });

    it('shows every card at the monthly price to a monthly subscriber', async () => {
      await renderPage();
      await findCard('Starter');

      expect(priceOf('Diamond')).toHaveTextContent(/R\$ 89,90\s*por mês/);
      TIER_NAMES.forEach((name) => {
        expect(priceOf(name)).not.toHaveTextContent('por ano');
      });
    });
  });

  describe('catalog answer without plans', () => {
    it('shows an error Banner with a secondary retry instead of loading forever', async () => {
      await renderPage({ catalog: { trialDays: 14 } });

      const plans = screen.getByRole('region', { name: 'Planos' });
      const banner = await within(plans).findByRole('alert');
      expect(banner).toHaveClass(DS.Banner, 'ds-banner--error');
      expect(within(banner).getByRole('button', { name: 'Tentar novamente' })).toHaveClass('btn', 'btn--secondary');
      expect(within(plans).queryByRole('status')).not.toBeInTheDocument();
      expect(plans).not.toHaveTextContent('Carregando...');
      expect(screen.queryByRole('article')).not.toBeInTheDocument();
    });

    it('reads the catalog again from "Tentar novamente" and then shows the plans', async () => {
      const user = userEvent.setup();
      await renderPage({ catalog: { trialDays: 14 } });
      const plans = screen.getByRole('region', { name: 'Planos' });
      const banner = await within(plans).findByRole('alert');
      server.catalog = makeCatalog({ founder: true });

      await user.click(within(banner).getByRole('button', { name: 'Tentar novamente' }));

      expect(await screen.findAllByRole('article')).toHaveLength(4);
      expect(within(plans).queryByRole('alert')).not.toBeInTheDocument();
      expect(getCount(CATALOG_URL)).toBe(2);
      expect(getCount(PLAN_URL)).toBe(1);
    });
  });

  describe('discarding an unpaid pending checkout', () => {
    it.each(PENDING_CHECKOUTS)('offers "Descartar assinatura pendente", not "Cancelar assinatura", to %s with a payment method', async (_label, buildPlan) => {
      const { summary } = await renderPage({ plan: buildPlan(), catalog: makeCatalog(), payments: [] });

      const discard = within(summary).getByRole('button', { name: DISCARD_LABEL });
      expect(discard).toHaveClass('btn');
      expect(discard).not.toHaveClass('btn--primary');
      expect(screen.queryByRole('button', { name: 'Cancelar assinatura' })).not.toBeInTheDocument();
    });

    it.each(PENDING_CHECKOUTS)('asks "Descartar a assinatura pendente?" without mentioning the free plan (%s)', async (_label, buildPlan) => {
      const user = userEvent.setup();
      await renderPage({ plan: buildPlan(), catalog: makeCatalog(), payments: [] });

      const dialog = await openDiscard(user);

      expect(dialog).toHaveClass(DS.ConfirmDialog);
      expect(dialog).toHaveAccessibleName(/^Descartar a assinatura pendente\?/);
      expect(dialog).not.toHaveTextContent('Grátis');
      expect(dialog).not.toHaveTextContent('Cancelar assinatura');
      expect(dialog).not.toHaveTextContent('Invalid Date');
      const buttons = within(dialog).getAllByRole('button');
      expect(buttons).toHaveLength(2);
      expect(within(dialog).getByRole('button', { name: DISCARD_LABEL })).toHaveClass('btn', 'btn--danger');
      expect(dialog.querySelector('.btn--primary')).not.toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
    });

    it('discards through the cancel endpoint on confirm, then says "Assinatura pendente descartada" and reloads the plan', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { cancelAtPeriodEnd: false } });
      await renderPage({ plan: makeTrialPlan({ paymentMethod: PIX }), catalog: makeCatalog(), payments: [] });
      const dialog = await openDiscard(user);
      server.plan = makeTrialPlan();

      await user.click(within(dialog).getByRole('button', { name: DISCARD_LABEL }));

      await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
      expect(api.post.mock.calls[0][0]).toBe(CANCEL_URL);
      await waitFor(() => expect(showToast).toHaveBeenCalledWith(DISCARD_TOAST, 'success'));
      expect(showToast).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      await waitFor(() => expect(refreshUser).toHaveBeenCalled());
      await waitFor(() => expect(screen.queryByRole('button', { name: DISCARD_LABEL })).not.toBeInTheDocument());
    });

    it('keeps the pending checkout from the other button of the dialog, without a request', async () => {
      const user = userEvent.setup();
      await renderPage({ plan: makeTrialPlan({ paymentMethod: PIX }), catalog: makeCatalog(), payments: [] });
      const dialog = await openDiscard(user);
      const back = within(dialog).getAllByRole('button').find((button) => button.textContent !== DISCARD_LABEL);

      expect(back).toHaveClass('btn', 'btn--secondary');
      await user.click(back);

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
      expect(showToast).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: DISCARD_LABEL })).toBeInTheDocument();
    });

    it('shows error.userMessage in an error toast when the discard is refused', async () => {
      const user = userEvent.setup();
      api.post.mockRejectedValue(makeApiError({
        status: 409,
        error: 'PLATFORM_PLAN_CHECKOUT_CONFLICT',
        messageCode: 'resource.conflict',
        userMessage: 'Já existe uma assinatura em andamento. Aguarde um instante e tente de novo.',
      }));
      await renderPage({ plan: makeTrialPlan({ paymentMethod: PIX }), catalog: makeCatalog(), payments: [] });
      const dialog = await openDiscard(user);

      await user.click(within(dialog).getByRole('button', { name: DISCARD_LABEL }));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(
        'Já existe uma assinatura em andamento. Aguarde um instante e tente de novo.',
        'error',
      ));
      expect(showToast).not.toHaveBeenCalledWith(expect.anything(), 'success');
      expect(showToast).not.toHaveBeenCalledWith(RAW_SERVER_MESSAGE, 'error');
    });

    it('keeps the cancel copy of a paid subscriber: "Cancelar assinatura", the end date and the free plan', async () => {
      const user = userEvent.setup();
      await renderPage();

      await user.click(screen.getByRole('button', { name: 'Cancelar assinatura' }));

      const dialog = screen.getByRole('alertdialog');
      expect(dialog).toHaveAccessibleName(
        'Cancelar assinatura? Você continua no Platinum até 04/01/2027. Depois disso a conta vai para o Grátis e nenhum dado é apagado.',
      );
      expect(within(dialog).getByRole('button', { name: 'Cancelar assinatura' })).toHaveClass('btn--danger');
      expect(screen.queryByRole('button', { name: DISCARD_LABEL })).not.toBeInTheDocument();
    });

    it('offers neither button in the Teufit Coach build', async () => {
      vi.mocked(isNative).mockReturnValue(true);
      await renderPage({ plan: makeTrialPlan({ paymentMethod: PIX }), payments: [] });

      expect(screen.queryByRole('button', { name: DISCARD_LABEL })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Cancelar assinatura' })).not.toBeInTheDocument();
    });
  });
});
