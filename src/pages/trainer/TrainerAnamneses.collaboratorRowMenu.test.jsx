import { describe, it, expect, vi, beforeEach } from 'vitest';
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

// Acts inside a collaboration whose anamneses access is `level`, plus any other area levels in `others`.
const actWithAnamneses = (level, others = {}) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ ...others, anamneses: level }) })));
};

// Renders Anamneses and waits for the anamnesis row.
const renderPage = async () => {
  renderWithRouter(<TrainerAnamneses />, { route: '/trainer/anamneses' });
  await screen.findByText(ANAMNESIS.title);
};

describe('Anamneses row actions while acting as a collaborator (criterion 25)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.get.mockResolvedValue({ data: [ANAMNESIS] });
  });

  it('hides the row menu and the row selection with anamneses: view, keeping the row openable', async () => {
    actWithAnamneses('view');
    await renderPage();

    expect(screen.queryByRole('button', { name: `Opções de ${ANAMNESIS.title}` })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: `Selecionar ${ANAMNESIS.title}` })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Abrir ${ANAMNESIS.title}` })).toBeInTheDocument();
  });

  it('keeps the row menu with edit, send, duplicate, new version and delete with anamneses: edit and students: view', async () => {
    const user = userEvent.setup();
    actWithAnamneses('edit', { students: 'view' });
    await renderPage();

    const trigger = screen.getByRole('button', { name: `Opções de ${ANAMNESIS.title}` });
    expect(trigger.closest('.row-menu')).not.toBeNull();
    await user.click(trigger);

    expect(screen.getByRole('button', { name: 'Enviar para alunos' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Duplicar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nova versão' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Excluir' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: `Selecionar ${ANAMNESIS.title}` })).toBeInTheDocument();
  });

  it('keeps the row menu on the own profile', async () => {
    mockUseCollaboration.mockReturnValue(notActing());
    await renderPage();

    expect(screen.getByRole('button', { name: `Opções de ${ANAMNESIS.title}` })).toBeInTheDocument();
  });
});
