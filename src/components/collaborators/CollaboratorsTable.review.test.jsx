import userEvent from '@testing-library/user-event';
import { render, screen } from '../../test/test-utils';
import CollaboratorsTable from './CollaboratorsTable';
import { makeCollaborator, makePendingCollaborator } from '../../test/collaborationFixtures';

const BRUNO = makeCollaborator();
const CAROL = makePendingCollaborator();
const DAVI = makePendingCollaborator({ id: 'c-3', email: 'davi@exemplo.com', status: 'EXPIRED' });

// Renders the owner's team table and returns the row actions.
const renderTable = () => {
  const actions = { onEditAccess: vi.fn(), onResend: vi.fn(), onViewActivity: vi.fn(), onRemove: vi.fn() };
  render(<CollaboratorsTable collaborators={[BRUNO, CAROL, DAVI]} actions={actions} />);
  return actions;
};

// Opens the row menu of `name` and returns the labels of its items (the buttons outside the table), sorted.
const openMenuOf = async (user, name) => {
  await user.click(screen.getByRole('button', { name: `Ações de ${name}` }));
  const table = screen.getByRole('table');
  return screen.getAllByRole('button')
    .filter((button) => !table.contains(button))
    .map((button) => button.textContent.trim())
    .sort();
};

describe('CollaboratorsTable — row menu per status', () => {
  it('offers only "Ver atividade" and "Cancelar convite" on an expired invite', async () => {
    const user = userEvent.setup();
    renderTable();

    expect(await openMenuOf(user, 'davi@exemplo.com')).toEqual(['Cancelar convite', 'Ver atividade']);
  });

  it('runs activity and cancel from the row menu of an expired invite', async () => {
    const user = userEvent.setup();
    const actions = renderTable();

    await openMenuOf(user, 'davi@exemplo.com');
    await user.click(screen.getByRole('button', { name: 'Ver atividade' }));
    await openMenuOf(user, 'davi@exemplo.com');
    await user.click(screen.getByRole('button', { name: 'Cancelar convite' }));

    expect(actions.onViewActivity).toHaveBeenCalledWith(DAVI);
    expect(actions.onRemove).toHaveBeenCalledWith(DAVI);
    expect(actions.onEditAccess).not.toHaveBeenCalled();
    expect(actions.onResend).not.toHaveBeenCalled();
  });

  it('keeps edit, resend, activity and cancel on a pending invite', async () => {
    const user = userEvent.setup();
    renderTable();

    expect(await openMenuOf(user, 'carol@exemplo.com')).toEqual(['Cancelar convite', 'Editar acesso', 'Reenviar', 'Ver atividade']);
  });

  it('keeps edit, activity and remove on an active collaborator', async () => {
    const user = userEvent.setup();
    renderTable();

    expect(await openMenuOf(user, 'Bruno Lima')).toEqual(['Editar acesso', 'Remover', 'Ver atividade']);
  });
});
