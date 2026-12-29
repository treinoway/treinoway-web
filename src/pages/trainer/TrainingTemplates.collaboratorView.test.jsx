import { screen } from '@testing-library/react';
import { renderWithRouter } from '../../test/test-utils';
import TrainingTemplates from './TrainingTemplates';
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

const TEMPLATE = { id: 1, name: 'Treino A', description: 'Descrição do treino A', isPublic: false, category: 'strength', bodySegment: 'upper' };

// Acts inside a collaboration whose library access is `level`.
const actWithLibrary = (level) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ library: level }) })));
};

// Renders Treinos únicos and waits for the template row.
const renderPage = async () => {
  renderWithRouter(<TrainingTemplates />, { route: '/trainer/training-templates' });
  await screen.findByText(TEMPLATE.name);
};

describe('Treinos únicos while acting as a collaborator (criterion 25)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.get.mockImplementation((url) => Promise.resolve(url === '/trainer/training-templates'
      ? { data: { data: [TEMPLATE], total: 1, page: 1, limit: 20 } }
      : { data: [] }));
  });

  it('hides "Novo treino único" with library: view', async () => {
    actWithLibrary('view');
    await renderPage();

    expect(screen.queryByRole('button', { name: /Novo treino único/ })).not.toBeInTheDocument();
  });

  it('shows "Novo treino único" with library: edit', async () => {
    actWithLibrary('edit');
    await renderPage();

    expect(screen.getByRole('button', { name: /Novo treino único/ })).toBeInTheDocument();
  });

  it('shows it on the own profile', async () => {
    mockUseCollaboration.mockReturnValue(notActing());
    await renderPage();

    expect(screen.getByRole('button', { name: /Novo treino único/ })).toBeInTheDocument();
  });
});
