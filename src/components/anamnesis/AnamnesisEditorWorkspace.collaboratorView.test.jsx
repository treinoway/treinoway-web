import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { render, screen } from '../../test/test-utils';
import AnamnesisEditorWorkspace from './AnamnesisEditorWorkspace';
import { useToast } from '../../contexts/ToastContext';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const OWN_ANAMNESIS = {
  id: 'anamnesis-1',
  title: 'Anamnese de Saúde',
  isGeneral: false,
  version: 1,
  parentId: null,
  sections: [{ id: 'section-1', title: 'Histórico de Saúde', order: 0, questions: [] }],
};
const GENERAL_ANAMNESIS = { ...OWN_ANAMNESIS, id: 'anamnesis-2', title: 'Anamnese Geral', isGeneral: true };
const MENU_NAME = 'Mais ações da anamnese';

// Acts inside a collaboration with the given area levels.
const actWith = (levels) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions(levels) })));
};

// Stand-in for the assign page that shows the origin the editor passed.
const AssignProbe = () => {
  const location = useLocation();
  return <p>Tela de envio, origem {location.state?.from}</p>;
};

// Renders the editor workspace of `anamnesis` with the assign route next to it.
const renderWorkspace = (anamnesis = OWN_ANAMNESIS) => render(
  <MemoryRouter initialEntries={[`/trainer/anamneses/${anamnesis.id}`]}>
    <Routes>
      <Route
        path="/trainer/anamneses/:anamnesisId"
        element={<AnamnesisEditorWorkspace anamnesis={anamnesis} setAnamnesis={vi.fn()} refetch={vi.fn()} />}
      />
      <Route path="/trainer/anamneses/:anamnesisId/assign" element={<AssignProbe />} />
    </Routes>
  </MemoryRouter>,
);

// Opens the header actions menu when it is rendered (it may be empty for a general anamnesis without sending).
const openMenuIfPresent = async (user) => {
  const trigger = screen.queryByRole('button', { name: MENU_NAME });
  if (trigger) await user.click(trigger);
};

describe('Anamnesis editor "Enviar para alunos" needs anamneses: edit and students: view while acting', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
  });

  it('with { anamneses: edit, students: none } offers no "Enviar para alunos" (primary or menu)', async () => {
    const user = userEvent.setup();
    actWith({ anamneses: 'edit' });
    renderWorkspace();

    expect(screen.getByRole('heading', { level: 1, name: OWN_ANAMNESIS.title })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar para alunos' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: MENU_NAME }));
    expect(screen.getByRole('button', { name: 'Nova versão' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar para alunos' })).not.toBeInTheDocument();
  });

  it('with { anamneses: view, students: view } offers no "Enviar para alunos"', () => {
    actWith({ anamneses: 'view', students: 'view' });
    renderWorkspace();

    expect(screen.getByRole('heading', { level: 1, name: OWN_ANAMNESIS.title })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar para alunos' })).not.toBeInTheDocument();
  });

  it('general anamnesis with { anamneses: edit, students: none } keeps copy but has no "Enviar para alunos" in the menu', async () => {
    const user = userEvent.setup();
    actWith({ anamneses: 'edit' });
    renderWorkspace(GENERAL_ANAMNESIS);

    expect(screen.getByRole('button', { name: 'Copiar para minha coleção' })).toBeInTheDocument();
    await openMenuIfPresent(user);
    expect(screen.queryByRole('button', { name: 'Enviar para alunos' })).not.toBeInTheDocument();
  });

  it('with { anamneses: edit, students: view } offers "Enviar para alunos" and opens the assign screen', async () => {
    const user = userEvent.setup();
    actWith({ anamneses: 'edit', students: 'view' });
    renderWorkspace();

    await user.click(screen.getByRole('button', { name: 'Enviar para alunos' }));
    expect(await screen.findByText('Tela de envio, origem /trainer/anamneses/anamnesis-1')).toBeInTheDocument();
  });

  it('on the own profile offers "Enviar para alunos"', async () => {
    const user = userEvent.setup();
    mockUseCollaboration.mockReturnValue(notActing());
    renderWorkspace();

    await user.click(screen.getByRole('button', { name: 'Enviar para alunos' }));
    expect(await screen.findByText('Tela de envio, origem /trainer/anamneses/anamnesis-1')).toBeInTheDocument();
  });

  it('general anamnesis on the own profile offers "Enviar para alunos" in the menu', async () => {
    const user = userEvent.setup();
    mockUseCollaboration.mockReturnValue(notActing());
    renderWorkspace(GENERAL_ANAMNESIS);

    await user.click(screen.getByRole('button', { name: MENU_NAME }));
    expect(screen.getByRole('button', { name: 'Enviar para alunos' })).toBeInTheDocument();
  });
});
