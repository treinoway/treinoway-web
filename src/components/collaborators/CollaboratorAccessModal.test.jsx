import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, waitFor, within } from '../../test/test-utils';
import CollaboratorAccessModal from './CollaboratorAccessModal';
import { apiError, makeCollaborator, makePermissions } from '../../test/collaborationFixtures';

const BRUNO = makeCollaborator({ permissions: makePermissions({ students: 'edit', finance: 'view', ai: 'edit' }) });

// Pending promise plus the function that resolves it.
const deferred = () => {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
};

// Renders the Modal in edit mode for `collaborator`.
const renderEdit = ({ collaborator = BRUNO, onSubmit = vi.fn().mockResolvedValue(undefined), onClose = vi.fn() } = {}) => {
  render(<CollaboratorAccessModal collaborator={collaborator} name="Bruno Lima" onSubmit={onSubmit} onClose={onClose} />);
  return { onSubmit, onClose };
};

// Segmented of one area, found by its area name.
const areaControl = (area) => screen.getByRole('tablist', { name: area });

// Option currently selected in the Segmented of `area`.
const selectedLevel = (area) => within(areaControl(area)).getByRole('tab', { selected: true });

describe('CollaboratorAccessModal — edit access', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens a DS Modal titled with the collaborator name and no e-mail field', () => {
    renderEdit();

    const dialog = screen.getByRole('dialog', { name: 'Acesso de Bruno Lima' });
    expect(dialog).toHaveClass('ds-modal');
    expect(screen.queryByLabelText('E-mail')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar convite' })).not.toBeInTheDocument();
  });

  it('prefills each area with the current level of the collaborator', () => {
    renderEdit();

    expect(selectedLevel('Alunos')).toHaveTextContent('Editar');
    expect(selectedLevel('Financeiro')).toHaveTextContent('Ver');
    expect(selectedLevel('iArnold')).toHaveTextContent('Usar');
    expect(selectedLevel('Biblioteca')).toHaveTextContent('Sem acesso');
    expect(selectedLevel('Anamneses')).toHaveTextContent('Sem acesso');
    expect(selectedLevel('Feedbacks')).toHaveTextContent('Sem acesso');
    expect(selectedLevel('Campeonatos')).toHaveTextContent('Sem acesso');
  });

  it('shows "Sem acesso" for areas missing from the collaborator permissions', () => {
    renderEdit({ collaborator: { id: 'c-1', permissions: { students: 'view' } } });

    expect(selectedLevel('Alunos')).toHaveTextContent('Ver');
    expect(selectedLevel('Financeiro')).toHaveTextContent('Sem acesso');
    expect(selectedLevel('iArnold')).toHaveTextContent('Sem acesso');
  });

  it('submits every area with the changed levels and the untouched ones as they were', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderEdit();

    await user.click(within(areaControl('Biblioteca')).getByRole('tab', { name: 'Ver' }));
    await user.click(within(areaControl('Financeiro')).getByRole('tab', { name: 'Sem acesso' }));
    await user.click(within(areaControl('iArnold')).getByRole('tab', { name: 'Sem acesso' }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].permissions).toEqual({
      students: 'edit',
      library: 'view',
      anamneses: 'none',
      feedbacks: 'none',
      challenges: 'none',
      ai: 'none',
      finance: 'none',
    });
  });

  it('submits the full map with missing areas at "none" when nothing is changed', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderEdit({ collaborator: { id: 'c-1', permissions: { anamneses: 'edit' } } });

    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(onSubmit.mock.calls[0][0].permissions).toEqual(makePermissions({ anamneses: 'edit' }));
  });

  it('shows "Salvando..." and disables the controls while saving', async () => {
    const user = userEvent.setup();
    const pending = deferred();
    renderEdit({ onSubmit: vi.fn(() => pending.promise) });

    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(screen.getByRole('button', { name: 'Salvando...' })).toBeDisabled();
    expect(within(areaControl('Alunos')).getByRole('tab', { name: 'Ver' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
  });

  it('shows error.userMessage and lets the owner try again when saving fails', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValueOnce(apiError(404, 'collaborator.notFound', 'Colaborador não encontrado.'));
    renderEdit({ onSubmit });

    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Colaborador não encontrado.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled());
  });

  it('closes without submitting on "Cancelar"', async () => {
    const user = userEvent.setup();
    const { onSubmit, onClose } = renderEdit();

    await user.click(within(areaControl('Alunos')).getByRole('tab', { name: 'Ver' }));
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
