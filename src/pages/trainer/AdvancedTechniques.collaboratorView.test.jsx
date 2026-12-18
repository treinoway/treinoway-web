import { screen } from '@testing-library/react';
import { renderWithRouter } from '../../test/test-utils';
import AdvancedTechniques from './AdvancedTechniques';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { OWN_TECHNIQUE, techniqueEnvelope } from '../../test/advancedTechniqueFixtures';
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

// Acts inside a collaboration whose library access is `level`.
const actWithLibrary = (level) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ library: level }) })));
};

// Renders Técnicas avançadas and waits for the technique row.
const renderPage = async () => {
  renderWithRouter(<AdvancedTechniques />, { route: '/trainer/advanced-techniques' });
  await screen.findByText(OWN_TECHNIQUE.name);
};

describe('Técnicas avançadas while acting as a collaborator (criterion 25)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.get.mockResolvedValue(techniqueEnvelope([OWN_TECHNIQUE]));
  });

  it('hides "Nova técnica" with library: view', async () => {
    actWithLibrary('view');
    await renderPage();

    expect(screen.queryByRole('button', { name: /Nova técnica/ })).not.toBeInTheDocument();
  });

  it('shows "Nova técnica" with library: edit', async () => {
    actWithLibrary('edit');
    await renderPage();

    expect(screen.getByRole('button', { name: /Nova técnica/ })).toBeInTheDocument();
  });

  it('shows it on the own profile', async () => {
    mockUseCollaboration.mockReturnValue(notActing());
    await renderPage();

    expect(screen.getByRole('button', { name: /Nova técnica/ })).toBeInTheDocument();
  });
});
