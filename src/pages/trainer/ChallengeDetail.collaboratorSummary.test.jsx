import userEvent from '@testing-library/user-event';
import { renderWithRoute, screen, waitFor, within } from '../../test/test-utils';
import ChallengeDetail from './ChallengeDetail';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../api/axios';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const SUMMARY_DIALOG = 'Campeonato Verão Semanal encerrado';
const CONGRATULATE_ANA = 'Parabenizar Ana L. pelo selo Campeonato 100%';
const CONGRATULATE_ALL = 'Parabenizar 1 aluno';

const closedChallenge = {
  id: 'w-1',
  name: 'Verão Semanal',
  startDate: '2026-11-02',
  endDate: '2026-11-29',
  status: 'completed',
  format: 'weeks',
  weeks: 4,
  currentWeek: null,
  minPodiumWeeks: 2,
  description: 'Prêmio: camiseta',
  visibility: 'full',
  ownerType: 'trainer',
  participantMode: 'all',
  filterCriteria: null,
  cancelledAt: null,
  closeRequestedAt: null,
  closedAt: '2026-11-30T00:00:00.000Z',
  participantCount: 2,
  ptsWorkoutCompleted: 10,
  ptsStreak7Days: 50,
  ptsStreak30Days: 250,
  ptsDailyCheckin: 2,
  ptsEvolutionRecord: 15,
  ptsWorkoutFeedback: 5,
  dailyPointsCap: null,
  weights: { workouts: 30, diet: 30, cardio: 15, feedback: 15, hydration: 10 },
  activePillars: ['workouts', 'cardio', 'feedback', 'hydration'],
  createdAt: '2026-10-01T00:00:00Z',
  updatedAt: null,
};

const closedConsistency = {
  challenge: closedChallenge,
  status: 'completed',
  currentWeek: null,
  closesAt: null,
  rows: [
    { studentId: 's1', name: 'Ana Lima', displayName: 'Ana L.', initials: 'AL', position: 1, eligible: true, faixa: 'constant', average: 95, validWeeks: 4, weeks100: 4, streak: 3, currentWeekScore: 80, weekStatus: 'valid', entering: null, weeksMissing: 0 },
  ],
  entering: [],
  summary: { classified: 1, entering: 0, leaderAverage: 95, leaderLead: null, championshipAverage: 95 },
  privacyCounts: { name: 1, anonymous: 0, pending: 1 },
};

// Summary of the closed weekly championship: Ana at 100% not congratulated yet, Bruno with Sequência 4 already congratulated
const closedSummary = (overrides = {}) => ({
  challengeId: 'w-1',
  name: 'Verão Semanal',
  startDate: '2026-11-02',
  endDate: '2026-11-29',
  weeks: 4,
  closedAt: '2026-11-30T00:00:00.000Z',
  seenAt: null,
  rankedCount: 2,
  average: 90,
  beforeAverage: 80,
  fullCount: 1,
  biggestEvolution: null,
  full: [{ badgeId: 'b1', studentId: 's1', displayName: 'Ana L.', initials: 'AL', type: 'championship_100', level: null, detail: null, position: 1, tied: false, streak: 3, congratulatedAt: null }],
  others: [{ badgeId: 'b2', studentId: 's2', displayName: 'Bruno M.', initials: 'BM', type: 'streak', level: 4, detail: null, position: 2, tied: false, streak: 4, congratulatedAt: '2026-11-30T10:00:00.000Z' }],
  pendingCount: 1,
  ...overrides,
});

// GET and POST responses of the closed weekly championship page with its summary
const mockClosedApi = (summary = closedSummary()) => {
  api.get.mockImplementation((url) => {
    if (url === '/trainer/challenges/w-1') return Promise.resolve({ data: closedChallenge });
    if (url === '/trainer/challenges/w-1/consistency') return Promise.resolve({ data: closedConsistency });
    if (url === '/trainer/challenges/w-1/summary') return Promise.resolve({ data: summary });
    if (url === '/trainer/challenges/w-1/participants') return Promise.resolve({ data: [] });
    if (url === '/trainer/challenges/w-1/ranking') return Promise.resolve({ data: [] });
    if (url === '/trainer/consistency-ranking/config') return Promise.resolve({ data: { timeZone: 'America/Sao_Paulo', minPodiumWeeks: 2 } });
    if (url === '/trainer/students') return Promise.resolve({ data: [] });
    return Promise.reject(new Error(`unexpected ${url}`));
  });
  api.post.mockImplementation((url) => {
    if (url === '/trainer/challenges/w-1/summary/seen') return Promise.resolve({ data: { seenAt: '2026-11-30T12:00:00.000Z' } });
    if (url === '/trainer/challenges/w-1/congratulations') return Promise.resolve({ data: { congratulatedStudentIds: ['s1'], failedStudentIds: [] } });
    return Promise.reject(new Error(`unexpected ${url}`));
  });
};

// Acts inside a collaboration whose challenges access is `level`.
const actWithChallenges = (level) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ challenges: level }) })));
};

// Whether the API received a POST to the given URL
const posted = (url) => api.post.mock.calls.some(([calledUrl]) => calledUrl === url);

// Renders the closed weekly championship page and waits for the summary that opens on the first visit
const renderAndOpenSummary = async () => {
  renderWithRoute(<ChallengeDetail />, { route: '/trainer/challenges/w-1', path: '/trainer/challenges/:id' });
  return screen.findByRole('dialog', { name: SUMMARY_DIALOG });
};

describe('ChallengeDetail championship summary while acting as a collaborator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(useAuth).mockReturnValue({ hasRole: () => false });
    mockUseCollaboration.mockReturnValue(notActing());
    mockClosedApi();
  });

  it('opens the summary with standings and seals but no congratulate actions with challenges: view', async () => {
    actWithChallenges('view');
    const dialog = await renderAndOpenSummary();

    expect(within(dialog).getByRole('list', { name: 'Fecharam todas as semanas a 100%' })).toHaveTextContent('Ana L.');
    expect(within(dialog).getByRole('list', { name: 'Outros selos' })).toHaveTextContent('Bruno M.');
    expect(within(dialog).getByText('Sequência 4')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Ver classificação completa' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: CONGRATULATE_ANA })).not.toBeInTheDocument();
    expect(within(dialog).queryAllByRole('button', { name: /^Parabenizar/ })).toHaveLength(0);
    expect(within(dialog).queryByRole('button', { name: CONGRATULATE_ALL })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Todos parabenizados' })).not.toBeInTheDocument();
    await waitFor(() => expect(posted('/trainer/challenges/w-1/summary/seen')).toBe(true));
    expect(posted('/trainer/challenges/w-1/congratulations')).toBe(false);
  });

  it('reopens the summary from Ver resumo without congratulate actions with challenges: view', async () => {
    const user = userEvent.setup();
    actWithChallenges('view');
    mockClosedApi(closedSummary({ seenAt: '2026-11-30T12:00:00.000Z' }));
    renderWithRoute(<ChallengeDetail />, { route: '/trainer/challenges/w-1', path: '/trainer/challenges/:id' });

    await user.click(await screen.findByRole('button', { name: 'Ver resumo' }));

    const dialog = await screen.findByRole('dialog', { name: SUMMARY_DIALOG });
    expect(within(dialog).getByRole('list', { name: 'Fecharam todas as semanas a 100%' })).toHaveTextContent('Ana L.');
    expect(within(dialog).queryAllByRole('button', { name: /^Parabenizar/ })).toHaveLength(0);
  });

  it('offers Parabenizar per seal and for everyone with challenges: edit', async () => {
    const user = userEvent.setup();
    actWithChallenges('edit');
    const dialog = await renderAndOpenSummary();

    expect(within(dialog).getByRole('button', { name: CONGRATULATE_ALL })).toBeEnabled();
    await user.click(within(dialog).getByRole('button', { name: CONGRATULATE_ANA }));

    expect(api.post).toHaveBeenCalledWith('/trainer/challenges/w-1/congratulations', { badgeIds: ['b1'] });
  });

  it('offers Parabenizar per seal and for everyone on the own profile', async () => {
    const user = userEvent.setup();
    const dialog = await renderAndOpenSummary();

    expect(within(dialog).getByRole('button', { name: CONGRATULATE_ANA })).toBeEnabled();
    await user.click(within(dialog).getByRole('button', { name: CONGRATULATE_ALL }));

    expect(api.post).toHaveBeenCalledWith('/trainer/challenges/w-1/congratulations', { all: true });
  });
});
