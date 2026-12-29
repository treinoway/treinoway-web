import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { render, screen, waitFor, within } from '../../test/test-utils';
import Collaborators from './Collaborators';
import { CollaborationProvider } from '../../contexts/CollaborationContext';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import {
  apiError,
  makeCollaboration,
  makeCollaborator,
  makePendingCollaborator,
} from '../../test/collaborationFixtures';
import { callsTo, mockCollaboratorsServer, signedInAs } from '../../test/collaboratorsServer';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const BRUNO = makeCollaborator();
const CAROL = makePendingCollaborator();
const EXPIRED = makePendingCollaborator({ id: 'c-3', email: 'davi@exemplo.com', status: 'EXPIRED' });
const ANA = makeCollaboration({ id: 'collab-1', owner: { name: 'Ana Costa', avatarUrl: null } });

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

// Signs in a user with `roles` and, for trainers, a plan on `tier`.
const signIn = (options) => vi.mocked(useAuth).mockReturnValue(signedInAs(options));

// Table row of the collaborator shown as `name`.
const rowOf = (name) => screen.getByRole('row', { name: new RegExp(name) });

// Opens the row menu of `row` and returns the trigger.
const openRowMenu = async (user, row) => {
  const trigger = within(row).getByRole('button', { name: /^Ações/ });
  await user.click(trigger);
  return trigger;
};

// Runs a row action: a direct button of the row/screen when there is one, else the item of the row menu.
const chooseAction = async (user, scope, name) => {
  const direct = within(scope).queryByRole('button', { name });
  if (direct) {
    await user.click(direct);
    return;
  }
  await user.click(within(scope).getByRole('button', { name: /^Ações/ }));
  await user.click(screen.getByRole('button', { name }));
};

// Element holding the "Onde colaboro" entry of the owner `name` (its row, list item or card).
const entryOf = (name) => screen.getByText(name).closest('tr, li, article, .card') ?? document.body;

// Confirm button of the DS ConfirmDialog (the last of its actions).
const confirmButton = (confirmDialog) => within(confirmDialog).getAllByRole('button').at(-1);

// Cancel button of the DS ConfirmDialog (the first of its actions).
const cancelButton = (confirmDialog) => within(confirmDialog).getAllByRole('button')[0];

describe('Collaborators page', () => {
  let showToast;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    signIn({ roles: ['TRAINER'], tier: 'DIAMOND' });
    mockCollaboratorsServer(api, { team: [BRUNO, CAROL, EXPIRED], mine: [ANA] });
  });

  describe('DIAMOND owner (criterion 19)', () => {
    it('shows the page header with the title and a primary "Convidar" action', async () => {
      const { container } = renderPage();

      const pageHeader = container.querySelector('.page-header, .ds-page-header');
      expect(pageHeader).not.toBeNull();
      expect(within(pageHeader).getByRole('heading', { level: 1, name: 'Colaboradores' })).toBeInTheDocument();
      const invite = within(pageHeader).getByRole('button', { name: /^Convidar/ });
      expect(invite).toHaveClass('btn--primary');
      await waitFor(() => expect(invite).toBeEnabled());
    });

    it('splits "Minha equipe" and "Onde colaboro" in DS Tabs, opening on "Minha equipe"', async () => {
      renderPage();

      const tabs = await screen.findByRole('tablist');
      expect(tabs).toHaveClass('ds-tabs');
      expect(within(tabs).getByRole('tab', { name: /Minha equipe/ })).toHaveAttribute('aria-selected', 'true');
      expect(within(tabs).getByRole('tab', { name: /Onde colaboro/ })).toHaveAttribute('aria-selected', 'false');
    });

    it('lists the collaborators in a DS ListTable with avatar, name or e-mail, status Badge and access summary', async () => {
      renderPage();

      const listTable = await screen.findByRole('table');
      expect(listTable).toHaveClass('library-table');
      expect(callsTo(api.get, '/trainer/collaborators')).toHaveLength(1);

      const bruno = rowOf('Bruno Lima');
      expect(bruno.querySelector('.avatar')).not.toBeNull();
      const brunoBadge = within(bruno).getByText('Ativo');
      expect(brunoBadge).toHaveClass('badge');
      expect(bruno).toHaveTextContent(/Alunos/);
      expect(bruno).toHaveTextContent(/Financeiro/);

      const carol = rowOf('carol@exemplo.com');
      expect(carol.querySelector('.avatar')).not.toBeNull();
      expect(within(carol).getByText('Pendente')).toHaveClass('badge');
      expect(carol).toHaveTextContent(/Biblioteca/);

      expect(within(rowOf('davi@exemplo.com')).getByText('Expirado')).toHaveClass('badge');
    });

    it('offers "Editar acesso", "Ver atividade" and "Remover" in the row menu of an active collaborator', async () => {
      const user = userEvent.setup();
      renderPage();
      await screen.findByRole('table');

      const trigger = await openRowMenu(user, rowOf('Bruno Lima'));

      expect(trigger.closest('.row-menu')).not.toBeNull();
      expect(screen.getByRole('button', { name: 'Editar acesso' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Ver atividade' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Remover' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Reenviar' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Cancelar convite' })).not.toBeInTheDocument();
    });

    it('offers "Editar acesso", "Reenviar" and "Cancelar convite" in the row menu of a pending invite', async () => {
      const user = userEvent.setup();
      renderPage();
      await screen.findByRole('table');

      const trigger = await openRowMenu(user, rowOf('carol@exemplo.com'));

      expect(trigger.closest('.row-menu')).not.toBeNull();
      expect(screen.getByRole('button', { name: 'Editar acesso' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Reenviar' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Cancelar convite' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Remover' })).not.toBeInTheDocument();
    });

    it('shows a DS EmptyBlock and keeps "Convidar" when there is no collaborator yet', async () => {
      mockCollaboratorsServer(api, { team: [] });
      const { container } = renderPage();

      await waitFor(() => expect(container.querySelector('.empty-block')).not.toBeNull());
      const emptyBlock = container.querySelector('.empty-block');
      expect(emptyBlock).not.toHaveTextContent(/Diamond/i);
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /^Convidar/ }).length).toBeGreaterThan(0);
    });

    it('shows a loading state, not the empty state, while the list is on its way', () => {
      api.get.mockImplementation(() => new Promise(() => {}));
      const { container } = renderPage();

      const loading = screen.queryByRole('status', { name: /Carregando/i }) ?? screen.queryByText(/Carregando/i);
      expect(loading).not.toBeNull();
      expect(container.querySelector('.empty-block')).toBeNull();
    });

    it('shows the API message when the list fails to load', async () => {
      api.get.mockImplementation((url) => (String(url).startsWith('/trainer/collaborators')
        ? Promise.reject(apiError(500, 'server.error', 'Não foi possível carregar os colaboradores.'))
        : Promise.resolve({ data: { items: [], invites: [] } })));
      renderPage();

      expect(await screen.findByText('Não foi possível carregar os colaboradores.')).toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });
  });

  describe('trainer below DIAMOND (criterion 19)', () => {
    it('shows a DS EmptyBlock saying it is a Diamond feature, with a button to the plans', async () => {
      const user = userEvent.setup();
      signIn({ roles: ['TRAINER'], tier: 'PLATINUM' });
      const { container } = renderPage();

      await waitFor(() => expect(container.querySelector('.empty-block')).not.toBeNull());
      const emptyBlock = container.querySelector('.empty-block');
      expect(emptyBlock).toHaveTextContent(/Diamond/i);
      expect(screen.queryByRole('button', { name: /^Convidar/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();

      await user.click(within(emptyBlock).getByRole('button'));

      expect(screen.getByLabelText('location')).toHaveTextContent('/assinatura');
    });
  });

  describe('user without the trainer role (criterion 19)', () => {
    it('sees only "Onde colaboro", with no team tab, no invite and no team request', async () => {
      signIn({ roles: [] });
      renderPage();

      expect(await screen.findByText('Ana Costa')).toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: /Minha equipe/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Convidar/ })).not.toBeInTheDocument();
      expect(callsTo(api.get, '/trainer/collaborators')).toHaveLength(0);
    });
  });

  describe('remove and cancel (criterion 21)', () => {
    it('asks in a DS ConfirmDialog before removing an active collaborator, then sends DELETE', async () => {
      const user = userEvent.setup();
      renderPage();
      await screen.findByRole('table');

      await openRowMenu(user, rowOf('Bruno Lima'));
      await user.click(screen.getByRole('button', { name: 'Remover' }));

      const confirmDialog = screen.getByRole('alertdialog');
      expect(confirmDialog).toHaveTextContent(/Bruno Lima/);
      expect(api.delete).not.toHaveBeenCalled();
      await user.click(confirmButton(confirmDialog));

      await waitFor(() => expect(callsTo(api.delete, '/trainer/collaborators/c-1')).toHaveLength(1));
      await waitFor(() => expect(screen.queryByRole('row', { name: /Bruno Lima/ })).not.toBeInTheDocument());
    });

    it('keeps the collaborator when the ConfirmDialog is cancelled', async () => {
      const user = userEvent.setup();
      renderPage();
      await screen.findByRole('table');

      await openRowMenu(user, rowOf('Bruno Lima'));
      await user.click(screen.getByRole('button', { name: 'Remover' }));
      await user.click(cancelButton(screen.getByRole('alertdialog')));

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(api.delete).not.toHaveBeenCalled();
      expect(rowOf('Bruno Lima')).toBeInTheDocument();
    });

    it('asks in a DS ConfirmDialog before cancelling a pending invite, then sends DELETE', async () => {
      const user = userEvent.setup();
      renderPage();
      await screen.findByRole('table');

      await openRowMenu(user, rowOf('carol@exemplo.com'));
      await user.click(screen.getByRole('button', { name: 'Cancelar convite' }));

      const confirmDialog = screen.getByRole('alertdialog');
      expect(confirmDialog).toHaveTextContent(/carol@exemplo\.com/);
      await user.click(confirmButton(confirmDialog));

      await waitFor(() => expect(callsTo(api.delete, '/trainer/collaborators/c-2')).toHaveLength(1));
      await waitFor(() => expect(screen.queryByRole('row', { name: /carol@exemplo\.com/ })).not.toBeInTheDocument());
    });

    it('shows the API message in a toast when removing fails, keeping the row', async () => {
      const user = userEvent.setup();
      renderPage();
      await screen.findByRole('table');
      api.delete.mockRejectedValueOnce(apiError(404, 'collaborator.notFound', 'Colaborador não encontrado.'));

      await openRowMenu(user, rowOf('Bruno Lima'));
      await user.click(screen.getByRole('button', { name: 'Remover' }));
      await user.click(confirmButton(screen.getByRole('alertdialog')));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Colaborador não encontrado.', 'error'));
      expect(rowOf('Bruno Lima')).toBeInTheDocument();
    });
  });

  describe('"Onde colaboro" (criterion 28)', () => {
    it('lists the active collaborations by owner and leaves one after a DS ConfirmDialog', async () => {
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByRole('tab', { name: /Onde colaboro/ }));
      expect(await screen.findByText('Ana Costa')).toBeInTheDocument();
      await chooseAction(user, entryOf('Ana Costa'), /^Sair/);

      const confirmDialog = screen.getByRole('alertdialog');
      expect(confirmDialog).toHaveTextContent(/Ana Costa/);
      await user.click(confirmButton(confirmDialog));

      await waitFor(() => expect(callsTo(api.delete, '/my/collaborations/collab-1')).toHaveLength(1));
      await waitFor(() => expect(screen.queryByText('Ana Costa')).not.toBeInTheDocument());
    });

    it('stays in the collaboration when leaving is cancelled', async () => {
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByRole('tab', { name: /Onde colaboro/ }));
      await screen.findByText('Ana Costa');
      await chooseAction(user, entryOf('Ana Costa'), /^Sair/);
      await user.click(cancelButton(screen.getByRole('alertdialog')));

      expect(api.delete).not.toHaveBeenCalled();
      expect(screen.getByText('Ana Costa')).toBeInTheDocument();
    });
  });
});
