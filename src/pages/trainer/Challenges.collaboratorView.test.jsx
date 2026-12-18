import { screen } from '@testing-library/react';
import { renderWithRouter } from '../../test/test-utils';
import Challenges from './Challenges';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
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

// Answers GET /trainer/challenges with `challenges`; every other GET resolves empty.
const mockChallenges = (challenges) => {
  api.get.mockImplementation((url) => Promise.resolve(String(url).startsWith('/trainer/challenges')
    ? { data: challenges }
    : { data: null }));
};

// Renders Desafios and waits for the championship card.
const renderPage = async () => {
  renderWithRouter(<Challenges />, { route: '/trainer/challenges' });
  await screen.findByText(CHALLENGE.name);
};

// Renders Desafios with no championship and waits for the empty state.
const renderEmptyPage = async () => {
  mockChallenges([]);
  renderWithRouter(<Challenges />, { route: '/trainer/challenges' });
  await screen.findByText('Nenhum campeonato ainda');
};

describe('Desafios while acting as a collaborator (criterion 25)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    mockChallenges([CHALLENGE]);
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

  it('hides the empty-state "Novo campeonato" action with challenges: view', async () => {
    actWithChallenges('view');
    await renderEmptyPage();

    expect(screen.queryByRole('button', { name: /Novo campeonato/ })).not.toBeInTheDocument();
  });

  it('shows the empty-state "Novo campeonato" action with challenges: edit', async () => {
    actWithChallenges('edit');
    await renderEmptyPage();

    expect(screen.getAllByRole('button', { name: /Novo campeonato/ })).toHaveLength(2);
  });

  it('shows the empty-state "Novo campeonato" action on the own profile', async () => {
    mockUseCollaboration.mockReturnValue(notActing());
    await renderEmptyPage();

    expect(screen.getAllByRole('button', { name: /Novo campeonato/ })).toHaveLength(2);
  });
});
