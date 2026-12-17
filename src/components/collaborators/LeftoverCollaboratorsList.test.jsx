import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import LeftoverCollaboratorsList from './LeftoverCollaboratorsList';
import { makeCollaborator, makePendingCollaborator } from '../../test/collaborationFixtures';

const BRUNO = makeCollaborator({ collaborator: { name: 'Bruno Lima', avatarUrl: 'https://cdn.exemplo.com/bruno.png' } });
const CAROL = makePendingCollaborator();
const DIEGO = makeCollaborator({ id: 'c-3', email: 'diego@exemplo.com', status: 'EXPIRED', collaborator: { name: 'Diego Souza', avatarUrl: null } });

let onRemove;

// Renders the leftover list with an active, a pending and an expired collaborator.
const renderList = () => render(<LeftoverCollaboratorsList collaborators={[BRUNO, CAROL, DIEGO]} onRemove={onRemove} />);

// List item whose text contains `text`.
const itemOf = (text) => screen.getAllByRole('listitem').find((item) => item.textContent.includes(text));

// Opens the row menu of `name` and returns the labels of its items.
const openMenu = async (user, name) => {
  await user.click(screen.getByRole('button', { name: `Ações de ${name}` }));
  return Array.from(document.querySelectorAll('.row-menu-item')).map((item) => item.textContent);
};

describe('LeftoverCollaboratorsList', () => {
  beforeEach(() => {
    onRemove = vi.fn();
  });

  it('renders the team as a plain list under "Equipe atual", not a table', () => {
    renderList();

    const region = screen.getByRole('region', { name: 'Equipe atual' });
    expect(within(region).getByRole('list')).toBeInTheDocument();
    expect(within(region).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows the Avatar, the name and the e-mail below it when the account has a name', () => {
    renderList();

    const bruno = itemOf('Bruno Lima');
    expect(bruno.querySelector('.avatar img')).toHaveAttribute('src', 'https://cdn.exemplo.com/bruno.png');
    expect(within(bruno).getByText('Bruno Lima')).toBeInTheDocument();
    expect(within(bruno).getByText('bruno@exemplo.com')).toBeInTheDocument();
  });

  it('shows a pending invite by e-mail once, with initials in the Avatar', () => {
    renderList();

    const carol = itemOf('carol@exemplo.com');
    expect(within(carol).getAllByText('carol@exemplo.com')).toHaveLength(1);
    expect(carol.querySelector('.avatar')).toHaveTextContent(/\S/);
    expect(carol.querySelector('.avatar img')).toBeNull();
  });

  it('shows the status Badge with the tone of each status', () => {
    renderList();

    expect(within(itemOf('Bruno Lima')).getByText('Ativo')).toHaveClass('badge', 'badge--success');
    expect(within(itemOf('carol@exemplo.com')).getByText('Pendente')).toHaveClass('badge', 'badge--warning');
    expect(within(itemOf('Diego Souza')).getByText('Expirado')).toHaveClass('badge', 'badge--neutral');
  });

  it('offers only "Remover" in the row menu of an active collaborator and calls onRemove with it', async () => {
    const user = userEvent.setup();
    renderList();

    expect(itemOf('Bruno Lima').querySelector('.row-menu')).not.toBeNull();
    expect(await openMenu(user, 'Bruno Lima')).toEqual(['Remover']);
    await user.click(screen.getByRole('button', { name: 'Remover' }));

    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledWith(BRUNO);
  });

  it('offers only "Cancelar convite" in the row menu of a pending invite and calls onRemove with it', async () => {
    const user = userEvent.setup();
    renderList();

    expect(await openMenu(user, 'carol@exemplo.com')).toEqual(['Cancelar convite']);
    await user.click(screen.getByRole('button', { name: 'Cancelar convite' }));

    expect(onRemove).toHaveBeenCalledWith(CAROL);
  });

  it('offers "Cancelar convite" for any other status', async () => {
    const user = userEvent.setup();
    renderList();

    expect(await openMenu(user, 'Diego Souza')).toEqual(['Cancelar convite']);
    await user.click(screen.getByRole('button', { name: 'Cancelar convite' }));

    expect(onRemove).toHaveBeenCalledWith(DIEGO);
  });

  it('does not call onRemove when the menu is only opened', async () => {
    const user = userEvent.setup();
    renderList();

    await openMenu(user, 'Bruno Lima');

    expect(onRemove).not.toHaveBeenCalled();
  });
});
