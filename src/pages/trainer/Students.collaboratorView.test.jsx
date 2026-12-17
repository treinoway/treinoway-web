import { screen } from '@testing-library/react';
import { renderWithRouter } from '../../test/test-utils';
import Students from './Students';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../../hooks/useOnboardingStatus', () => ({ markOnboardingStepOptimistic: vi.fn() }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const STUDENT = { id: 'student-1', firstName: 'Aluno', lastName: 'Exemplo', email: 'aluno@example.com', billingStatus: 'ok' };

// Acts inside a collaboration whose students access is `level`.
const actWithStudents = (level) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ students: level }) })));
};

// Renders Meus alunos and waits for the header.
const renderPage = async () => {
  renderWithRouter(<Students />, { route: '/trainer/students' });
  await screen.findByRole('heading', { level: 1, name: 'Meus alunos' });
  await screen.findAllByText(/Aluno Exemplo/);
};

describe('Meus alunos while acting as a collaborator (criterion 25)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.get.mockImplementation((url) => Promise.resolve(url === '/trainer/students' ? { data: [STUDENT] } : { data: [] }));
  });

  it('hides "Vincular aluno", "Importar alunos" and the unlink row menu with students: view', async () => {
    actWithStudents('view');
    await renderPage();

    expect(screen.queryByRole('button', { name: /^Vincular aluno$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Importar alunos/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ações de Aluno Exemplo' })).not.toBeInTheDocument();
  });

  it('shows them with students: edit', async () => {
    actWithStudents('edit');
    await renderPage();

    expect(screen.getByRole('button', { name: /^Vincular aluno$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Importar alunos/ })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Ações de Aluno Exemplo' }).length).toBeGreaterThan(0);
  });

  it('shows them on the own profile', async () => {
    mockUseCollaboration.mockReturnValue(notActing());
    await renderPage();

    expect(screen.getByRole('button', { name: /^Vincular aluno$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Importar alunos/ })).toBeInTheDocument();
  });
});
