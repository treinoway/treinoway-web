import { screen } from '@testing-library/react';
import { renderWithRouter } from '../../test/test-utils';
import ExerciseTemplates from './ExerciseTemplates';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ isAdmin: false, hasRole: () => false }) }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const TEMPLATE = { id: 1, name: 'Agachamento', type: 'strength', isPublic: false };

// Acts inside a collaboration whose library access is `level`.
const actWithLibrary = (level) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ library: level }) })));
};

// Renders Exercícios and waits for the exercise row.
const renderPage = async () => {
  renderWithRouter(<ExerciseTemplates />, { route: '/trainer/exercise-templates' });
  await screen.findByText(TEMPLATE.name);
};

describe('Exercícios while acting as a collaborator (criterion 25)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.get.mockResolvedValue({ data: { data: [TEMPLATE], total: 1, page: 1, limit: 20 } });
  });

  it('hides "Novo exercício" with library: view', async () => {
    actWithLibrary('view');
    await renderPage();

    expect(screen.queryByRole('button', { name: /Novo exercício/ })).not.toBeInTheDocument();
  });

  it('shows "Novo exercício" with library: edit', async () => {
    actWithLibrary('edit');
    await renderPage();

    expect(screen.getByRole('button', { name: /Novo exercício/ })).toBeInTheDocument();
  });

  it('shows it on the own profile', async () => {
    mockUseCollaboration.mockReturnValue(notActing());
    await renderPage();

    expect(screen.getByRole('button', { name: /Novo exercício/ })).toBeInTheDocument();
  });
});
