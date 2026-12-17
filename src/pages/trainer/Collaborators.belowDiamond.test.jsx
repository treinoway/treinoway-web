import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { render, screen, waitFor, within } from '../../test/test-utils';
import Collaborators from './Collaborators';
import { CollaborationProvider } from '../../contexts/CollaborationContext';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { apiError, makeCollaborator, makePendingCollaborator } from '../../test/collaborationFixtures';
import { callsTo, mockCollaboratorsServer, signedInAs } from '../../test/collaboratorsServer';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const BRUNO = makeCollaborator();
const CAROL = makePendingCollaborator();
const LOCK_TITLE = 'Colaboradores é um recurso do plano Diamond';

// Shows the current pathname so navigation can be asserted through the router.
const LocationProbe = () => <output aria-label="location">{useLocation().pathname}</output>;

// Renders /colaboradores inside the collaboration provider, with a probe on every other route.
const renderPage = () => render(
  <MemoryRouter initialEntries={['/colaboradores']}>
    <CollaborationProvider>
      <Routes>
        <Route path="/colaboradores" element={<Collaborators />} />
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </CollaborationProvider>
  </MemoryRouter>,
);

// Signs in a trainer whose plan is on `tier`.
const signInTrainer = (tier) => vi.mocked(useAuth).mockReturnValue(signedInAs({ roles: ['TRAINER'], tier }));

// Row-menu trigger of the collaborator shown as `name`, once the list has loaded.
const findMenuOf = (name) => screen.findByRole('button', { name: new RegExp(`^Ações de ${name}`) });

// Opens the row menu of the collaborator shown as `name` and returns its trigger.
const openMenuOf = async (user, name) => {
  const trigger = await findMenuOf(name);
  await user.click(trigger);
  return trigger;
};

// Confirm button of the DS ConfirmDialog (the last of its actions).
const confirmButton = (confirmDialog) => within(confirmDialog).getAllByRole('button').at(-1);

// Cancel button of the DS ConfirmDialog (the first of its actions).
const cancelButton = (confirmDialog) => within(confirmDialog).getAllByRole('button')[0];

describe('Collaborators — owner below DIAMOND with leftover collaborators', () => {
  let showToast;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    signInTrainer('PLATINUM');
    mockCollaboratorsServer(api, { team: [BRUNO, CAROL] });
  });

  it.each(['FREE', 'PRO', 'PLATINUM'])('%s: shows the Diamond lock and, below it, the collaborators still on the team', async (tier) => {
    signInTrainer(tier);
    const { container } = renderPage();

    expect(await screen.findByText('Bruno Lima')).toBeInTheDocument();
    expect(screen.getByText('carol@exemplo.com')).toBeInTheDocument();
    expect(callsTo(api.get, '/trainer/collaborators')).toHaveLength(1);

    const lock = container.querySelector('.empty-block');
    expect(lock).not.toBeNull();
    expect(within(lock).getByRole('heading', { name: LOCK_TITLE })).toBeInTheDocument();
    expect(within(lock).getByRole('button', { name: 'Ver planos' })).toBeInTheDocument();
  });

  it('offers no "Convidar" while below DIAMOND, even with collaborators listed', async () => {
    renderPage();

    await screen.findByText('Bruno Lima');

    expect(screen.queryByRole('button', { name: /^Convidar/ })).not.toBeInTheDocument();
  });

  it('offers only "Remover" in the row menu of an active collaborator', async () => {
    const user = userEvent.setup();
    renderPage();

    const trigger = await openMenuOf(user, 'Bruno Lima');

    expect(trigger.closest('.row-menu')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Remover' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar acesso' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reenviar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver atividade' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancelar convite' })).not.toBeInTheDocument();
  });

  it('offers only "Cancelar convite" in the row menu of a pending invite', async () => {
    const user = userEvent.setup();
    renderPage();

    const trigger = await openMenuOf(user, 'carol@exemplo.com');

    expect(trigger.closest('.row-menu')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Cancelar convite' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar acesso' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reenviar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver atividade' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remover' })).not.toBeInTheDocument();
  });

  it('removes an active collaborator only after the DS ConfirmDialog, with DELETE /trainer/collaborators/:id', async () => {
    const user = userEvent.setup();
    renderPage();

    await openMenuOf(user, 'Bruno Lima');
    await user.click(screen.getByRole('button', { name: 'Remover' }));

    const confirmDialog = screen.getByRole('alertdialog');
    expect(confirmDialog).toHaveTextContent(/Bruno Lima/);
    expect(api.delete).not.toHaveBeenCalled();
    await user.click(confirmButton(confirmDialog));

    await waitFor(() => expect(callsTo(api.delete, '/trainer/collaborators/c-1')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText('Bruno Lima')).not.toBeInTheDocument());
    expect(showToast).toHaveBeenCalledWith('Colaborador removido.', 'success');
    expect(screen.getByText('carol@exemplo.com')).toBeInTheDocument();
  });

  it('keeps the collaborator when the DS ConfirmDialog is cancelled', async () => {
    const user = userEvent.setup();
    renderPage();

    await openMenuOf(user, 'Bruno Lima');
    await user.click(screen.getByRole('button', { name: 'Remover' }));
    await user.click(cancelButton(screen.getByRole('alertdialog')));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(api.delete).not.toHaveBeenCalled();
    expect(screen.getByText('Bruno Lima')).toBeInTheDocument();
  });

  it('cancels a pending invite only after the DS ConfirmDialog, with DELETE /trainer/collaborators/:id', async () => {
    const user = userEvent.setup();
    renderPage();

    await openMenuOf(user, 'carol@exemplo.com');
    await user.click(screen.getByRole('button', { name: 'Cancelar convite' }));

    const confirmDialog = screen.getByRole('alertdialog');
    expect(confirmDialog).toHaveTextContent(/carol@exemplo\.com/);
    await user.click(confirmButton(confirmDialog));

    await waitFor(() => expect(callsTo(api.delete, '/trainer/collaborators/c-2')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText('carol@exemplo.com')).not.toBeInTheDocument());
  });

  it('shows error.userMessage in a toast and keeps the collaborator when removing fails', async () => {
    const user = userEvent.setup();
    renderPage();
    await findMenuOf('Bruno Lima');
    api.delete.mockRejectedValueOnce(apiError(404, 'collaborator.notFound', 'Colaborador não encontrado.'));

    await openMenuOf(user, 'Bruno Lima');
    await user.click(screen.getByRole('button', { name: 'Remover' }));
    await user.click(confirmButton(screen.getByRole('alertdialog')));

    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Colaborador não encontrado.', 'error'));
    expect(screen.getByText('Bruno Lima')).toBeInTheDocument();
  });

  it('shows only the Diamond lock when there is no collaborator left', async () => {
    mockCollaboratorsServer(api, { team: [] });
    const { container } = renderPage();

    await waitFor(() => expect(container.querySelector('.empty-block')).not.toBeNull());
    await waitFor(() => expect(api.get).toHaveBeenCalled());

    const emptyBlocks = container.querySelectorAll('.empty-block');
    expect(emptyBlocks).toHaveLength(1);
    expect(within(emptyBlocks[0]).getByRole('heading', { name: LOCK_TITLE })).toBeInTheDocument();
    expect(screen.queryByText('Sem colaboradores ainda')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Ações de/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Convidar/ })).not.toBeInTheDocument();
  });
});
