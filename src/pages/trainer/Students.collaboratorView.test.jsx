import { screen } from '@testing-library/react';
import { renderWithRouter } from '../../test/test-utils';
import Students from './Students';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../api/axios';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../../hooks/useOnboardingStatus', () => ({ markOnboardingStepOptimistic: vi.fn() }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const STUDENT = { id: 'student-1', firstName: 'Aluno', lastName: 'Exemplo', email: 'aluno@example.com', billingStatus: 'ok' };

const ADMIN_AUTH = {
  user: { id: 'trainer-1', roles: ['TRAINER', 'ADMIN'] },
  isAdmin: true,
  hasRole: (role) => ['TRAINER', 'ADMIN'].includes(role.toUpperCase()),
};

const TRAINER_AUTH = {
  user: { id: 'trainer-2', roles: ['TRAINER'] },
  isAdmin: false,
  hasRole: (role) => role.toUpperCase() === 'TRAINER',
};

// Acts inside a collaboration whose students access is `level`.
const actWithStudents = (level) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ students: level }) })));
};

// Renders Meus alunos and waits for the header and the student row.
const renderPage = async () => {
  renderWithRouter(<Students />, { route: '/trainer/students' });
  await screen.findByRole('heading', { level: 1, name: 'Meus alunos' });
  await screen.findAllByText(/Aluno Exemplo/);
};

describe('Meus alunos while acting as a collaborator (criterion 25)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(useAuth).mockReturnValue(ADMIN_AUTH);
    api.get.mockImplementation((url) => Promise.resolve(url === '/trainer/students' ? { data: [STUDENT] } : { data: [] }));
  });

  it('hides "Vincular aluno", "Importar alunos", "Importados" and the unlink row menu with students: view', async () => {
    actWithStudents('view');
    await renderPage();

    expect(screen.queryByRole('button', { name: /^Vincular aluno$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Importar alunos/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Importados' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ações de Aluno Exemplo' })).not.toBeInTheDocument();
  });

  it('shows "Vincular aluno" and the row menu with students: edit, but never the admin import, even for an admin', async () => {
    actWithStudents('edit');
    await renderPage();

    expect(screen.getByRole('button', { name: /^Vincular aluno$/ })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Ações de Aluno Exemplo' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Importar alunos/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Importados' })).not.toBeInTheDocument();
    expect(api.get.mock.calls.some(([url]) => url === '/trainer/imported-students')).toBe(false);
  });

  it('shows "Vincular aluno", "Importar alunos" and "Importados" to an admin on the own profile', async () => {
    mockUseCollaboration.mockReturnValue(notActing());
    await renderPage();

    expect(screen.getByRole('button', { name: /^Vincular aluno$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Importar alunos/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Importados' })).toBeInTheDocument();
  });

  it('shows "Vincular aluno" but not "Importar alunos" to a non-admin on the own profile', async () => {
    vi.mocked(useAuth).mockReturnValue(TRAINER_AUTH);
    mockUseCollaboration.mockReturnValue(notActing());
    await renderPage();

    expect(screen.getByRole('button', { name: /^Vincular aluno$/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Importar alunos/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Importados' })).not.toBeInTheDocument();
  });
});
