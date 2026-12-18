import { describe, it, expect, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import CollaboratorsTable from './CollaboratorsTable';
import { makeCollaborator, makePendingCollaborator } from '../../test/collaborationFixtures';

const BRUNO = makeCollaborator();
const CAROL = makePendingCollaborator();

// Renders the owner's team table and returns the row actions.
const renderTable = () => {
  const actions = { onEditAccess: vi.fn(), onResend: vi.fn(), onViewActivity: vi.fn(), onRemove: vi.fn() };
  render(<CollaboratorsTable collaborators={[BRUNO, CAROL]} actions={actions} />);
  return actions;
};

// Table row of the collaborator shown as `name`.
const rowOf = (name) => screen.getByRole('row', { name: new RegExp(name) });

// Opens the row menu of `name` and clicks its item `item`.
const choose = async (user, name, item) => {
  await user.click(screen.getByRole('button', { name: `Ações de ${name}` }));
  await user.click(screen.getByRole('button', { name: item }));
};

describe('CollaboratorsTable', () => {
  it('shows the name with the e-mail below, the status Badge and the access summary', () => {
    renderTable();

    const bruno = rowOf('Bruno Lima');
    expect(bruno).toHaveTextContent('bruno@exemplo.com');
    expect(within(bruno).getByText('Ativo')).toHaveClass('badge', 'badge--success');
    expect(bruno).toHaveTextContent('Alunos: editar · Financeiro: ver');
  });

  it('shows a pending invite by e-mail only, with a warning Badge', () => {
    renderTable();

    const carol = rowOf('carol@exemplo.com');
    expect(within(carol).getAllByText('carol@exemplo.com')).toHaveLength(1);
    expect(within(carol).getByText('Pendente')).toHaveClass('badge', 'badge--warning');
  });

  it('runs edit, activity and remove from the row menu of an active collaborator', async () => {
    const user = userEvent.setup();
    const actions = renderTable();

    await choose(user, 'Bruno Lima', 'Editar acesso');
    await choose(user, 'Bruno Lima', 'Ver atividade');
    await choose(user, 'Bruno Lima', 'Remover');

    expect(actions.onEditAccess).toHaveBeenCalledWith(BRUNO);
    expect(actions.onViewActivity).toHaveBeenCalledWith(BRUNO);
    expect(actions.onRemove).toHaveBeenCalledWith(BRUNO);
  });

  it('runs resend and cancel from the row menu of a pending invite', async () => {
    const user = userEvent.setup();
    const actions = renderTable();

    await choose(user, 'carol@exemplo.com', 'Reenviar');
    await choose(user, 'carol@exemplo.com', 'Cancelar convite');

    expect(actions.onResend).toHaveBeenCalledWith(CAROL);
    expect(actions.onRemove).toHaveBeenCalledWith(CAROL);
  });
});
