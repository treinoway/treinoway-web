import { act, renderWithRoute, screen, waitFor } from '../../test/test-utils';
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

const STUDENT = { id: 'student-1', firstName: 'Aluno', lastName: 'Exemplo', email: 'aluno@example.com', lastWorkoutAt: null };
const STUDENT_ANAMNESES_PATH = /^\/trainer\/students\/student-1\/anamneses(\/|\?|$)/;

let showToast;

// Answers the page requests by URL; while acting without the anamneses area the service refuses the anamneses list with a 403.
const mockApi = ({ refuseAnamneses = false } = {}) => {
  const routes = {
    '/trainer/students': [STUDENT],
    '/trainer/students/student-1': STUDENT,
    '/trainer/students/student-1/subscriptions/active': null,
    '/trainer/students/student-1/payments': { student: { id: 'student-1', name: 'Aluno Exemplo' }, summary: null, payments: [] },
  };
  api.get.mockImplementation((url) => {
    if (refuseAnamneses && STUDENT_ANAMNESES_PATH.test(String(url))) {
      return Promise.reject(apiError(403, 'collaborator.permissionDenied', 'Você não tem acesso a esta área.', { area: 'anamneses', required: 'view' }));
    }
    return Promise.resolve({ data: url in routes ? routes[url] : [] });
  });
};

// GETs of the student's anamneses list.
const anamnesesRequests = () => api.get.mock.calls.filter(([url]) => STUDENT_ANAMNESES_PATH.test(String(url)));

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

// Error toasts shown so far.
const errorToasts = () => showToast.mock.calls.filter(([, type]) => type === 'error');

describe('Student detail — anamneses follow the anamneses area while acting', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(useAiChat).mockReturnValue({ startConversation: vi.fn() });
    vi.mocked(useAuth).mockReturnValue({
      user: { id: 'collaborator-1', firstName: 'Bruno', lastName: 'Lima', roles: ['TRAINER'] },
      hasRole: (role) => role.toUpperCase() === 'TRAINER',
    });
    mockApi();
  });

  it('with { students: edit, anamneses: none } does not request the anamneses, shows no error and offers no "Vincular anamnese"', async () => {
    mockApi({ refuseAnamneses: true });
    actWith({ students: 'edit' });
    await renderDetail();

    expect(await screen.findByRole('button', { name: /Nova rotina/ })).toBeInTheDocument();
    expect(anamnesesRequests()).toHaveLength(0);
    expect(errorToasts()).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /Vincular anamnese/ })).not.toBeInTheDocument();
  });

  it('with { students: view, anamneses: edit } loads the anamneses card and offers "Vincular anamnese"', async () => {
    actWith({ students: 'view', anamneses: 'edit' });
    await renderDetail();

    await waitFor(() => expect(anamnesesRequests().length).toBeGreaterThan(0));
    expect(await screen.findByRole('button', { name: /Vincular anamnese/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nova rotina/ })).not.toBeInTheDocument();
  });

  it('with { students: edit, anamneses: view } loads the anamneses card but offers no "Vincular anamnese"', async () => {
    actWith({ students: 'edit', anamneses: 'view' });
    await renderDetail();

    await waitFor(() => expect(anamnesesRequests().length).toBeGreaterThan(0));
    expect(screen.getByRole('heading', { name: 'Anamneses' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Vincular anamnese/ })).not.toBeInTheDocument();
  });

  it('on the own profile loads the anamneses and offers "Vincular anamnese"', async () => {
    mockUseCollaboration.mockReturnValue(notActing());
    await renderDetail();

    await waitFor(() => expect(anamnesesRequests().length).toBeGreaterThan(0));
    expect(await screen.findByRole('button', { name: /Vincular anamnese/ })).toBeInTheDocument();
  });
});
