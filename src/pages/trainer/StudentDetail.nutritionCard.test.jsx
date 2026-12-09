import userEvent from '@testing-library/user-event';
import { act, renderWithRoute, screen, within } from '../../test/test-utils';
import StudentDetail from './StudentDetail';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useAiChat } from '../../contexts/AiChatContext';
import api from '../../api/axios';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../contexts/AiChatContext', () => ({ useAiChat: vi.fn() }));

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const mockDashboardBlock = { data: null, loading: false, error: null };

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

const STUDENT = { id: 'student-1', firstName: 'Aluno', lastName: 'Exemplo', email: 'aluno@example.com', lastWorkoutAt: null };
const STATUS_URL = '/nutritionist/patients/student-1/status';
const NONE_STATUS = { status: 'none', invite: null, plan: null };
const LINKED_STATUS = { status: 'linked', invite: null, plan: { id: 'plan-1', status: 'published', publishedAt: '2026-12-01T12:00:00.000Z', hasUnpublishedChanges: false } };

// Answers every request of the page by URL; the nutrition status answers `status`, or rejects when it is an Error
const mockApi = (status = NONE_STATUS) => {
  const routes = {
    '/trainer/students': [STUDENT],
    '/trainer/students/student-1': STUDENT,
    '/trainer/students/student-1/subscriptions/active': null,
    '/trainer/students/student-1/payments': { student: { id: 'student-1', name: 'Aluno Exemplo' }, summary: null, payments: [] },
  };
  api.get.mockImplementation((url) => {
    if (url === STATUS_URL) return status instanceof Error ? Promise.reject(status) : Promise.resolve({ data: status });
    return Promise.resolve({ data: url in routes ? routes[url] : [] });
  });
  api.post.mockResolvedValue({ data: { outcome: 'invited', invite: { id: 'inv-1', email: STUDENT.email, status: 'pending', canResend: true } } });
};

// Mocks an authenticated user with the given roles (hasRole is case-insensitive like the real one)
const mockRoles = (roles) => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'trainer-1', firstName: 'João', lastName: 'Lucas', roles },
    hasRole: (role) => roles.includes(role.toUpperCase()),
  });
};

// Renders the student page and lets the mocked requests settle inside act()
const renderDetail = async () => {
  const view = renderWithRoute(<StudentDetail />, {
    route: { pathname: '/trainer/students/student-1', state: { student: STUDENT } },
    path: '/trainer/students/:id',
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return view;
};

// The "Plano alimentar" card, or null when it is not shown
const nutritionCard = () => screen.queryByRole('region', { name: 'Plano alimentar' });

// Waits for the "Plano alimentar" card and returns it
const findNutritionCard = () => screen.findByRole('region', { name: 'Plano alimentar' });

// Whether the page asked the service for anything under /nutritionist
const askedNutritionist = () => api.get.mock.calls.some(([url]) => String(url).includes('/nutritionist'));

describe('StudentDetail: nutrition card for a trainer who is also a nutritionist', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(useAiChat).mockReturnValue({ startConversation: vi.fn() });
    mockApi();
  });

  it('hides the card from a trainer without the nutritionist role and never asks the nutrition status', async () => {
    mockRoles(['TRAINER']);
    await renderDetail();

    expect(screen.getByRole('heading', { level: 2, name: 'Diagnóstico e prescrição' })).toBeInTheDocument();
    expect(nutritionCard()).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Plano alimentar' })).not.toBeInTheDocument();
    expect(askedNutritionist()).toBe(false);
  });

  it('shows the card in the diagnosis section to a trainer with the nutritionist role and asks the status of the student', async () => {
    mockRoles(['TRAINER', 'NUTRITIONIST']);
    await renderDetail();

    const section = screen.getByRole('region', { name: 'Diagnóstico e prescrição' });
    const card = within(section).getByRole('region', { name: 'Plano alimentar' });
    expect(card).toHaveClass('section-card', 'cockpit-card');
    expect(api.get).toHaveBeenCalledWith(STATUS_URL);
    expect(await within(card).findByRole('button', { name: 'Convidar' })).toHaveClass('btn--primary');
  });

  it('invites the e-mail of the student shown on the page', async () => {
    const user = userEvent.setup();
    mockRoles(['TRAINER', 'NUTRITIONIST']);
    await renderDetail();

    await user.click(await within(await findNutritionCard()).findByRole('button', { name: 'Convidar' }));

    expect(api.post).toHaveBeenCalledWith('/nutritionist/patient-invites', { email: 'aluno@example.com' });
  });

  it('shows "Abrir plano" for a linked student', async () => {
    mockApi(LINKED_STATUS);
    mockRoles(['TRAINER', 'NUTRITIONIST']);
    await renderDetail();

    const card = await findNutritionCard();
    const button = await within(card).findByRole('button', { name: 'Abrir plano' });
    expect(button).toHaveClass('btn--primary');
    expect(within(card).getByText('Publicado')).toHaveClass('badge');
  });

  it('keeps the page up and shows a short error in the card when the status fails to load', async () => {
    mockApi(Object.assign(new Error('boom'), { userMessage: 'Erro interno do servidor.' }));
    mockRoles(['TRAINER', 'NUTRITIONIST']);
    await renderDetail();

    expect(screen.getByRole('heading', { level: 2, name: 'Diagnóstico e prescrição' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Feedback' })).toBeInTheDocument();
    expect(await within(await findNutritionCard()).findByText(/Não foi possível carregar/)).toBeInTheDocument();
  });
});
