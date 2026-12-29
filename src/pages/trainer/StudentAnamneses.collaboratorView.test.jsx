import userEvent from '@testing-library/user-event';
import { renderWithRoute, screen, waitFor } from '../../test/test-utils';
import StudentAnamneses from './StudentAnamneses';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';
import { buildAnamnesisLink, linkResponses } from '../../test/anamnesisLinkFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());
// Spy standing in for useNavigate.
const mockNavigate = vi.hoisted(() => vi.fn());

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});
vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const STUDENT = { id: 'student-1', firstName: 'Aluno', lastName: 'Exemplo', email: 'aluno@example.com' };
const TITLE = 'Anamnese de Saúde';
const MENU_NAME = `Opções da anamnese ${TITLE}`;
const LINK = buildAnamnesisLink({ id: 'anam-1', title: TITLE, response: linkResponses.submitted, canFill: true });

let showToast;

// Answers the page requests by URL: one submitted, still fillable link.
const mockApi = () => {
  api.get.mockImplementation((url) => {
    if (url === '/trainer/students/student-1/anamneses') return Promise.resolve({ data: [LINK] });
    if (url === '/trainer/students') return Promise.resolve({ data: [STUDENT] });
    return Promise.resolve({ data: [] });
  });
  api.delete.mockResolvedValue({ data: {} });
};

// Acts inside a collaboration with the given area levels.
const actWith = (levels) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions(levels) })));
};

// Renders the student's anamneses list and waits for the linked anamnesis.
const renderPage = async () => {
  renderWithRoute(<StudentAnamneses />, {
    route: '/trainer/students/student-1/anamneses',
    path: '/trainer/students/:id/anamneses',
  });
  await screen.findByText(TITLE);
};

// Opens the row menu of the linked anamnesis.
const openRowMenu = async (user) => {
  const trigger = screen.getByRole('button', { name: MENU_NAME });
  expect(trigger.closest('.row-menu')).not.toBeNull();
  await user.click(trigger);
};

describe('Student anamneses list while acting with anamneses: view', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    mockApi();
    actWith({ students: 'view', anamneses: 'view' });
  });

  it('shows the linked anamneses and keeps the card opening the responses', async () => {
    const user = userEvent.setup();
    await renderPage();

    expect(screen.getByText('Respondida')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: `Ver respostas da anamnese ${TITLE}` }));
    expect(mockNavigate).toHaveBeenCalledWith('/trainer/students/student-1/anamneses/anam-1/response');
  });

  it('offers no "Vincular anamnese" action', async () => {
    await renderPage();

    expect(screen.queryByRole('button', { name: /Vincular/i })).not.toBeInTheDocument();
  });

  it('keeps the read actions in the row menu but drops "Preencher com o aluno" and "Desvincular"', async () => {
    const user = userEvent.setup();
    await renderPage();
    await openRowMenu(user);

    expect(screen.getByRole('button', { name: 'Ver respostas' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abrir template' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Preencher com o aluno' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desvincular' })).not.toBeInTheDocument();
  });

  it('"Ver respostas" and "Abrir template" still navigate', async () => {
    const user = userEvent.setup();
    await renderPage();
    await openRowMenu(user);
    await user.click(screen.getByRole('button', { name: 'Ver respostas' }));
    expect(mockNavigate).toHaveBeenCalledWith('/trainer/students/student-1/anamneses/anam-1/response');

    await openRowMenu(user);
    await user.click(screen.getByRole('button', { name: 'Abrir template' }));
    expect(mockNavigate).toHaveBeenCalledWith('/trainer/anamneses/anam-1');
  });

});

describe('Student anamneses list while acting with anamneses: edit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    mockApi();
    actWith({ students: 'view', anamneses: 'edit' });
  });

  it('offers "Vincular anamnese" and every row action', async () => {
    const user = userEvent.setup();
    await renderPage();

    expect(screen.getByRole('button', { name: /Vincular anamnese/i })).toBeInTheDocument();
    await openRowMenu(user);
    expect(screen.getByRole('button', { name: 'Preencher com o aluno' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver respostas' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abrir template' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Desvincular' })).toHaveClass('row-menu-item--danger');
  });

  it('"Preencher com o aluno" opens the fill page', async () => {
    const user = userEvent.setup();
    await renderPage();
    await openRowMenu(user);
    await user.click(screen.getByRole('button', { name: 'Preencher com o aluno' }));

    expect(mockNavigate).toHaveBeenCalledWith('/trainer/students/student-1/anamneses/anam-1/fill');
  });

  it('"Desvincular" confirmed sends the DELETE', async () => {
    const user = userEvent.setup();
    await renderPage();
    await openRowMenu(user);
    await user.click(screen.getByRole('button', { name: 'Desvincular' }));
    expect(await screen.findByText(`Desvincular a anamnese "${TITLE}"? Esta ação não pode ser desfeita.`)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Desvincular' }));

    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/trainer/students/student-1/anamneses/anam-1'));
  });

  it('"Desvincular" cancelled sends nothing', async () => {
    const user = userEvent.setup();
    await renderPage();
    await openRowMenu(user);
    await user.click(screen.getByRole('button', { name: 'Desvincular' }));
    await screen.findByText(`Desvincular a anamnese "${TITLE}"? Esta ação não pode ser desfeita.`);
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByText(`Desvincular a anamnese "${TITLE}"? Esta ação não pode ser desfeita.`)).not.toBeInTheDocument();
    expect(api.delete).not.toHaveBeenCalled();
  });
});

describe('Student anamneses list on the own profile', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    mockApi();
    mockUseCollaboration.mockReturnValue(notActing());
  });

  it('offers "Vincular anamnese", "Preencher com o aluno" and "Desvincular"', async () => {
    const user = userEvent.setup();
    await renderPage();

    expect(screen.getByRole('button', { name: /Vincular anamnese/i })).toBeInTheDocument();
    await openRowMenu(user);
    expect(screen.getByRole('button', { name: 'Preencher com o aluno' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver respostas' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Desvincular' })).toBeInTheDocument();
  });
});
