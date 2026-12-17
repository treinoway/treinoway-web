import userEvent from '@testing-library/user-event';
import { act, renderWithRoute, screen, waitFor, within } from '../../test/test-utils';
import StudentDetail from './StudentDetail';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useAiChat } from '../../contexts/AiChatContext';
import api from '../../api/axios';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';
import { buildAnamnesisLink, linkResponses } from '../../test/anamnesisLinkFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());
// Mock of react-router's navigate, to see where "Preencher com o aluno" leads.
const mockNavigate = vi.hoisted(() => vi.fn());
// Idle block of the mocked student dashboard.
const mockDashboardBlock = vi.hoisted(() => ({ data: null, loading: false, error: null }));

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => mockNavigate,
}));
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
const PENDING_LINK = buildAnamnesisLink({ id: 'anamnesis-pending', title: 'Avaliação postural', response: null, canFill: true });
const AWAITING_LINK = buildAnamnesisLink({ id: 'anamnesis-awaiting', title: 'Histórico de saúde', response: linkResponses.awaitingByTrainer, canFill: true });
const FILL_LABEL = 'Preencher com o aluno';
const PENDING_FILL_PATH = '/trainer/students/student-1/anamneses/anamnesis-pending/fill';

let showToast;

// Answers the page requests by URL; the student's anamneses list has one pending and one awaiting-confirmation link.
const mockApi = () => {
  const routes = {
    '/trainer/students': [STUDENT],
    '/trainer/students/student-1': STUDENT,
    '/trainer/students/student-1/anamneses': [PENDING_LINK, AWAITING_LINK],
    '/trainer/students/student-1/subscriptions/active': null,
    '/trainer/students/student-1/payments': { student: { id: 'student-1', name: 'Aluno Exemplo' }, summary: null, payments: [] },
  };
  api.get.mockImplementation((url) => Promise.resolve({ data: url in routes ? routes[url] : [] }));
};

// Acts inside a collaboration with the given area levels.
const actWith = (levels) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions(levels) })));
};

// Renders the student page, lets the requests settle and returns the anamneses card once its rows are shown.
const renderAnamnesesCard = async () => {
  renderWithRoute(<StudentDetail />, {
    route: { pathname: '/trainer/students/student-1', state: { student: STUDENT } },
    path: '/trainer/students/:id',
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const heading = await screen.findByRole('heading', { level: 3, name: 'Anamneses' });
  const card = heading.closest('section');
  await within(card).findByText('Avaliação postural');
  return card;
};

// The anamneses card row (list item) holding `title`.
const rowOf = (card, title) => within(card).getByText(title).closest('li');

describe('Student detail — "Preencher com o aluno" follows the anamneses edit level while acting', () => {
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

  it('with { students: edit, anamneses: view } shows the rows but offers no "Preencher com o aluno"', async () => {
    actWith({ students: 'edit', anamneses: 'view' });
    const card = await renderAnamnesesCard();

    expect(within(card).getByText('Histórico de saúde')).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: FILL_LABEL })).not.toBeInTheDocument();
    expect(within(rowOf(card, 'Avaliação postural')).queryByRole('button')).not.toBeInTheDocument();
  });

  it('with { students: edit, anamneses: view } leaves "Ver respostas" as the single direct action of an awaiting row', async () => {
    const user = userEvent.setup();
    actWith({ students: 'edit', anamneses: 'view' });
    const card = await renderAnamnesesCard();

    const awaitingRow = rowOf(card, 'Histórico de saúde');
    expect(within(awaitingRow).queryByRole('button', { name: 'Opções da anamnese Histórico de saúde' })).not.toBeInTheDocument();
    await user.click(within(awaitingRow).getByRole('button', { name: 'Ver respostas' }));

    expect(mockNavigate).toHaveBeenCalledWith('/trainer/students/student-1/anamneses/anamnesis-awaiting/response');
    expect(screen.queryByRole('button', { name: FILL_LABEL })).not.toBeInTheDocument();
  });

  it('with { students: view, anamneses: edit } offers "Preencher com o aluno" and opens the fill page', async () => {
    const user = userEvent.setup();
    actWith({ students: 'view', anamneses: 'edit' });
    const card = await renderAnamnesesCard();

    await user.click(within(rowOf(card, 'Avaliação postural')).getByRole('button', { name: FILL_LABEL }));

    expect(mockNavigate).toHaveBeenCalledWith(PENDING_FILL_PATH);
  });

  it('with { students: view, anamneses: edit } keeps "Preencher com o aluno" in the row menu of an awaiting row', async () => {
    const user = userEvent.setup();
    actWith({ students: 'view', anamneses: 'edit' });
    const card = await renderAnamnesesCard();

    await user.click(within(rowOf(card, 'Histórico de saúde')).getByRole('button', { name: 'Opções da anamnese Histórico de saúde' }));

    expect(screen.getByRole('button', { name: 'Ver respostas' })).toBeInTheDocument();
    const menuFillItems = screen.getAllByRole('button', { name: FILL_LABEL }).filter((button) => !card.contains(button));
    expect(menuFillItems).toHaveLength(1);
    await user.click(menuFillItems[0]);

    expect(mockNavigate).toHaveBeenCalledWith('/trainer/students/student-1/anamneses/anamnesis-awaiting/fill');
  });

  it('on the own profile offers "Preencher com o aluno"', async () => {
    const user = userEvent.setup();
    mockUseCollaboration.mockReturnValue(notActing());
    const card = await renderAnamnesesCard();

    await user.click(within(rowOf(card, 'Avaliação postural')).getByRole('button', { name: FILL_LABEL }));

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith(PENDING_FILL_PATH));
  });
});
