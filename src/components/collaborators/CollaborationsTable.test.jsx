import { describe, it, expect, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import CollaborationsTable from './CollaborationsTable';
import { makeCollaboration, makePermissions } from '../../test/collaborationFixtures';

const ANA = makeCollaboration({
  id: 'collab-1',
  owner: { name: 'Ana Costa', avatarUrl: null },
  permissions: makePermissions({ students: 'edit', finance: 'view' }),
  acceptedAt: '2026-12-02T12:00:00.000Z',
});
const RUI = makeCollaboration({ id: 'collab-2', owner: { name: 'Rui Alves', avatarUrl: null }, permissions: makePermissions(), acceptedAt: null });

// Renders the "Onde colaboro" table and returns the leave handler.
const renderTable = () => {
  const onLeave = vi.fn();
  render(<CollaborationsTable collaborations={[ANA, RUI]} onLeave={onLeave} />);
  return onLeave;
};

// Table row of the owner `name`.
const rowOf = (name) => screen.getByRole('row', { name: new RegExp(name) });

describe('CollaborationsTable', () => {
  it('lists each account with the owner avatar, since when and the access given', () => {
    renderTable();

    const ana = rowOf('Ana Costa');
    expect(ana.querySelector('.avatar')).not.toBeNull();
    expect(ana).toHaveTextContent(/Desde 02\/12\/2026/);
    expect(ana).toHaveTextContent('Alunos: editar · Financeiro: ver');
  });

  it('omits "Desde" without an accepted date and shows "Sem acesso" without areas', () => {
    renderTable();

    const rui = rowOf('Rui Alves');
    expect(rui).not.toHaveTextContent(/Desde/);
    expect(rui).toHaveTextContent('Sem acesso');
  });

  it('leaves the account of the row with its direct "Sair"', async () => {
    const user = userEvent.setup();
    const onLeave = renderTable();

    await user.click(within(rowOf('Rui Alves')).getByRole('button', { name: 'Sair' }));

    expect(onLeave).toHaveBeenCalledWith(RUI);
  });
});
