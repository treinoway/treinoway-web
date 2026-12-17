import { screen } from '@testing-library/react';
import { renderWithRouter } from '../../test/test-utils';
import Challenges from './Challenges';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../api/axios';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../../hooks/useConsistencyRankingAccess', () => ({ default: vi.fn(() => true) }));
vi.mock('../../components/CreateChampionshipModal', () => ({ default: () => null }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const CHALLENGE = {
  id: 'ch-1',
  name: 'Verao 2026',
  startDate: '2026-01-01',
  endDate: '2026-12-31',
  status: 'active',
  participantCount: 10,
  participantMode: 'all',
  filterCriteria: null,
  cancelledAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: null,
};

// Acts inside a collaboration whose challenges access is `level`.
const actWithChallenges = (level) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ challenges: level }) })));
};

// Renders Desafios and waits for the championship card.
const renderPage = async () => {
  renderWithRouter(<Challenges />, { route: '/trainer/challenges' });
  await screen.findByText(CHALLENGE.name);
};

describe('Desafios while acting as a collaborator (criterion 25)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(useAuth).mockReturnValue({ hasRole: () => false });
    api.get.mockImplementation((url) => Promise.resolve(String(url).startsWith('/trainer/challenges')
      ? { data: [CHALLENGE] }
      : { data: null }));
  });

  it('hides "Novo campeonato" with challenges: view', async () => {
    actWithChallenges('view');
    await renderPage();

    expect(screen.queryByRole('button', { name: /Novo campeonato/ })).not.toBeInTheDocument();
  });

  it('shows "Novo campeonato" with challenges: edit', async () => {
    actWithChallenges('edit');
    await renderPage();

    expect(screen.getByRole('button', { name: /Novo campeonato/ })).toBeInTheDocument();
  });

  it('shows it on the own profile', async () => {
    mockUseCollaboration.mockReturnValue(notActing());
    await renderPage();

    expect(screen.getByRole('button', { name: /Novo campeonato/ })).toBeInTheDocument();
  });
});
