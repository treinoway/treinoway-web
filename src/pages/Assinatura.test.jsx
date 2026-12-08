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
const CANCEL_URL = '/trainer/platform-plan/cancel';
const ACTIVE_STUDENTS_URL = '/trainer/platform-plan/active-students';
const STUDENTS_URL = '/trainer/students';

const DS = {
  MetricCard: 'metric-card',
  Meter: 'meter',
  ListTable: 'library-table',
  Modal: 'ds-modal',
  ConfirmDialog: 'ds-dialog',
  PlanCard: 'plan-card',
  PriceTag: 'price-tag',
  FeatureList: 'feature-list',
};

const TIER_NAMES = ['Starter', 'Pro', 'Platinum', 'Diamond'];

const ROSTER = [
  { id: 's1', firstName: 'Ana', lastName: 'Lima', email: 'ana@exemplo.com', blockers: [] },
  { id: 's2', firstName: 'Carlos', lastName: 'Menezes', email: 'carlos@exemplo.com', blockers: [] },
  { id: 's3', firstName: 'Fernanda', lastName: 'Rocha', email: 'fernanda@exemplo.com', blockers: ['no_active_protocol'] },
  { id: 's4', firstName: 'João', lastName: 'Alves', email: 'joao@exemplo.com', blockers: ['blocked_on_plan'] },
  { id: 's5', firstName: 'Luiza', lastName: 'Prado', email: 'luiza@exemplo.com', blockers: ['blocked_on_plan'] },
];

const DECEMBER_CHARGE = makePlanPayment({
  id: 'pp-dec',
  description: 'Platinum mensal, dezembro',
  status: 'OVERDUE',
  billingType: 'CREDIT_CARD',
  dueDate: '2026-12-04',
  paidAt: null,
  invoiceUrl: 'https://asaas.example/i/pp-dec',
});
const NOVEMBER_CHARGE = makePlanPayment({
  id: 'pp-nov',
  description: 'Platinum mensal, novembro',
  status: 'CONFIRMED',
  billingType: 'PIX',
  dueDate: '2026-11-04',
  invoiceUrl: null,
});
const OCTOBER_CHARGE = makePlanPayment({
  id: 'pp-oct',
  description: 'Platinum mensal, outubro',
  status: 'PENDING',
  billingType: 'PIX',
  dueDate: '2026-10-04',
  paidAt: null,
  invoiceUrl: 'https://asaas.example/i/pp-oct',
});

let server;
let showToast;
let refreshUser;

// Answers the GETs of the page from the `server` state of the current test.
const routeApi = () => {
  api.get.mockImplementation((url) => {
    if (url === PLAN_URL) return Promise.resolve({ data: server.plan });
    if (url === CATALOG_URL) return Promise.resolve({ data: server.catalog });
    if (url === PAYMENTS_URL) return Promise.resolve({ data: { payments: server.payments } });
    if (url === STUDENTS_URL) return Promise.resolve({ data: server.students });
    return Promise.resolve({ data: {} });
  });
};

// Sets what the API returns, renders the page and waits for the plan summary.
const renderPage = async (state = {}) => {
  Object.assign(server, state);
  const view = renderWithRouter(<Assinatura />, { route: '/assinatura' });
  const summary = await screen.findByRole('region', { name: 'Seu plano' });
  return { ...view, summary };
};

// Plan card of one tier, found by its name.
const cardOf = (name) => screen.getByRole('article', { name });

// Metric card that carries the given label.
const metricOf = (label) => screen.getByText(label).closest(`.${DS.MetricCard}`);

// Number of GETs made to one URL so far.
const getCount = (url) => api.get.mock.calls.filter(([called]) => called === url).length;

// Opens the cancel confirmation of the paying trainer and returns the dialog.
const openCancel = async (user) => {
  await user.click(screen.getByRole('button', { name: 'Cancelar assinatura' }));
  return screen.getByRole('alertdialog');
};

// Opens the modal of the free trainer with two paused students and returns the dialog.
const openChooser = async (user) => {
  await user.click(screen.getByRole('button', { name: 'Escolher alunos ativos' }));
  return screen.findByRole('dialog', { name: 'Escolha quem continua ativo' });
};

describe('Assinatura', () => {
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
      payments: [DECEMBER_CHARGE, NOVEMBER_CHARGE, OCTOBER_CHARGE],
      students: ROSTER,
    };
    routeApi();
    api.post.mockResolvedValue({ data: {} });
    api.put.mockResolvedValue({ data: { active: 3, blocked: 2, cap: 3 } });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('loading and error', () => {
    it('shows "Carregando..." while the plan is being fetched', () => {
      api.get.mockImplementation(() => new Promise(() => {}));
      renderWithRouter(<Assinatura />, { route: '/assinatura' });

      expect(screen.getByText('Carregando...')).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Seu plano' })).not.toBeInTheDocument();
    });

    it('reads the plan and the catalog of the trainer', async () => {
      await renderPage();

      expect(api.get).toHaveBeenCalledWith(PLAN_URL);
      await waitFor(() => expect(api.get).toHaveBeenCalledWith(CATALOG_URL));
    });

    it('shows error.userMessage when the plan cannot be loaded, never the raw server message', async () => {
      api.get.mockRejectedValue(makeApiError({ status: 500, userMessage: 'Não foi possível carregar sua assinatura.' }));
      renderWithRouter(<Assinatura />, { route: '/assinatura' });

      expect(await screen.findByText('Não foi possível carregar sua assinatura.')).toBeInTheDocument();
      expect(document.body).not.toHaveTextContent(RAW_SERVER_MESSAGE);
      expect(screen.queryByRole('region', { name: 'Seu plano' })).not.toBeInTheDocument();
    });

    it('loads again from "Tentar novamente"', async () => {
      const user = userEvent.setup();
      api.get.mockRejectedValue(makeApiError({ status: 500, userMessage: 'Não foi possível carregar sua assinatura.' }));
      renderWithRouter(<Assinatura />, { route: '/assinatura' });
      const retry = await screen.findByRole('button', { name: 'Tentar novamente' });

      routeApi();
      await user.click(retry);

      expect(await screen.findByRole('region', { name: 'Seu plano' })).toBeInTheDocument();
      expect(screen.queryByText('Não foi possível carregar sua assinatura.')).not.toBeInTheDocument();
    });
  });

  describe('page shell', () => {
    it('has the DS page header with the "Assinatura" title', async () => {
      await renderPage();

      const title = screen.getByRole('heading', { level: 1, name: 'Assinatura' });
      expect(title).toHaveClass('ds-page-header__title');
      expect(title.closest('.ds-page-header')).toBeInTheDocument();
    });

    it('puts the plan summary, the plans and the charges in section cards', async () => {
      const { summary } = await renderPage();

      expect(summary).toHaveClass('section-card');
      expect(screen.getByRole('region', { name: 'Planos' })).toHaveClass('section-card');
      expect(await screen.findByRole('region', { name: 'Cobranças' })).toHaveClass('section-card');
    });

    it('never mentions iArnold credits or own-brand, and sells no credits', async () => {
      const { container } = await renderPage();
      await screen.findByRole('region', { name: 'Cobranças' });

      expect(container).not.toHaveTextContent(/créditos/i);
      expect(container).not.toHaveTextContent(/marca própria/i);
      expect(screen.queryByRole('button', { name: /comprar/i })).not.toBeInTheDocument();
    });
  });

  describe('plan summary', () => {
    it('shows plan, status, price, next charge and payment method of a paying trainer', async () => {
      const { summary } = await renderPage();

      expect(within(summary).getByRole('heading', { name: 'Platinum' })).toBeInTheDocument();
      expect(within(summary).getByText('Ativo')).toHaveClass('badge', 'badge--status', 'badge--success');
      expect(summary).toHaveTextContent('Valor');
      expect(summary).toHaveTextContent(/R\$ 59,90\s*por mês/);
      expect(summary).toHaveTextContent('Próxima cobrança');
      expect(summary).toHaveTextContent('04/01/2027');
      expect(summary).toHaveTextContent('Forma de pagamento');
      expect(within(summary).getByText('Pix')).toBeInTheDocument();
    });

    it('tags a subscription on the founder price with a brand Badge', async () => {
      const { summary } = await renderPage();

      expect(within(summary).getByText('Fundador')).toHaveClass('badge', 'badge--tag', 'badge--brand');
    });

    it('shows no founder tag when the founder price is not in use', async () => {
      const founder = { eligible: false, active: false, discountPercent: 40, expiresAt: null };
      const { summary } = await renderPage({ plan: makePlan({ founder, priceAmount: 99.9 }) });

      expect(within(summary).queryByText('Fundador')).not.toBeInTheDocument();
      expect(summary).toHaveTextContent(/R\$ 99,90\s*por mês/);
    });

    it('shows the yearly price per year', async () => {
      const { summary } = await renderPage({ plan: makePlan({ billingCycle: 'YEARLY', priceAmount: 599 }) });

      expect(summary).toHaveTextContent(/R\$ 599,00\s*por ano/);
    });

    it.each([
      ['CREDIT_CARD', 'Cartão de crédito'],
      ['BOLETO', 'Boleto'],
    ])('names the %s payment method', async (billingType, label) => {
      const { summary } = await renderPage({ plan: makePlan({ paymentMethod: { billingType } }) });

      expect(within(summary).getByText(label)).toBeInTheDocument();
    });

    it('says no payment method is registered when there is none', async () => {
      const { summary } = await renderPage({ plan: makeBetaPlan(), payments: [] });

      expect(within(summary).getByText('Nenhuma cadastrada')).toBeInTheDocument();
    });

    it('shows a past due subscription with an error status Badge', async () => {
      const { summary } = await renderPage({ plan: makePlan({ status: 'PAST_DUE', currentPeriodEnd: '2026-12-04T15:00:00.000Z' }) });

      expect(within(summary).getByText('Vencido')).toHaveClass('badge', 'badge--status', 'badge--error');
      expect(summary).toHaveTextContent('04/12/2026');
    });

    it('shows a trial with a brand status Badge and the date it ends', async () => {
      const { summary } = await renderPage({ plan: makeTrialPlan(), catalog: makeCatalog(), payments: [] });

      expect(within(summary).getByText('Em teste')).toHaveClass('badge', 'badge--status', 'badge--brand');
      expect(summary).toHaveTextContent('13/12/2026');
      expect(within(summary).queryByText('Fundador')).not.toBeInTheDocument();
    });

    it('shows the beta plan with the date it ends', async () => {
      const { summary } = await renderPage({ plan: makeBetaPlan(), payments: [] });

      expect(within(summary).getByRole('heading', { name: 'Beta' })).toBeInTheDocument();
      expect(summary).toHaveTextContent('28/02/2027');
    });

    it('says until when a cancelled subscription stays and offers no second cancel', async () => {
      const { summary } = await renderPage({ plan: makePlan({ cancelAtPeriodEnd: true }) });

      expect(summary).toHaveTextContent(/até 04\/01\/2027/);
      expect(screen.queryByRole('button', { name: 'Cancelar assinatura' })).not.toBeInTheDocument();
    });
  });

  describe('usage', () => {
    it('shows active students and iArnold actions in two metric cards', async () => {
      const { summary } = await renderPage();

      expect(summary.querySelectorAll(`.${DS.MetricCard}`)).toHaveLength(2);
      const students = metricOf('Alunos ativos');
      expect(students).toHaveTextContent('42');
      expect(students).toHaveTextContent('/ 100');
      const actions = metricOf('Ações do iArnold neste mês');
      expect(actions).toHaveTextContent('17');
    });

    it('draws the students meter against the cap, neutral below 80%', async () => {
      await renderPage();

      const meter = within(metricOf('Alunos ativos')).getByRole('img', { name: '42 de 100' });
      expect(meter).toHaveClass(DS.Meter, 'meter--neutral');
      expect(meter.querySelector('.meter__fill')).toHaveStyle({ width: '42%' });
    });

    it.each([
      [79, 'meter--neutral'],
      [80, 'meter--warning'],
      [99, 'meter--warning'],
      [100, 'meter--danger'],
      [120, 'meter--danger'],
    ])('tones the students meter at %i of 100 as %s', async (active, toneClass) => {
      const usage = { students: { active, blocked: 0, cap: 100 }, aiActions: { total: 17, byStudent: [] } };
      await renderPage({ plan: makePlan({ usage }) });

      const meter = within(metricOf('Alunos ativos')).getByRole('img', { name: `${active} de 100` });
      expect(meter).toHaveClass(DS.Meter, toneClass);
    });

    it('shows no meter and "sem limite" for iArnold when the plan has no monthly cap', async () => {
      await renderPage();

      const actions = metricOf('Ações do iArnold neste mês');
      expect(actions).toHaveTextContent('sem limite');
      expect(actions.querySelector('.meter')).not.toBeInTheDocument();
    });

    it('draws the iArnold meter from usage.aiActions.total against the monthly cap, warning at 80%', async () => {
      const limits = { studentCap: 10, aiActionsPerStudent: 3, aiActionsTrainerCap: 20, branding: false, championships: false };
      const usage = { students: { active: 4, blocked: 0, cap: 10 }, aiActions: { total: 17, byStudent: [] } };
      await renderPage({ plan: makePlan({ tier: 'STARTER', priceAmount: 19.9, limits, usage }) });

      const actions = metricOf('Ações do iArnold neste mês');
      expect(actions).toHaveTextContent('/ 20');
      expect(within(actions).getByRole('img', { name: '17 de 20' })).toHaveClass(DS.Meter, 'meter--warning');
    });

    it('tones the iArnold meter as danger when the cap is used up', async () => {
      const limits = { studentCap: 10, aiActionsPerStudent: 3, aiActionsTrainerCap: 20, branding: false, championships: false };
      const usage = { students: { active: 4, blocked: 0, cap: 10 }, aiActions: { total: 20, byStudent: [] } };
      await renderPage({ plan: makePlan({ tier: 'STARTER', priceAmount: 19.9, limits, usage }) });

      expect(within(metricOf('Ações do iArnold neste mês')).getByRole('img', { name: '20 de 20' })).toHaveClass('meter--danger');
    });

    it('shows no students meter and "sem limite" on an unlimited plan', async () => {
      await renderPage({ plan: makeBetaPlan(), payments: [] });

      const students = metricOf('Alunos ativos');
      expect(students).toHaveTextContent('42');
      expect(students).toHaveTextContent('sem limite');
      expect(students.querySelector('.meter')).not.toBeInTheDocument();
    });
  });

  describe('plans', () => {
    it('lists the four paid plans in catalog order as plan cards with price tag and feature list', async () => {
      await renderPage();

      const plans = screen.getByRole('region', { name: 'Planos' });
      const cards = await within(plans).findAllByRole('article');
      expect(cards.map((card) => card.getAttribute('aria-label') ?? within(card).getByRole('heading').textContent)).toEqual(TIER_NAMES);
      cards.forEach((card) => {
        expect(card).toHaveClass(DS.PlanCard);
        expect(card.querySelector(`.${DS.PriceTag}`)).toBeInTheDocument();
        expect(card.querySelector(`.${DS.FeatureList}`)).toBeInTheDocument();
      });
    });

    it('describes each plan by its student cap', async () => {
      await renderPage();
      await screen.findByRole('article', { name: 'Starter' });

      expect(cardOf('Starter')).toHaveTextContent('Até 10 alunos ativos');
      expect(cardOf('Pro')).toHaveTextContent('Até 30 alunos ativos');
      expect(cardOf('Platinum')).toHaveTextContent('Até 100 alunos ativos');
      expect(cardOf('Diamond')).toHaveTextContent('Alunos ativos ilimitados');
    });

    it('has a monthly / yearly Segmented switch, monthly first', async () => {
      await renderPage();

      const cycles = within(screen.getByRole('region', { name: 'Planos' })).getByRole('tablist', { name: 'Ciclo de cobrança' });
      expect(cycles).toHaveClass('segmented');
      expect(within(cycles).getByRole('tab', { name: /^Mensal/ })).toHaveAttribute('aria-selected', 'true');
      expect(within(cycles).getByRole('tab', { name: /^Anual/ })).toHaveAttribute('aria-selected', 'false');
    });

    it('shows list prices only when the founder price does not apply', async () => {
      const { container } = await renderPage({ plan: makeTrialPlan(), catalog: makeCatalog(), payments: [] });
      await screen.findByRole('article', { name: 'Starter' });

      expect(cardOf('Starter')).toHaveTextContent('R$ 19,90');
      expect(cardOf('Pro')).toHaveTextContent('R$ 49,90');
      expect(cardOf('Platinum')).toHaveTextContent('R$ 99,90');
      expect(cardOf('Diamond')).toHaveTextContent('R$ 149,90');
      expect(container.querySelector('.price-tag__old')).not.toBeInTheDocument();
    });

    it.each([
      ['Pro', 'R$ 49,90', 'R$ 29,90'],
      ['Platinum', 'R$ 99,90', 'R$ 59,90'],
      ['Diamond', 'R$ 149,90', 'R$ 89,90'],
    ])('strikes the list price of %s and shows the founder price from the catalog', async (name, listPrice, founderPrice) => {
      await renderPage({ plan: makeBetaPlan(), payments: [] });
      const card = await screen.findByRole('article', { name });

      const old = card.querySelector('.price-tag__old');
      expect(old).toBeInTheDocument();
      expect(old.tagName).toBe('DEL');
      expect(old).toHaveTextContent(listPrice);
      expect(card).toHaveTextContent(founderPrice);
    });

    it('shows Starter at list price with nothing struck for a founder', async () => {
      await renderPage({ plan: makeBetaPlan(), payments: [] });
      const card = await screen.findByRole('article', { name: 'Starter' });

      expect(card).toHaveTextContent('R$ 19,90');
      expect(card.querySelector('.price-tag__old')).not.toBeInTheDocument();
      expect(card.querySelector('del')).not.toBeInTheDocument();
    });

    it('switches every card to the yearly price', async () => {
      const user = userEvent.setup();
      await renderPage({ plan: makeBetaPlan(), payments: [] });
      await screen.findByRole('article', { name: 'Starter' });

      await user.click(screen.getByRole('tab', { name: /^Anual/ }));

      expect(screen.getByRole('tab', { name: /^Anual/ })).toHaveAttribute('aria-selected', 'true');
      expect(cardOf('Starter')).toHaveTextContent(/R\$ 199,00\s*por ano/);
      expect(cardOf('Pro')).toHaveTextContent(/R\$ 299,00\s*por ano/);
      expect(cardOf('Platinum')).toHaveTextContent(/R\$ 599,00\s*por ano/);
      expect(cardOf('Diamond')).toHaveTextContent(/R\$ 899,00\s*por ano/);
      expect(cardOf('Platinum')).not.toHaveTextContent('R$ 59,90');
      expect(cardOf('Platinum').querySelector('.price-tag__old')).toBeInTheDocument();
      expect(cardOf('Starter').querySelector('.price-tag__old')).not.toBeInTheDocument();
    });

    it('offers "Assinar" on every plan with one primary button: the smallest plan that fits the active students', async () => {
      const { container } = await renderPage({ plan: makeBetaPlan(), payments: [] });
      await screen.findByRole('article', { name: 'Starter' });

      expect(within(cardOf('Platinum')).getByRole('button', { name: 'Assinar Platinum' })).toHaveClass('btn', 'btn--primary');
      expect(within(cardOf('Starter')).getByRole('button', { name: 'Assinar Starter' })).toHaveClass('btn', 'btn--secondary');
      expect(within(cardOf('Pro')).getByRole('button', { name: 'Assinar Pro' })).toHaveClass('btn', 'btn--secondary');
      expect(within(cardOf('Diamond')).getByRole('button', { name: 'Assinar Diamond' })).toHaveClass('btn', 'btn--secondary');
      expect(container.querySelectorAll('.btn--primary')).toHaveLength(1);
      expect(container.querySelector('.ds-banner .btn--primary')).not.toBeInTheDocument();
    });

    it('recommends the unlimited plan when no capped plan fits', async () => {
      const usage = { students: { active: 250, blocked: 0, cap: null }, aiActions: { total: 0, byStudent: [] } };
      const { container } = await renderPage({ plan: makeBetaPlan({ usage }), payments: [] });
      await screen.findByRole('article', { name: 'Diamond' });

      expect(within(cardOf('Diamond')).getByRole('button', { name: 'Assinar Diamond' })).toHaveClass('btn--primary');
      expect(within(cardOf('Platinum')).getByRole('button', { name: 'Assinar Platinum' })).toHaveClass('btn--secondary');
      expect(container.querySelectorAll('.btn--primary')).toHaveLength(1);
    });

    it('marks the plan of a subscriber as current and offers to change to the others', async () => {
      const { container } = await renderPage();
      await screen.findByRole('article', { name: 'Platinum' });

      expect(cardOf('Platinum')).toHaveClass('plan-card--current');
      expect(within(cardOf('Platinum')).getByRole('button', { name: 'Seu plano' })).toBeDisabled();
      ['Starter', 'Pro', 'Diamond'].forEach((name) => {
        expect(cardOf(name)).not.toHaveClass('plan-card--current');
        expect(within(cardOf(name)).getByRole('button', { name: `Mudar para ${name}` })).toHaveClass('btn', 'btn--secondary');
      });
      expect(screen.queryByRole('button', { name: /^Assinar / })).not.toBeInTheDocument();
      expect(container.querySelectorAll('.btn--primary').length).toBeLessThanOrEqual(1);
    });
  });

  describe('checkout', () => {
    it('opens the checkout modal of the chosen plan and closes it from "Agora não"', async () => {
      const user = userEvent.setup();
      await renderPage({ plan: makeBetaPlan(), payments: [] });

      await user.click(await screen.findByRole('button', { name: 'Assinar Platinum' }));

      const dialog = screen.getByRole('dialog', { name: 'Assinar Platinum' });
      expect(dialog).toHaveClass(DS.Modal);
      expect(within(dialog).getByRole('tab', { name: /^Mensal/ })).toHaveAttribute('aria-selected', 'true');
      expect(within(dialog).getByLabelText('CPF ou CNPJ')).toBeInTheDocument();

      await user.click(within(dialog).getByRole('button', { name: 'Agora não' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
    });

    it('opens the checkout on the cycle picked on the page', async () => {
      const user = userEvent.setup();
      await renderPage({ plan: makeBetaPlan(), payments: [] });
      await screen.findByRole('article', { name: 'Pro' });

      await user.click(screen.getByRole('tab', { name: /^Anual/ }));
      await user.click(screen.getByRole('button', { name: 'Assinar Pro' }));

      const dialog = screen.getByRole('dialog', { name: 'Assinar Pro' });
      expect(within(dialog).getByRole('tab', { name: /^Anual/ })).toHaveAttribute('aria-selected', 'true');
      expect(dialog).toHaveTextContent('R$ 299,00');
    });
  });

  describe('charges', () => {
    it('lists the charges of a paying trainer in a ListTable, newest first', async () => {
      await renderPage();

      const charges = await screen.findByRole('region', { name: 'Cobranças' });
      const table = within(charges).getByRole('table');
      expect(table).toHaveClass('table', DS.ListTable);
      expect(table.closest('.table-card')).toBeInTheDocument();
      expect(api.get).toHaveBeenCalledWith(PAYMENTS_URL);
      const bodyRows = within(table).getAllByRole('row').filter((row) => row.closest('tbody'));
      expect(bodyRows).toHaveLength(3);
      expect(bodyRows[0]).toHaveTextContent('Platinum mensal, dezembro');
      expect(bodyRows[1]).toHaveTextContent('Platinum mensal, novembro');
      expect(bodyRows[2]).toHaveTextContent('Platinum mensal, outubro');
    });

    it('shows due date, amount, payment method and a status Badge on each charge', async () => {
      await renderPage();
      const charges = await screen.findByRole('region', { name: 'Cobranças' });

      const december = within(charges).getByRole('row', { name: /dezembro/ });
      expect(december).toHaveTextContent('04/12/2026');
      expect(december).toHaveTextContent('R$ 59,90');
      expect(december).toHaveTextContent('Cartão de crédito');
      expect(within(december).getByText('Vencida')).toHaveClass('badge', 'badge--status', 'badge--error');
      const november = within(charges).getByRole('row', { name: /novembro/ });
      expect(november).toHaveTextContent('04/11/2026');
      expect(november).toHaveTextContent('Pix');
      expect(within(november).getByText('Paga')).toHaveClass('badge', 'badge--status', 'badge--success');
      const october = within(charges).getByRole('row', { name: /outubro/ });
      expect(within(october).getByText('Pendente')).toHaveClass('badge', 'badge--status', 'badge--warning');
    });

    it('links a charge to its invoice in a new tab, and only when it has one', async () => {
      await renderPage();
      const charges = await screen.findByRole('region', { name: 'Cobranças' });

      const link = within(within(charges).getByRole('row', { name: /dezembro/ })).getByRole('link');
      expect(link).toHaveAttribute('href', 'https://asaas.example/i/pp-dec');
      expect(link).toHaveAttribute('target', '_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
      expect(within(within(charges).getByRole('row', { name: /novembro/ })).queryByRole('link')).not.toBeInTheDocument();
    });

    it('shows no charges section to a trainer who never paid', async () => {
      await renderPage({ plan: makeBetaPlan(), payments: [] });
      await screen.findByRole('article', { name: 'Starter' });

      expect(screen.queryByRole('region', { name: 'Cobranças' })).not.toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });
  });

  describe('cancel', () => {
    it('asks in a ConfirmDialog that states the end date and the founder-price rule before any request', async () => {
      const user = userEvent.setup();
      await renderPage();

      const dialog = await openCancel(user);

      expect(dialog).toHaveClass(DS.ConfirmDialog);
      expect(dialog).toHaveTextContent('04/01/2027');
      expect(dialog).toHaveTextContent(/preço de Fundador/);
      expect(dialog).toHaveTextContent('30 dias');
      expect(within(dialog).getByRole('button', { name: 'Manter assinatura' })).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Cancelar assinatura' })).toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
    });

    it('does not mention the founder price to a subscriber who does not have it', async () => {
      const user = userEvent.setup();
      const founder = { eligible: false, active: false, discountPercent: 40, expiresAt: null };
      await renderPage({ plan: makePlan({ founder, priceAmount: 99.9 }), catalog: makeCatalog() });

      const dialog = await openCancel(user);

      expect(dialog).toHaveTextContent('04/01/2027');
      expect(dialog).not.toHaveTextContent(/Fundador/);
    });

    it('cancels on confirm, then reloads the plan, refreshes the signed-in user and confirms with a toast', async () => {
      const user = userEvent.setup();
      await renderPage();
      const dialog = await openCancel(user);
      server.plan = makePlan({ cancelAtPeriodEnd: true });

      await user.click(within(dialog).getByRole('button', { name: 'Cancelar assinatura' }));

      await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
      expect(api.post.mock.calls[0][0]).toBe(CANCEL_URL);
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      await waitFor(() => expect(refreshUser).toHaveBeenCalled());
      expect(showToast).toHaveBeenCalledWith(expect.any(String), 'success');
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancelar assinatura' })).not.toBeInTheDocument());
    });

    it('keeps the subscription from "Manter assinatura"', async () => {
      const user = userEvent.setup();
      await renderPage();
      const dialog = await openCancel(user);

      await user.click(within(dialog).getByRole('button', { name: 'Manter assinatura' }));

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Cancelar assinatura' })).toBeInTheDocument();
    });

    it('shows error.userMessage in an error toast when the cancel fails', async () => {
      const user = userEvent.setup();
      api.post.mockRejectedValue(makeApiError({ status: 500, userMessage: 'Não foi possível cancelar agora.' }));
      await renderPage();
      const dialog = await openCancel(user);

      await user.click(within(dialog).getByRole('button', { name: 'Cancelar assinatura' }));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Não foi possível cancelar agora.', 'error'));
      expect(showToast).not.toHaveBeenCalledWith(RAW_SERVER_MESSAGE, 'error');
      expect(showToast).not.toHaveBeenCalledWith(expect.any(String), 'success');
      expect(screen.getByRole('button', { name: 'Cancelar assinatura' })).toBeInTheDocument();
    });

    it.each([
      ['beta', () => makeBetaPlan()],
      ['trial', () => makeTrialPlan()],
      ['free', () => makeFreePlan()],
    ])('offers no cancel to a trainer without a paid subscription (%s)', async (_label, buildPlan) => {
      await renderPage({ plan: buildPlan(), payments: [] });
      await screen.findByRole('article', { name: 'Starter' });

      expect(screen.queryByRole('button', { name: 'Cancelar assinatura' })).not.toBeInTheDocument();
    });
  });

  describe('choosing who stays active', () => {
    it('offers the choice only while students are paused', async () => {
      await renderPage();

      expect(screen.queryByRole('button', { name: 'Escolher alunos ativos' })).not.toBeInTheDocument();
    });

    it('opens a modal with the roster, the students active on the plan checked', async () => {
      const user = userEvent.setup();
      await renderPage({ plan: makeFreePlan(), catalog: makeCatalog(), payments: [] });

      const dialog = await openChooser(user);

      expect(dialog).toHaveClass(DS.Modal);
      expect(api.get).toHaveBeenCalledWith(STUDENTS_URL);
      expect(within(dialog).getAllByRole('checkbox')).toHaveLength(5);
      expect(within(dialog).getByRole('checkbox', { name: 'Ana Lima' })).toBeChecked();
      expect(within(dialog).getByRole('checkbox', { name: 'Carlos Menezes' })).toBeChecked();
      expect(within(dialog).getByRole('checkbox', { name: 'Fernanda Rocha' })).toBeChecked();
      expect(within(dialog).getByRole('checkbox', { name: 'João Alves' })).not.toBeChecked();
      expect(within(dialog).getByRole('checkbox', { name: 'Luiza Prado' })).not.toBeChecked();
      expect(within(dialog).getByText('3 de 3 selecionados')).toBeInTheDocument();
      expect(within(dialog).getByRole('checkbox', { name: 'João Alves' })).toBeDisabled();
    });

    it('saves the chosen students, then closes, reloads the plan and refreshes the signed-in user', async () => {
      const user = userEvent.setup();
      await renderPage({ plan: makeFreePlan(), catalog: makeCatalog(), payments: [] });
      const dialog = await openChooser(user);

      await user.click(within(dialog).getByRole('checkbox', { name: 'Fernanda Rocha' }));
      await user.click(within(dialog).getByRole('checkbox', { name: 'João Alves' }));
      await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

      await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
      const [url, body] = api.put.mock.calls[0];
      expect(url).toBe(ACTIVE_STUDENTS_URL);
      expect(Object.keys(body)).toEqual(['studentIds']);
      expect([...body.studentIds].sort()).toEqual(['s1', 's2', 's4']);
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      await waitFor(() => expect(refreshUser).toHaveBeenCalled());
      expect(showToast).toHaveBeenCalledWith(expect.any(String), 'success');
    });

    it('closes from "Cancelar" without a request', async () => {
      const user = userEvent.setup();
      await renderPage({ plan: makeFreePlan(), catalog: makeCatalog(), payments: [] });
      const dialog = await openChooser(user);

      await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(api.put).not.toHaveBeenCalled();
    });

    it('shows error.userMessage in an error toast and keeps the modal open when the save is refused', async () => {
      const user = userEvent.setup();
      api.put.mockRejectedValue(makeApiError({
        status: 400,
        error: 'ACTIVE_STUDENTS_OVER_CAP',
        messageCode: 'platformPlan.activeStudentsOverCap',
        userMessage: 'Seu plano permite 3 alunos ativos.',
      }));
      await renderPage({ plan: makeFreePlan(), catalog: makeCatalog(), payments: [] });
      const dialog = await openChooser(user);

      await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Seu plano permite 3 alunos ativos.', 'error'));
      expect(showToast).not.toHaveBeenCalledWith(RAW_SERVER_MESSAGE, 'error');
      expect(screen.getByRole('dialog', { name: 'Escolha quem continua ativo' })).toBeInTheDocument();
      expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Salvar' })).toBeEnabled();
    });
  });

  describe('Teufit Coach build', () => {
    beforeEach(() => {
      vi.mocked(isNative).mockReturnValue(true);
    });

    it('still shows plan, status and the usage meters', async () => {
      const { summary } = await renderPage();

      expect(within(summary).getByRole('heading', { name: 'Platinum' })).toBeInTheDocument();
      expect(within(summary).getByText('Ativo')).toHaveClass('badge', 'badge--success');
      expect(within(metricOf('Alunos ativos')).getByRole('img', { name: '42 de 100' })).toHaveClass('meter');
      expect(metricOf('Ações do iArnold neste mês')).toHaveTextContent('17');
    });

    it.each([
      ['subscriber', () => makePlan()],
      ['beta', () => makeBetaPlan()],
      ['trial', () => makeTrialPlan()],
      ['free with paused students', () => makeFreePlan()],
    ])('shows no plans, no purchase and no upgrade or cancel control (%s)', async (_label, buildPlan) => {
      const { container } = await renderPage({ plan: buildPlan() });
      await waitFor(() => expect(api.get).toHaveBeenCalledWith(PLAN_URL));

      expect(screen.queryByRole('region', { name: 'Planos' })).not.toBeInTheDocument();
      expect(screen.queryByRole('article')).not.toBeInTheDocument();
      expect(screen.queryByRole('tablist', { name: 'Ciclo de cobrança' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^(Assinar|Mudar para|Pagar)/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Cancelar assinatura' })).not.toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(container.querySelector('.btn--primary')).not.toBeInTheDocument();
      expect(container.querySelector(`.${DS.PlanCard}`)).not.toBeInTheDocument();
      expect(container.querySelector('a[href^="https://asaas.example"]')).not.toBeInTheDocument();
    });
  });
});
