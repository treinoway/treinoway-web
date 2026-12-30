import userEvent from '@testing-library/user-event';
import { act, renderWithRoute, screen, waitFor, within } from '../../test/test-utils';
import StudentDetail from './StudentDetail';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useAiChat } from '../../contexts/AiChatContext';
import api from '../../api/axios';
import { actingAs, apiError, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());
// Idle block of the mocked student dashboard.
const mockDashboardBlock = vi.hoisted(() => ({ data: null, loading: false, error: null }));

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../contexts/AiChatContext', () => ({ useAiChat: vi.fn() }));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));
vi.mock('../../hooks/useStudentDashboard', () => ({
  default: () => ({
    summary: mockDashboardBlock,
    recentSessions: mockDashboardBlock,
    progression: mockDashboardBlock,
    dailyActivity: mockDashboardBlock,
    studentNotFound: false,
    retryBlock: vi.fn(),
  }),
}));
vi.mock('../../hooks/usePeriodPersistence', () => ({
  default: () => [{ presetKey: 'last-30-days', from: '2026-04-15', to: '2026-05-15' }, vi.fn()],
}));
vi.mock('../../components/PeriodPickerSheet', () => ({ default: () => null }));
vi.mock('../../components/IArnoldFAB', () => ({ default: () => null }));
vi.mock('../../components/finance/AssignPlanSheet', () => ({ default: () => null }));

const ORIGINAL_URL = window.location.href;
const STUDENT = { id: 'student-1', firstName: 'Aluno', lastName: 'Exemplo', email: 'aluno@example.com', lastWorkoutAt: null };
const SUBSCRIPTION = { id: 'sub-1', planId: 'plan-1', recurrence: 'quarterly', startDate: '2026-09-01' };
const PLANS = [{ id: 'plan-1', name: 'Plano trimestral', isArchived: false }];
const OPEN_CHARGE = {
  id: 'pay-late', subscriptionId: 'sub-1', cycleStartDate: '2026-09-01', cycleEndDate: '2026-09-30',
  dueDate: '2026-09-01', amount: '99.90', status: 'pending', effectiveStatus: 'overdue', daysOverdue: 5,
  paidAt: null, voidedAt: null, notes: null, subscriptionStatus: 'active',
  plan: { id: 'plan-1', name: 'Plano trimestral', recurrence: 'quarterly' },
};
const FINANCE_PATH = /^\/professional\/(students\/[^/]+\/(subscriptions|payments)|subscription-plans|subscriptions|payments)(\/|\?|$)/;
const FEEDBACKS_PATH = /^\/trainer\/students\/student-1\/feedbacks(\/|\?|$)/;
const NUTRITION_PATH = /^\/nutritionist\//;
const PAYMENT_MENU_ITEMS = ['Marcar pago em outra data…', 'Editar cobrança', 'Anular cobrança'];
const SUBSCRIPTION_MUTATION_ITEMS = ['Trocar plano', 'Cancelar assinatura'];

let showToast;

// 403 the service answers for an area the collaboration does not grant.
const areaDenied = (area) => apiError(403, 'collaborator.permissionDenied', 'Você não tem acesso a esta área.', { area, required: 'view' });

// Answers the page requests by URL; `refuse` lists the areas the service refuses with a 403 (finance, feedbacks).
const mockApi = ({ subscription = null, payments = [], refuse = [] } = {}) => {
  const routes = {
    '/trainer/students': [STUDENT],
    '/trainer/students/student-1': STUDENT,
    '/professional/students/student-1/subscriptions/active': subscription,
    '/professional/students/student-1/payments': { student: { id: 'student-1', name: 'Aluno Exemplo' }, summary: null, payments },
    '/professional/subscription-plans': PLANS,
    '/trainer/students/student-1/feedbacks': { student: { id: 'student-1', name: 'Aluno Exemplo' }, autoSend: null, feedbacks: [] },
    '/nutritionist/patients/student-1/status': { status: 'none', invite: null, plan: null },
  };
  api.get.mockImplementation((url) => {
    const path = String(url);
    if (refuse.includes('finance') && FINANCE_PATH.test(path)) return Promise.reject(areaDenied('finance'));
    if (refuse.includes('feedbacks') && FEEDBACKS_PATH.test(path)) return Promise.reject(areaDenied('feedbacks'));
    return Promise.resolve({ data: path in routes ? routes[path] : [] });
  });
  api.post.mockResolvedValue({ data: {} });
};

// Signs in a user with the given roles (hasRole is case-insensitive like the real one).
const mockRoles = (roles) => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'collaborator-1', firstName: 'Bruno', lastName: 'Lima', roles },
    hasRole: (role) => roles.includes(role.toUpperCase()),
  });
};

// Acts inside a collaboration with the given area levels.
const actWith = (levels) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions(levels) })));
};

// Renders the student page and lets the mocked requests settle.
const renderDetail = async () => {
  renderWithRoute(<StudentDetail />, {
    route: { pathname: '/trainer/students/student-1', state: { student: STUDENT } },
    path: '/trainer/students/:id',
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await screen.findByRole('heading', { level: 2, name: 'Diagnóstico e prescrição' });
};

// GETs whose URL matches `pattern`.
const requestsTo = (pattern) => api.get.mock.calls.filter(([url]) => pattern.test(String(url)));

// Error toasts shown so far.
const errorToasts = () => showToast.mock.calls.filter(([, type]) => type === 'error');

// Opens the row menu named `name` when the page renders one, so its items can be checked.
const openMenuIfPresent = async (user, name) => {
  const trigger = screen.queryByRole('button', { name });
  if (trigger) await user.click(trigger);
};

// Waits for the "Assinatura" block to finish loading the active plan.
const findLoadedSubscriptionBlock = async () => {
  const block = await screen.findByRole('region', { name: 'Assinatura' });
  await within(block).findByRole('heading', { level: 3, name: 'Plano trimestral' });
  return block;
};

describe('Student detail — the subscription block follows the finance area while acting', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(useAiChat).mockReturnValue({ startConversation: vi.fn() });
    mockRoles(['TRAINER']);
    mockApi();
  });

  it('with { students: edit, finance: none } requests nothing from finance and shows no subscription block, error or "Atribuir plano"', async () => {
    mockApi({ refuse: ['finance'] });
    actWith({ students: 'edit' });
    await renderDetail();

    expect(await screen.findByRole('button', { name: /Nova rotina/ })).toBeInTheDocument();
    expect(await screen.findByText('Aderência do mês')).toBeInTheDocument();
    expect(requestsTo(FINANCE_PATH)).toEqual([]);
    expect(screen.queryByRole('region', { name: 'Assinatura' })).not.toBeInTheDocument();
    expect(screen.queryByText('Não foi possível carregar a assinatura.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: 'Atribuir plano' })).toHaveLength(0);
    expect(errorToasts()).toHaveLength(0);
  });

  it('with { students: edit, finance: view } loads the block of a student without a plan but offers no "Atribuir plano"', async () => {
    actWith({ students: 'edit', finance: 'view' });
    await renderDetail();

    const block = await screen.findByRole('region', { name: 'Assinatura' });
    expect(await within(block).findByText('Sem plano ativo')).toBeInTheDocument();
    expect(requestsTo(/^\/professional\/students\/student-1\/subscriptions\/active$/).length).toBeGreaterThan(0);
    expect(screen.queryAllByRole('button', { name: 'Atribuir plano' })).toHaveLength(0);
  });

  it('with { students: view, finance: view } shows the active plan and its charges but no replace, cancel or payment actions', async () => {
    const user = userEvent.setup();
    mockApi({ subscription: SUBSCRIPTION, payments: [OPEN_CHARGE] });
    actWith({ students: 'view', finance: 'view' });
    await renderDetail();

    const block = await findLoadedSubscriptionBlock();
    expect(within(block).getByText('Atrasada · 5 dias')).toBeInTheDocument();
    expect(within(block).queryByRole('button', { name: /^Marcar pago/ })).not.toBeInTheDocument();

    await openMenuIfPresent(user, 'Ações da assinatura');
    SUBSCRIPTION_MUTATION_ITEMS.forEach((label) => {
      expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
    });
    await user.keyboard('{Escape}');

    await openMenuIfPresent(user, /^Ações da cobrança de/);
    PAYMENT_MENU_ITEMS.forEach((label) => {
      expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
    });
    expect(api.post).not.toHaveBeenCalled();
  });

  it('with { students: view, finance: edit } offers "Atribuir plano" in the metric card and in the block', async () => {
    actWith({ students: 'view', finance: 'edit' });
    await renderDetail();

    const block = await screen.findByRole('region', { name: 'Assinatura' });
    expect(await within(block).findByRole('button', { name: 'Atribuir plano' })).toBeInTheDocument();
    const metrics = screen.getByRole('region', { name: 'Aderência e relacionamento' });
    expect(within(metrics).getByRole('button', { name: 'Atribuir plano' })).toBeInTheDocument();
  });

  it('with { students: view, finance: edit } offers replace, cancel and the payment actions', async () => {
    const user = userEvent.setup();
    mockApi({ subscription: SUBSCRIPTION, payments: [OPEN_CHARGE] });
    actWith({ students: 'view', finance: 'edit' });
    await renderDetail();

    const block = await findLoadedSubscriptionBlock();
    expect(within(block).getByRole('button', { name: /^Marcar pago: cobrança de/ })).toBeInTheDocument();

    await user.click(within(block).getByRole('button', { name: 'Ações da assinatura' }));
    SUBSCRIPTION_MUTATION_ITEMS.forEach((label) => {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    });
    await user.keyboard('{Escape}');

    await user.click(within(block).getByRole('button', { name: /^Ações da cobrança de/ }));
    PAYMENT_MENU_ITEMS.forEach((label) => {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    });
  });

  it('on the own profile loads the block and offers every action', async () => {
    const user = userEvent.setup();
    mockApi({ subscription: SUBSCRIPTION, payments: [OPEN_CHARGE] });
    mockUseCollaboration.mockReturnValue(notActing());
    await renderDetail();

    const block = await findLoadedSubscriptionBlock();
    expect(within(block).getByRole('button', { name: /^Marcar pago: cobrança de/ })).toBeInTheDocument();
    await user.click(within(block).getByRole('button', { name: 'Ações da assinatura' }));
    expect(screen.getByRole('button', { name: 'Trocar plano' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancelar assinatura' })).toBeInTheDocument();
  });

  it('on the own profile offers "Atribuir plano" for a student without a plan', async () => {
    mockUseCollaboration.mockReturnValue(notActing());
    await renderDetail();

    const block = await screen.findByRole('region', { name: 'Assinatura' });
    expect(await within(block).findByRole('button', { name: 'Atribuir plano' })).toBeInTheDocument();
    const metrics = screen.getByRole('region', { name: 'Aderência e relacionamento' });
    expect(within(metrics).getByRole('button', { name: 'Atribuir plano' })).toBeInTheDocument();
  });
});

describe('Student detail — the feedback card follows the feedbacks area for a non-admin on the production hostname', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('DEV', false);
    globalThis.jsdom.reconfigure({ url: 'https://app.teufit.com.br/' });
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(useAiChat).mockReturnValue({ startConversation: vi.fn() });
    mockRoles(['TRAINER']);
    mockApi();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    globalThis.jsdom.reconfigure({ url: ORIGINAL_URL });
  });

  it('with { students: view, feedbacks: none } does not request the feedbacks and does not render the card', async () => {
    mockApi({ refuse: ['feedbacks'] });
    actWith({ students: 'view' });
    await renderDetail();

    expect(await screen.findByRole('heading', { name: 'Rotinas' })).toBeInTheDocument();
    expect(requestsTo(FEEDBACKS_PATH)).toEqual([]);
    expect(screen.queryByRole('region', { name: 'Feedback' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver feedbacks' })).not.toBeInTheDocument();
  });

  it('with { students: view, feedbacks: view } requests the feedbacks and renders the card', async () => {
    actWith({ students: 'view', feedbacks: 'view' });
    await renderDetail();

    const card = await screen.findByRole('region', { name: 'Feedback' });
    expect(within(card).getByRole('button', { name: 'Ver feedbacks' })).toBeInTheDocument();
    await waitFor(() => expect(requestsTo(FEEDBACKS_PATH).length).toBeGreaterThan(0));
  });

  it('on the own profile requests the feedbacks and renders the card', async () => {
    mockUseCollaboration.mockReturnValue(notActing());
    await renderDetail();

    expect(await screen.findByRole('region', { name: 'Feedback' })).toBeInTheDocument();
    await waitFor(() => expect(requestsTo(FEEDBACKS_PATH).length).toBeGreaterThan(0));
  });
});

describe('Student detail — the nutrition card belongs to the own profile only', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(useAiChat).mockReturnValue({ startConversation: vi.fn() });
    mockRoles(['TRAINER', 'NUTRITIONIST']);
    mockApi();
  });

  it('hides "Plano alimentar" while acting, even for a user with the nutritionist role, and never asks the nutrition status', async () => {
    actWith({ students: 'edit', anamneses: 'edit', feedbacks: 'edit', finance: 'edit' });
    await renderDetail();

    expect(await screen.findByRole('button', { name: /Nova rotina/ })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Plano alimentar' })).not.toBeInTheDocument();
    expect(requestsTo(NUTRITION_PATH)).toEqual([]);
  });

  it('shows "Plano alimentar" on the own profile of a nutritionist', async () => {
    mockUseCollaboration.mockReturnValue(notActing());
    await renderDetail();

    const card = await screen.findByRole('region', { name: 'Plano alimentar' });
    expect(await within(card).findByRole('button', { name: 'Convidar' })).toBeInTheDocument();
    expect(requestsTo(NUTRITION_PATH).length).toBeGreaterThan(0);
  });
});
