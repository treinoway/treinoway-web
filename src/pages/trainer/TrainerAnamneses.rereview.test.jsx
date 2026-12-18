import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen } from '../../test/test-utils';
import TrainerAnamneses from './TrainerAnamneses';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const ANAMNESIS = {
  id: 'anamnesis-1',
  title: 'Anamnese Saúde Geral',
  description: null,
  isGeneral: false,
  parentId: null,
  version: 1,
  sections: [],
  updatedAt: '2026-04-08T10:00:00Z',
  createdAt: '2026-03-01T10:00:00Z',
};
const MENU_NAME = `Opções de ${ANAMNESIS.title}`;

// Acts inside a collaboration with the given area levels.
const actWith = (levels) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions(levels) })));
};

// Renders Anamneses, waits for the row and opens its menu.
const openRowMenu = async () => {
  const user = userEvent.setup();
  renderWithRouter(<TrainerAnamneses />, { route: '/trainer/anamneses' });
  await screen.findByText(ANAMNESIS.title);
  await user.click(screen.getByRole('button', { name: MENU_NAME }));
};

describe('Anamneses row "Enviar para alunos" needs the students area too while acting', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.get.mockResolvedValue({ data: [ANAMNESIS] });
  });

  it('with { anamneses: edit, students: none } keeps the other row actions but offers no "Enviar para alunos"', async () => {
    actWith({ anamneses: 'edit' });
    await openRowMenu();

    expect(screen.getByRole('button', { name: 'Duplicar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nova versão' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar para alunos' })).not.toBeInTheDocument();
  });

  it('with { anamneses: edit, students: view } offers "Enviar para alunos"', async () => {
    actWith({ anamneses: 'edit', students: 'view' });
    await openRowMenu();

    expect(screen.getByRole('button', { name: 'Enviar para alunos' })).toBeInTheDocument();
  });

  it('on the own profile offers "Enviar para alunos"', async () => {
    mockUseCollaboration.mockReturnValue(notActing());
    await openRowMenu();

    expect(screen.getByRole('button', { name: 'Enviar para alunos' })).toBeInTheDocument();
  });
});
