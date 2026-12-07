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

const DS = { PriceTag: 'price-tag', ConfirmDialog: 'ds-dialog', Modal: 'ds-modal' };
const TIER_NAMES = ['Starter', 'Pro', 'Platinum', 'Diamond'];
const OTHER_TIER_NAMES = ['Starter', 'Pro', 'Diamond'];
const PIX = { billingType: 'PIX' };
const LOCKED_TO_MONTHLY = 'A mudança de plano mantém o seu ciclo atual (mensal).';
const LOCKED_TO_YEARLY = 'A mudança de plano mantém o seu ciclo atual (anual).';
const ANY_LOCK_CAPTION = /A mudança de plano mantém o seu ciclo atual/;
const FOUNDER_MONTHLY = { Starter: '19,90', Pro: '29,90', Platinum: '59,90', Diamond: '89,90' };
const FOUNDER_YEARLY = { Starter: '199,00', Pro: '299,00', Platinum: '599,00', Diamond: '899,00' };
const LIST_MONTHLY = { Starter: '19,90', Pro: '49,90', Platinum: '99,90', Diamond: '149,90' };
const LIST_YEARLY = { Starter: '199,00', Pro: '499,00', Platinum: '999,00', Diamond: '1.499,00' };
const KEEP_TOAST = expect.stringMatching(/^Mudança de plano cancelada\.?$/);

const NON_SUBSCRIBERS = [
  ['a trial', () => makeTrialPlan()],
  ['a BETA trainer', () => makeBetaPlan({ founder: { eligible: false, active: false, discountPercent: 40, expiresAt: null } })],
  ['a FREE trainer', () => makeFreePlan()],
  ['a trial with an unpaid yearly checkout', () => makeTrialPlan({ billingCycle: 'YEARLY', paymentMethod: PIX })],
  ['a FREE trainer with an unpaid yearly checkout', () => makeFreePlan({ billingCycle: 'YEARLY', paymentMethod: PIX })],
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

// Sets what the API returns, renders the page and waits for the plan summary and the plan cards.
const renderPage = async (state = {}) => {
  Object.assign(server, state);
  const view = renderWithRouter(<Assinatura />, { route: '/assinatura' });
  const summary = await screen.findByRole('region', { name: 'Seu plano' });
  await screen.findByRole('article', { name: 'Starter' });
  return { ...view, summary };
};

// Plan card of one tier, found by its name.
const cardOf = (name) => screen.getByRole('article', { name });

// PriceTag of the card of one tier.
const priceTagOf = (name) => cardOf(name).querySelector(`.${DS.PriceTag}`);

// Tab of the monthly / yearly switch.
const cycleTab = (name) => within(screen.getByRole('tablist', { name: 'Ciclo de cobrança' })).getByRole('tab', { name });

// Change buttons ("Mudar para X") on screen.
const changeButtons = () => screen.queryAllByRole('button', { name: /^Mudar para / });

// Number of GETs made to one URL so far.
const getCount = (url) => api.get.mock.calls.filter(([called]) => called === url).length;

// Checks that the PriceTag of every card shows the given amounts with one period and never the other.
const expectPrices = (amounts, period, otherPeriod) => {
  TIER_NAMES.forEach((name) => {
    expect(priceTagOf(name)).toHaveTextContent(new RegExp(`R\\$ ${amounts[name].replace('.', '\\.')}\\s*${period}`));
    expect(priceTagOf(name)).not.toHaveTextContent(otherPeriod);
  });
};

// A promise that the test settles by hand, to hold a request in flight.
const defer = () => {
  let resolve;
  let reject;
  const promise = new Promise((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
};

// Renders the page of a trainer with a pending change to PRO and waits for the charges.
const renderWithPendingChange = async () => {
  const view = await renderPage({ plan: makePlan({ pendingTier: 'PRO' }) });
  await waitFor(() => expect(getCount(PAYMENTS_URL)).toBe(1));
  return view;
};

describe('Assinatura (review round 2)', () => {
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

  describe('billing cycle of a yearly subscriber', () => {
    beforeEach(() => {
      server.plan = makePlan({ billingCycle: 'YEARLY', priceAmount: 599 });
    });

    it('opens the switch on "Anual", with the yearly price inside every PriceTag', async () => {
      await renderPage();

      expect(cycleTab('Anual')).toHaveAttribute('aria-selected', 'true');
      expect(cycleTab('Mensal')).toHaveAttribute('aria-selected', 'false');
      expectPrices(FOUNDER_YEARLY, 'por ano', 'por mês');
    });

    it('opens with the changes enabled and no caption', async () => {
      await renderPage();

      expect(screen.queryByText(ANY_LOCK_CAPTION)).not.toBeInTheDocument();
      OTHER_TIER_NAMES.forEach((name) => {
        expect(within(cardOf(name)).getByRole('button', { name: `Mudar para ${name}` })).toBeEnabled();
      });
      expect(within(cardOf('Platinum')).getByRole('button', { name: 'Seu plano' })).toBeDisabled();
    });

    it('disables every "Mudar para" and shows the "(anual)" caption after selecting "Mensal"', async () => {
      const user = userEvent.setup();
      await renderPage();

      await user.click(cycleTab('Mensal'));

      expect(cycleTab('Mensal')).toHaveAttribute('aria-selected', 'true');
      expectPrices(FOUNDER_MONTHLY, 'por mês', 'por ano');
      expect(within(screen.getByRole('region', { name: 'Planos' })).getByText(LOCKED_TO_YEARLY)).toBeInTheDocument();
      expect(screen.queryByText(LOCKED_TO_MONTHLY)).not.toBeInTheDocument();
      expect(changeButtons()).toHaveLength(3);
      changeButtons().forEach((button) => expect(button).toBeDisabled());
      expect(screen.queryByRole('button', { name: /^Assinar / })).not.toBeInTheDocument();
    });

    it('opens no dialog and sends nothing from a locked "Mudar para"', async () => {
      const user = userEvent.setup();
      await renderPage();
      await user.click(cycleTab('Mensal'));

      for (const button of changeButtons()) {
        await user.click(button);
      }

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
    });

    it('enables the changes again, without the caption, back on "Anual"', async () => {
      const user = userEvent.setup();
      await renderPage();
      await user.click(cycleTab('Mensal'));

      await user.click(cycleTab('Anual'));

      expect(screen.queryByText(ANY_LOCK_CAPTION)).not.toBeInTheDocument();
      expectPrices(FOUNDER_YEARLY, 'por ano', 'por mês');
      expect(changeButtons()).toHaveLength(3);
      changeButtons().forEach((button) => expect(button).toBeEnabled());

      await user.click(screen.getByRole('button', { name: 'Mudar para Diamond' }));

      expect(screen.getByRole('alertdialog')).toHaveClass(DS.ConfirmDialog);
      expect(screen.getByRole('alertdialog')).toHaveAccessibleName(/^Mudar para o Diamond\?/);
    });
  });

  describe('billing cycle of a monthly subscriber', () => {
    it('opens the switch on "Mensal", with the monthly price inside every PriceTag, enabled changes and no caption', async () => {
      await renderPage();

      expect(cycleTab('Mensal')).toHaveAttribute('aria-selected', 'true');
      expectPrices(FOUNDER_MONTHLY, 'por mês', 'por ano');
      expect(screen.queryByText(ANY_LOCK_CAPTION)).not.toBeInTheDocument();
      expect(changeButtons()).toHaveLength(3);
      changeButtons().forEach((button) => expect(button).toBeEnabled());
    });

    it('disables every "Mudar para" and shows the "(mensal)" caption after selecting "Anual"', async () => {
      const user = userEvent.setup();
      await renderPage();

      await user.click(cycleTab('Anual'));

      expectPrices(FOUNDER_YEARLY, 'por ano', 'por mês');
      expect(within(screen.getByRole('region', { name: 'Planos' })).getByText(LOCKED_TO_MONTHLY)).toBeInTheDocument();
      expect(screen.queryByText(LOCKED_TO_YEARLY)).not.toBeInTheDocument();
      expect(changeButtons()).toHaveLength(3);
      changeButtons().forEach((button) => expect(button).toBeDisabled());
      expect(within(cardOf('Platinum')).getByRole('button', { name: 'Seu plano' })).toBeDisabled();
    });

    it('enables the changes again, without the caption, back on "Mensal"', async () => {
      const user = userEvent.setup();
      await renderPage();
      await user.click(cycleTab('Anual'));

      await user.click(cycleTab('Mensal'));

      expect(screen.queryByText(ANY_LOCK_CAPTION)).not.toBeInTheDocument();
      expectPrices(FOUNDER_MONTHLY, 'por mês', 'por ano');
      changeButtons().forEach((button) => expect(button).toBeEnabled());
    });

    it('keeps the summary and the cancel button out of the lock', async () => {
      const user = userEvent.setup();
      const { summary } = await renderPage();

      await user.click(cycleTab('Anual'));

      expect(within(summary).getByRole('button', { name: 'Cancelar assinatura' })).toBeEnabled();
      expect(summary).toHaveTextContent(/R\$ 59,90\s*por mês/);
      expect(summary).not.toHaveTextContent(ANY_LOCK_CAPTION);
    });
  });

  describe('billing cycle of a non-subscriber', () => {
    it.each(NON_SUBSCRIBERS)('opens on "Mensal" with enabled "Assinar" and no caption for %s', async (_label, buildPlan) => {
      await renderPage({ plan: buildPlan(), catalog: makeCatalog(), payments: [] });

      expect(cycleTab('Mensal')).toHaveAttribute('aria-selected', 'true');
      expectPrices(LIST_MONTHLY, 'por mês', 'por ano');
      expect(screen.queryByText(ANY_LOCK_CAPTION)).not.toBeInTheDocument();
      TIER_NAMES.forEach((name) => {
        expect(within(cardOf(name)).getByRole('button', { name: `Assinar ${name}` })).toBeEnabled();
      });
    });

    it.each(NON_SUBSCRIBERS)('keeps enabled "Assinar" and no caption on "Anual" for %s', async (_label, buildPlan) => {
      const user = userEvent.setup();
      await renderPage({ plan: buildPlan(), catalog: makeCatalog(), payments: [] });

      await user.click(cycleTab('Anual'));

      expect(cycleTab('Anual')).toHaveAttribute('aria-selected', 'true');
      expectPrices(LIST_YEARLY, 'por ano', 'por mês');
      expect(screen.queryByText(ANY_LOCK_CAPTION)).not.toBeInTheDocument();
      TIER_NAMES.forEach((name) => {
        expect(within(cardOf(name)).getByRole('button', { name: `Assinar ${name}` })).toBeEnabled();
      });
      expect(changeButtons()).toHaveLength(0);
    });

    it('opens the checkout Modal from "Assinar Pro" on the yearly cycle', async () => {
      const user = userEvent.setup();
      await renderPage({ plan: makeTrialPlan(), catalog: makeCatalog(), payments: [] });
      await user.click(cycleTab('Anual'));

      await user.click(screen.getByRole('button', { name: 'Assinar Pro' }));

      expect(screen.getByRole('dialog', { name: 'Assinar Pro' })).toHaveClass(DS.Modal);
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
    });
  });

  describe('"Manter Platinum" while the request is in flight', () => {
    it('is disabled and reads "Carregando..." until the service answers', async () => {
      const user = userEvent.setup();
      const request = defer();
      api.post.mockReturnValue(request.promise);
      await renderWithPendingChange();

      await user.click(screen.getByRole('button', { name: 'Manter Platinum' }));

      const busy = within(cardOf('Platinum')).getByRole('button', { name: 'Carregando...' });
      expect(busy).toBeDisabled();
      expect(busy).toHaveClass('btn', 'btn--secondary');
      expect(screen.queryByRole('button', { name: 'Manter Platinum' })).not.toBeInTheDocument();
      expect(showToast).not.toHaveBeenCalled();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

      server.plan = makePlan();
      request.resolve({ data: { tier: 'PLATINUM', pendingTier: null } });

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(KEEP_TOAST, 'success'));
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Carregando...' })).not.toBeInTheDocument());
      expect(within(cardOf('Platinum')).getByRole('button', { name: 'Seu plano' })).toBeDisabled();
    });

    it('sends one request on a double click', async () => {
      const user = userEvent.setup();
      const request = defer();
      api.post.mockReturnValue(request.promise);
      await renderWithPendingChange();

      await user.dblClick(screen.getByRole('button', { name: 'Manter Platinum' }));

      expect(api.post).toHaveBeenCalledTimes(1);
      expect(api.post).toHaveBeenCalledWith(CHANGE_URL, { tier: 'PLATINUM' });

      request.resolve({ data: { tier: 'PLATINUM', pendingTier: null } });

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(KEEP_TOAST, 'success'));
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(api.post).toHaveBeenCalledTimes(1);
    });

    it('sends nothing more from clicks on the busy button', async () => {
      const user = userEvent.setup();
      const request = defer();
      api.post.mockReturnValue(request.promise);
      await renderWithPendingChange();
      await user.click(screen.getByRole('button', { name: 'Manter Platinum' }));

      await user.click(screen.getByRole('button', { name: 'Carregando...' }));
      await user.click(screen.getByRole('button', { name: 'Carregando...' }));

      expect(api.post).toHaveBeenCalledTimes(1);
      request.resolve({ data: { tier: 'PLATINUM', pendingTier: null } });
      await waitFor(() => expect(showToast).toHaveBeenCalledTimes(1));
    });

    it('goes back to an enabled "Manter Platinum" when the request fails, and a retry sends a second request', async () => {
      const user = userEvent.setup();
      const request = defer();
      api.post.mockReturnValueOnce(request.promise);
      await renderWithPendingChange();
      await user.click(screen.getByRole('button', { name: 'Manter Platinum' }));
      expect(screen.getByRole('button', { name: 'Carregando...' })).toBeDisabled();

      request.reject(makeApiError({ status: 409, userMessage: 'Não é possível mudar de plano agora.' }));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Não é possível mudar de plano agora.', 'error'));
      const keep = await screen.findByRole('button', { name: 'Manter Platinum' });
      expect(keep).toBeEnabled();
      expect(screen.queryByRole('button', { name: 'Carregando...' })).not.toBeInTheDocument();

      await user.click(keep);

      await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2));
    });
  });

  describe('plan with a payment method and a tier the web does not know', () => {
    it('TODAY (decision pending): is treated as a non-subscriber with a cancellable subscription — "Assinar" on every card, "Cancelar assinatura" with the raw tier name', async () => {
      const user = userEvent.setup();
      const { summary } = await renderPage({ plan: makePlan({ tier: 'LEGACY_UNKNOWN', billingCycle: 'YEARLY', priceAmount: 599 }) });

      expect(within(summary).getByRole('heading', { name: 'LEGACY_UNKNOWN' })).toBeInTheDocument();
      expect(cycleTab('Mensal')).toHaveAttribute('aria-selected', 'true');
      expect(screen.queryByText(ANY_LOCK_CAPTION)).not.toBeInTheDocument();
      TIER_NAMES.forEach((name) => {
        expect(within(cardOf(name)).getByRole('button', { name: `Assinar ${name}` })).toBeEnabled();
        expect(cardOf(name)).not.toHaveClass('plan-card--current');
      });
      expect(changeButtons()).toHaveLength(0);
      expect(screen.queryByRole('button', { name: 'Seu plano' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Descartar assinatura pendente' })).not.toBeInTheDocument();

      await user.click(within(summary).getByRole('button', { name: 'Cancelar assinatura' }));

      const dialog = screen.getByRole('alertdialog');
      expect(dialog).toHaveClass(DS.ConfirmDialog);
      expect(dialog).toHaveAccessibleName(
        'Cancelar assinatura? Você continua no LEGACY_UNKNOWN até 04/01/2027. Depois disso a conta vai para o Grátis e nenhum dado é apagado.',
      );
      expect(within(dialog).getByRole('button', { name: 'Cancelar assinatura' })).toHaveClass('btn--danger');
      expect(within(dialog).getByRole('button', { name: 'Manter assinatura' })).toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
    });
  });
});
