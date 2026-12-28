import { act, renderWithRoute, screen } from '../../test/test-utils';
import StudentDetail from './StudentDetail';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useAiChat } from '../../contexts/AiChatContext';
import api from '../../api/axios';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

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

// Answers the page requests by URL; the student has no routine and no anamnesis yet.
const mockApi = () => {
  const routes = {
    '/trainer/students': [STUDENT],
    '/trainer/students/student-1': STUDENT,
    '/trainer/students/student-1/subscriptions/active': null,
    '/trainer/students/student-1/payments': { student: { id: 'student-1', name: 'Aluno Exemplo' }, summary: null, payments: [] },
  };
  api.get.mockImplementation((url) => Promise.resolve({ data: url in routes ? routes[url] : [] }));
};

// Acts inside a collaboration whose students and anamneses access are both `level`.
const actWithStudents = (level) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ students: level, anamneses: level }) })));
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

describe('Student detail while acting as a collaborator (criterion 25)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(useAiChat).mockReturnValue({ startConversation: vi.fn() });
    vi.mocked(useAuth).mockReturnValue({
      user: { id: 'collaborator-1', firstName: 'Bruno', lastName: 'Lima', roles: ['TRAINER'] },
      hasRole: (role) => role.toUpperCase() === 'TRAINER',
    });
    mockApi();
  });

  it('hides "Nova rotina" and "Vincular anamnese" with students: view', async () => {
    actWithStudents('view');
    await renderDetail();

    expect(screen.queryByRole('button', { name: /Nova rotina/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Vincular anamnese/ })).not.toBeInTheDocument();
  });

  it('shows them with students: edit', async () => {
    actWithStudents('edit');
    await renderDetail();

    expect(await screen.findByRole('button', { name: /Nova rotina/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Vincular anamnese/ })).toBeInTheDocument();
  });

  it('shows them on the own profile', async () => {
    mockUseCollaboration.mockReturnValue(notActing());
    await renderDetail();

    expect(await screen.findByRole('button', { name: /Nova rotina/ })).toBeInTheDocument();
  });
});
