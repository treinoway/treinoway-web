import userEvent from '@testing-library/user-event';
import { act, renderWithRoute, screen, waitFor, within } from '../../test/test-utils';
import StudentDetail from './StudentDetail';
import { UiVersionProvider } from '../../contexts/UiVersionContext';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useAiChat } from '../../contexts/AiChatContext';
import api from '../../api/axios';
import { buildAnamnesisLink, linkResponses } from '../../test/anamnesisLinkFixtures';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

const mockNavigate = vi.fn();
// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());
// Mock of useStudentDashboard; also records the period the page asks for.
const mockUseStudentDashboard = vi.hoisted(() => vi.fn());

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});
vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../contexts/AiChatContext', () => ({ useAiChat: vi.fn() }));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));
vi.mock('../../hooks/useStudentDashboard', () => ({ default: mockUseStudentDashboard }));

const STORAGE_KEY = 'treinoway:uiVersion';
const DESKTOP = 1440;
const PHONE = 375;
const ASK_IARNOLD = 'Perguntar ao iArnold';
const METRICS = 'Aderência e relacionamento';
const LATEST_NOTE = /^Última (observação|nota) do aluno$/;
const NEW_ROUTINE = /^(Nova|Criar) rotina$/;

const STUDENT = {
  id: 'student-1', firstName: 'Aluno', lastName: 'Exemplo', email: 'aluno@example.com', phone: '+5511900000000', lastWorkoutAt: null,
};
const PROTOCOLS = [
  { id: 'proto-1', name: 'Rotina Ativa', status: 'active', startDate: '2026-01-01', expirationDate: '2026-03-31' },
  { id: 'proto-2', name: 'Rotina Antiga', status: 'archived', startDate: '2025-07-01', expirationDate: '2025-09-30' },
];
const SUBSCRIPTION = { id: 'sub-1', planId: 'plan-1', recurrence: 'quarterly', startDate: '2026-01-01' };
const PLANS = [{ id: 'plan-1', name: 'Plano trimestral', isArchived: false }];

// Builds an open charge of the active subscription.
const buildCharge = (overrides) => ({
  subscriptionId: 'sub-1', cycleStartDate: '2026-09-01', cycleEndDate: '2026-11-30', dueDate: '2026-09-01', amount: '99.90',
  status: 'pending', effectiveStatus: 'overdue', daysOverdue: 5, paidAt: null, voidedAt: null, notes: null,
  subscriptionStatus: 'active', plan: { id: 'plan-1', name: 'Plano trimestral', recurrence: 'quarterly' }, ...overrides,
});
const OVERDUE = buildCharge({ id: 'pay-late' });
const PENDING = buildCharge({ id: 'pay-next', dueDate: '2026-12-01', effectiveStatus: 'pending', daysOverdue: 0 });

const YESTERDAY = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

// Builds one answered block of the student dashboard.
const block = (data = null, overrides = {}) => ({ data, loading: false, error: null, ...overrides });

// Builds a dashboard with adherence, sessions, progression and daily volume.
const fullDashboard = (overrides = {}) => ({
  summary: block({ adherence: 75, adherenceCompleted: 6, adherenceExpected: 8, previousAdherence: null }),
  recentSessions: block({ data: [
    { id: 'sess-1', trainingName: 'Upper', status: 'completed', startedAt: '2026-05-10T13:00:00Z', noteText: 'Semana corrida' },
  ] }),
  progression: block({ data: [{
    exerciseId: 'ex-1', exerciseName: 'Supino', hasLoad: true, trainingId: 'tr-1', trainingName: 'Upper',
    sessionCount: 3, latest: { maxLoad: 40 }, trend: { maxLoadDelta: 5, maxLoadDeltaPct: 14.29 }, loadHistory: [40, 35],
  }] }),
  dailyActivity: block({ data: [{ date: YESTERDAY, status: 'completed', volumeKg: 1200, completedSets: 6, totalSets: 6 }] }),
  studentNotFound: false,
  retryBlock: vi.fn(),
  ...overrides,
});

// Stubs matchMedia so min-width and max-width queries answer for the given viewport width.
const stubViewport = (width) => {
  vi.stubGlobal('matchMedia', vi.fn((query) => {
    const min = /min-width:\s*([\d.]+)px/.exec(query)?.[1];
    const max = /max-width:\s*([\d.]+)px/.exec(query)?.[1];
    const matches = Boolean(min || max) && (!min || width >= Number(min)) && (!max || width <= Number(max));
    return {
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    };
  }));
};

// Answers the page requests by URL.
const mockApi = ({ student = STUDENT, subscription = SUBSCRIPTION, payments = [OVERDUE] } = {}) => {
  const routes = {
    '/trainer/students/student-1': student,
    '/trainer/protocols': PROTOCOLS,
    '/trainer/students/student-1/anamneses': [
      buildAnamnesisLink({ id: 'anam-1', title: 'Anamnese de Saúde', response: linkResponses.submitted, canFill: true }),
    ],
    '/professional/students/student-1/subscriptions/active': subscription,
    '/professional/students/student-1/payments': { student: { id: 'student-1', name: 'Aluno Exemplo' }, summary: null, payments },
    '/professional/subscription-plans': PLANS,
    '/nutritionist/patients/student-1/status': { status: 'none', invite: null, plan: null },
  };
  api.get.mockImplementation((url) => Promise.resolve({ data: url in routes ? routes[url] : [] }));
};

// Signs in a professional with the given roles and iArnold quota (null is unlimited, 0 has no AI).
const signIn = ({ roles = ['TRAINER'], aiActionsPerStudent = null } = {}) => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'trainer-1', firstName: 'João', lastName: 'Lucas', roles, platformPlan: { limits: { aiActionsPerStudent } } },
    hasRole: (role) => roles.includes(role.toUpperCase()),
  });
};

// Acts as a collaborator with the given level per area.
const actWith = (levels) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions(levels) })));
};

// Renders the page with the stored look and lets the mocked requests settle.
const renderPage = async (student = STUDENT) => {
  const view = renderWithRoute(<UiVersionProvider><StudentDetail /></UiVersionProvider>, {
    route: { pathname: '/trainer/students/student-1', state: { student } },
    path: '/trainer/students/:id',
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return view;
};

// Returns the metrics region once it has its figures.
const findMetrics = async () => {
  const region = await screen.findByRole('region', { name: METRICS });
  await within(region).findByText('75%');
  return region;
};

// Renders the next look and proves it is the one on screen: the adherence figure comes with its stroke meter.
const renderNext = async (student) => {
  localStorage.setItem(STORAGE_KEY, 'next');
  const view = await renderPage(student);
  expect((await findMetrics()).querySelectorAll('.stroke-meter')).toHaveLength(1);
  return view;
};

// Whether `first` comes before `second` in the document.
const isBefore = (first, second) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('StudentDetail in the next look', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockReset();
    api.post.mockReset();
    localStorage.clear();
    stubViewport(DESKTOP);
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(useAiChat).mockReturnValue({ startConversation: vi.fn().mockResolvedValue(undefined) });
    mockUseCollaboration.mockReturnValue(notActing());
    mockUseStudentDashboard.mockReturnValue(fullDashboard());
    signIn();
    mockApi();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    delete document.documentElement.dataset.ui;
  });

  it('keeps the whole header: way back, name, e-mail, phone, routine, plan and trainer in charge', async () => {
    const user = userEvent.setup();
    await renderNext();

    expect(screen.getByRole('heading', { level: 1, name: 'Aluno Exemplo' })).toBeInTheDocument();
    expect(screen.getByText(/aluno@example\.com/)).toBeInTheDocument();
    expect(screen.getByText(/\(11\) 90000-0000/)).toBeInTheDocument();
    expect(screen.getAllByText(/Rotina Ativa/).length).toBeGreaterThan(1);
    expect(screen.getAllByText(/Plano trimestral/).length).toBeGreaterThan(1);
    expect(screen.getByText(/Treinador responsável/)).toBeInTheDocument();
    expect(screen.getByText(/João Lucas/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Voltar para alunos' }));
    expect(mockNavigate).toHaveBeenCalledWith('/trainer/students');
  });

  it('offers WhatsApp as the conversion link when the student has a phone', async () => {
    await renderNext();

    const link = screen.getByRole('link', { name: 'Abrir no WhatsApp' });
    expect(link).toHaveClass('btn--conversion');
    expect(link).toHaveAttribute('href', expect.stringContaining('5511900000000'));
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });

  it('has no WhatsApp link without a phone and says so', async () => {
    const student = { ...STUDENT, phone: null };
    mockApi({ student });
    await renderNext(student);

    expect(screen.queryByRole('link', { name: /whatsapp/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Sem telefone/)).toBeInTheDocument();
  });

  it.each([
    ['in the header at 1440px', DESKTOP],
    ['in the header at 768px', 768],
    ['on phones', PHONE],
  ])('offers "Perguntar ao iArnold" exactly once %s, and it asks about this student', async (_name, width) => {
    const user = userEvent.setup();
    const startConversation = vi.fn().mockResolvedValue(undefined);
    vi.mocked(useAiChat).mockReturnValue({ startConversation });
    stubViewport(width);
    await renderNext();

    expect(screen.getAllByRole('button', { name: ASK_IARNOLD })).toHaveLength(1);
    const ask = screen.getByRole('button', { name: ASK_IARNOLD });
    if (width >= 768) expect(isBefore(ask, screen.getByRole('region', { name: METRICS }))).toBe(true);
    await user.click(ask);

    expect(mockNavigate).toHaveBeenCalledWith('/trainer/ai-assistant');
    expect(startConversation).toHaveBeenCalledTimes(1);
    expect(startConversation).toHaveBeenCalledWith(expect.stringContaining('Aluno Exemplo'), { studentId: 'student-1' });
  });

  it.each([['desktop', DESKTOP], ['phone', PHONE]])('hides "Perguntar ao iArnold" on %s when the plan has no AI', async (_name, width) => {
    stubViewport(width);
    signIn({ aiActionsPerStudent: 0 });
    await renderNext();

    expect(screen.queryByRole('button', { name: ASK_IARNOLD })).not.toBeInTheDocument();
  });

  it('shows the three metrics, with one stroke per planned workout in the adherence meter', async () => {
    await renderNext();

    const metrics = await findMetrics();
    expect(within(metrics).getByText(/^Aderência( do mês)?$/)).toBeInTheDocument();
    expect(metrics).toHaveTextContent(/6(\/| de )8 treinos/);
    expect(metrics.querySelectorAll('.stroke-meter__stroke')).toHaveLength(8);
    expect(metrics.querySelectorAll('.stroke-meter__stroke--on')).toHaveLength(6);
    expect(metrics).toHaveTextContent(/Venceu há/);
    expect(metrics).toHaveTextContent(/5 dias/);
    expect(within(metrics).getByText('Nunca')).toBeInTheDocument();
  });

  it('keeps every section of the page', async () => {
    signIn({ roles: ['TRAINER', 'NUTRITIONIST'] });
    await renderNext();

    const names = [
      'Assinatura', 'Rotinas', 'Anamneses', 'Feedback', 'Plano alimentar', /^Volume por (sessão|treino)/,
      LATEST_NOTE, /^Sessões recentes/, /^Progressão de carga/,
    ];
    names.forEach((name) => expect(screen.getAllByRole('region', { name })).toHaveLength(1));
    expect(screen.getByRole('group', { name: 'Volume por sessão' })).toBeInTheDocument();
    expect(screen.getByText(/Semana corrida/)).toBeInTheDocument();
    const nutrition = screen.getByRole('region', { name: 'Plano alimentar' });
    expect(await within(nutrition).findByRole('button', { name: 'Convidar' })).toBeEnabled();
  });

  it('keeps the actions of the routines, anamneses and feedback sections', async () => {
    const user = userEvent.setup();
    await renderNext();

    const clickAndExpect = async (name, path) => {
      await user.click(screen.getByRole('button', { name }));
      expect(mockNavigate).toHaveBeenLastCalledWith(path);
    };
    await clickAndExpect('Abrir rotina Rotina Ativa', '/trainer/protocols/proto-1');
    await clickAndExpect('Ver todas as rotinas', '/trainer/students/student-1/protocols');
    await clickAndExpect('1 rotina arquivada', '/trainer/students/student-1/protocols');
    await clickAndExpect(NEW_ROUTINE, '/trainer/protocols/new?studentId=student-1');
    await clickAndExpect('Ver todas as 1 anamneses', '/trainer/students/student-1/anamneses');
    await user.click(screen.getByRole('button', { name: 'Opções da anamnese Anamnese de Saúde' }));
    await clickAndExpect('Ver respostas', '/trainer/students/student-1/anamneses/anam-1/response');
    await user.click(within(screen.getByRole('region', { name: 'Feedback' })).getByRole('button'));
    expect(mockNavigate).toHaveBeenLastCalledWith(expect.stringMatching(/student-1.*feedback|feedback.*student-1/));
    await user.click(screen.getByRole('button', { name: 'Vincular anamnese' }));
    expect(await screen.findByRole('dialog', { name: 'Vincular anamnese' })).toBeInTheDocument();
  });

  it('opens sessions and exercise progression from their rows', async () => {
    const user = userEvent.setup();
    await renderNext();

    await user.click(screen.getByRole('button', { name: /^Abrir sessão Upper/ }));
    expect(mockNavigate).toHaveBeenLastCalledWith('/trainer/students/student-1/sessions/sess-1');
    await user.click(screen.getByRole('button', { name: 'Ver todas as sessões' }));
    expect(mockNavigate).toHaveBeenLastCalledWith(expect.stringMatching(/^\/trainer\/students\/student-1\/sessions\?from=.+&to=.+/));
    await user.click(screen.getByRole('link', { name: /supino/i }));
    expect(mockNavigate).toHaveBeenLastCalledWith(expect.stringMatching(/^\/trainer\/students\/student-1\/exercises\/ex-1\/progression\?from=/));
  });

  it('marks the overdue charge paid with the primary button and keeps the other open charge', async () => {
    const user = userEvent.setup();
    api.post.mockResolvedValue({ data: {} });
    mockApi({ payments: [OVERDUE, PENDING] });
    await renderNext();

    const subscription = screen.getByRole('region', { name: 'Assinatura' });
    const markOverdue = within(subscription).getByRole('button', { name: /^Marcar pago: cobrança de (01\/09|1 set)/ });
    const markPending = within(subscription).getByRole('button', { name: /^Marcar pago: cobrança de (01\/12|1 dez)/ });
    expect(markOverdue).toHaveClass('btn--primary');
    expect(markPending).not.toHaveClass('btn--primary');
    expect(subscription).toHaveTextContent(/99,90/);
    expect(within(subscription).getAllByRole('button', { name: /^Ações da cobrança de/ })).toHaveLength(2);

    await user.click(markOverdue);
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith('/professional/payments/pay-late/mark-paid', {});
  });

  it('keeps the subscription menu, and cancelling asks first', async () => {
    const user = userEvent.setup();
    await renderNext();

    await user.click(screen.getByRole('button', { name: 'Ações da assinatura' }));
    expect(screen.getByRole('button', { name: 'Trocar plano' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver histórico' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancelar assinatura' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Voltar' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('offers no change to a collaborator who can only view', async () => {
    actWith({ students: 'view', anamneses: 'view', feedbacks: 'view', finance: 'view' });
    await renderNext();

    const subscription = screen.getByRole('region', { name: 'Assinatura' });
    expect(subscription).toHaveTextContent(/99,90/);
    expect(within(subscription).getByRole('button', { name: 'Ver histórico' })).toBeInTheDocument();
    [/^Marcar pago/, /^Ações da/, NEW_ROUTINE, 'Vincular anamnese', 'Preencher com o aluno', ASK_IARNOLD].forEach((name) => {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    });
  });

  it('hides finance, anamneses and feedback from a collaborator without those areas, and requests nothing about them', async () => {
    actWith({ students: 'edit' });
    await renderNext();

    ['Assinatura', 'Anamneses', 'Feedback'].forEach((name) => {
      expect(screen.queryByRole('region', { name })).not.toBeInTheDocument();
    });
    expect(screen.queryByText(/Venceu há|Sem plano|Plano trimestral/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: NEW_ROUTINE })).toBeInTheDocument();
    const urls = api.get.mock.calls.map(([url]) => url);
    expect(urls.filter((url) => /^\/professional|\/anamneses$|feedback/.test(url))).toEqual([]);
  });

  it('changes the period from the chart button and reloads the dashboard with it', async () => {
    const user = userEvent.setup();
    await renderNext();

    await user.click(screen.getByRole('button', { name: 'Alterar período. Atual: Últimos 30 dias' }));
    const dialog = screen.getByRole('dialog', { name: 'Período' });
    await user.click(within(dialog).getByRole('radio', { name: 'Últimos 90 dias' }));
    await user.click(within(dialog).getByRole('button', { name: 'Aplicar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Alterar período. Atual: Últimos 90 dias' })).toBeInTheDocument();
    await waitFor(() => expect(mockUseStudentDashboard).toHaveBeenLastCalledWith(
      'student-1', expect.objectContaining({ presetKey: 'last-90-days' }),
    ));
  });

  it('shows only the not-found state for an unknown student', async () => {
    const user = userEvent.setup();
    localStorage.setItem(STORAGE_KEY, 'next');
    mockUseStudentDashboard.mockReturnValue(fullDashboard({ studentNotFound: true }));
    await renderPage();

    expect(screen.getByRole('heading', { name: 'Aluno não encontrado' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: METRICS })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: ASK_IARNOLD })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Voltar para alunos' }));
    expect(mockNavigate).toHaveBeenCalledWith('/trainer/students');
  });

  it('stays as today without the choice: no meter, support WhatsApp button and iArnold after the content', async () => {
    const { container } = await renderPage();

    const metrics = await findMetrics();
    expect(container.querySelector('.stroke-meter')).toBeNull();
    expect(screen.getByRole('link', { name: 'Abrir no WhatsApp' })).toHaveClass('btn--secondary');
    expect(screen.getByRole('heading', { level: 2, name: 'Diagnóstico e prescrição' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Treino no período' })).toBeInTheDocument();
    expect(isBefore(metrics, screen.getByRole('button', { name: ASK_IARNOLD }))).toBe(true);
  });
});
