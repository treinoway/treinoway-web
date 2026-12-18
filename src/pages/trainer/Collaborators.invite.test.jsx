import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen, waitFor, within } from '../../test/test-utils';
import Collaborators from './Collaborators';
import { CollaborationProvider } from '../../contexts/CollaborationContext';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import {
  COLLABORATION_AREAS,
  apiError,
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

const AREA_LABELS = {
  students: /Alunos/,
  library: /Biblioteca/,
  anamneses: /Anamneses/,
  feedbacks: /Feedback/,
  challenges: /Desafios|Campeonatos/,
  ai: /iArnold/,
  finance: /Financeiro/,
};

// Renders /colaboradores inside the collaboration provider.
const renderPage = () => render(
  <MemoryRouter initialEntries={['/colaboradores']}>
    <CollaborationProvider>
      <Routes>
        <Route path="/colaboradores" element={<Collaborators />} />
      </Routes>
    </CollaborationProvider>
  </MemoryRouter>,
);

// The "Convidar" button of the page header.
const inviteButton = () => screen.getAllByRole('button', { name: /^Convidar/ })[0];

// Opens the invite Modal from the page and returns it.
const openInviteModal = async (user) => {
  await waitFor(() => expect(inviteButton()).toBeEnabled());
  await user.click(inviteButton());
  return screen.findByRole('dialog');
};

// The Segmented control of `area` inside `modal`.
const segmentedOf = (modal, area) => within(modal).getByRole('tablist', { name: AREA_LABELS[area] });

// Picks the option `label` of the Segmented control of `area`.
const pickLevel = (user, modal, area, label) => user.click(within(segmentedOf(modal, area)).getByRole('tab', { name: label }));

// Submit button of the access Modal (invite or save).
const submitButton = (modal) => within(modal).getByRole('button', { name: /Enviar convite|Convidar|Salvar/ });

// Asserts `permissions` grants exactly `expected`, every other area being `none` or absent.
const expectPermissions = (permissions, expected) => {
  COLLABORATION_AREAS.forEach((area) => {
    const allowed = expected[area] ? [expected[area]] : ['none', undefined];
    expect(allowed).toContain(permissions[area]);
  });
};

// Fills the e-mail and the levels of the invite Modal and sends it.
const sendInvite = async (user, modal, email = 'nova@exemplo.com') => {
  await user.type(within(modal).getByLabelText('E-mail'), email);
  await pickLevel(user, modal, 'students', 'Editar');
  await pickLevel(user, modal, 'library', 'Editar');
  await pickLevel(user, modal, 'anamneses', 'Ver');
  await pickLevel(user, modal, 'ai', 'Usar');
  await user.click(submitButton(modal));
};

// Runs the row-menu item `item` of the collaborator shown as `name`.
const chooseRowItem = async (user, name, item) => {
  const row = await screen.findByRole('row', { name: new RegExp(name) });
  await user.click(within(row).getByRole('button', { name: /^Ações/ }));
  await user.click(screen.getByRole('button', { name: item }));
};

describe('Collaborators — invite and access Modal (criterion 20)', () => {
  let showToast;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(useAuth).mockReturnValue(signedInAs({ roles: ['TRAINER'], tier: 'DIAMOND' }));
    mockCollaboratorsServer(api, { team: [BRUNO, CAROL] });
  });

  it('opens a DS Modal with a DS e-mail field and one DS Segmented per area', async () => {
    const user = userEvent.setup();
    renderPage();

    const modal = await openInviteModal(user);

    expect(modal).toHaveClass('ds-modal');
    const email = within(modal).getByLabelText('E-mail');
    expect(email).toHaveClass('input');
    expect(email.closest('.field')).not.toBeNull();
    COLLABORATION_AREAS.forEach((area) => {
      const segmented = segmentedOf(modal, area);
      expect(segmented).toHaveClass('segmented');
      expect(within(segmented).getByRole('tab', { name: 'Sem acesso' })).toHaveAttribute('aria-selected', 'true');
    });
  });

  it('offers "Sem acesso / Ver / Editar" per area and only "Sem acesso / Usar" for iArnold', async () => {
    const user = userEvent.setup();
    renderPage();

    const modal = await openInviteModal(user);

    const levelsOf = (area) => within(segmentedOf(modal, area)).getAllByRole('tab').map((tab) => tab.textContent.trim());
    COLLABORATION_AREAS.filter((area) => area !== 'ai')
      .forEach((area) => expect(levelsOf(area)).toEqual(['Sem acesso', 'Ver', 'Editar']));
    expect(levelsOf('ai')).toEqual(['Sem acesso', 'Usar']);
  });

  it('sends POST /trainer/collaborators with the e-mail and the picked level per area', async () => {
    const user = userEvent.setup();
    renderPage();
    const modal = await openInviteModal(user);

    await sendInvite(user, modal);

    await waitFor(() => expect(callsTo(api.post, '/trainer/collaborators')).toHaveLength(1));
    const [, body] = callsTo(api.post, '/trainer/collaborators')[0];
    expect(body.email).toBe('nova@exemplo.com');
    expectPermissions(body.permissions, { students: 'edit', library: 'edit', anamneses: 'view', ai: 'edit' });
  });

  it('closes the Modal and lists the new pending invite after it is sent', async () => {
    const user = userEvent.setup();
    renderPage();
    const modal = await openInviteModal(user);

    await sendInvite(user, modal);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByRole('row', { name: /nova@exemplo\.com/ })).toBeInTheDocument();
    expect(showToast).toHaveBeenCalledWith(expect.any(String), 'success');
  });

  it.each([
    [409, 'collaborator.limitReached', 'Você já tem 5 colaboradores.'],
    [409, 'collaborator.invite.alreadyExists', 'Este e-mail já foi convidado.'],
    [422, 'collaborator.invite.selfInvite', 'Você não pode convidar a si mesmo.'],
  ])('keeps the Modal open and shows the API message on %s %s', async (status, messageCode, userMessage) => {
    const user = userEvent.setup();
    renderPage();
    const modal = await openInviteModal(user);
    api.post.mockRejectedValueOnce(apiError(status, messageCode, userMessage));

    await sendInvite(user, modal);

    expect(await within(modal).findByText(userMessage)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBe(modal);
  });

  it('does not send an invite without a valid e-mail', async () => {
    const user = userEvent.setup();
    renderPage();
    const modal = await openInviteModal(user);

    await sendInvite(user, modal, 'nao-e-email');

    expect(callsTo(api.post, '/trainer/collaborators')).toHaveLength(0);
    expect(screen.getByRole('dialog')).toBe(modal);
  });

  it('sends nothing when the Modal is closed', async () => {
    const user = userEvent.setup();
    renderPage();
    const modal = await openInviteModal(user);

    await user.type(within(modal).getByLabelText('E-mail'), 'nova@exemplo.com');
    await user.click(within(modal).getByRole('button', { name: 'Fechar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('disables "Convidar" and shows the cap when the owner already has 5 pending or active collaborators', async () => {
    const team = Array.from({ length: 5 }, (_, index) => makeCollaborator({
      id: `c-${index}`,
      email: `pessoa${index}@exemplo.com`,
      collaborator: { name: `Pessoa ${index}`, avatarUrl: null },
    }));
    mockCollaboratorsServer(api, { team });
    renderPage();

    await screen.findByRole('row', { name: /Pessoa 4/ });

    expect(inviteButton()).toBeDisabled();
    expect(screen.getByText(/5\s*(\/|de)\s*5/)).toBeInTheDocument();
  });

  it('keeps "Convidar" enabled below the cap', async () => {
    renderPage();

    await screen.findByRole('row', { name: /Bruno Lima/ });

    expect(inviteButton()).toBeEnabled();
  });
});

describe('Collaborators — edit access and resend (criterion 20)', () => {
  let showToast;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(useAuth).mockReturnValue(signedInAs({ roles: ['TRAINER'], tier: 'DIAMOND' }));
    mockCollaboratorsServer(api, { team: [BRUNO, CAROL] });
  });

  it('opens the DS Modal with the current levels and sends PATCH with the new permissions', async () => {
    const user = userEvent.setup();
    renderPage();

    await chooseRowItem(user, 'Bruno Lima', 'Editar acesso');
    const modal = await screen.findByRole('dialog');

    expect(modal).toHaveClass('ds-modal');
    expect(within(segmentedOf(modal, 'students')).getByRole('tab', { name: 'Editar' })).toHaveAttribute('aria-selected', 'true');
    expect(within(segmentedOf(modal, 'finance')).getByRole('tab', { name: 'Ver' })).toHaveAttribute('aria-selected', 'true');
    await pickLevel(user, modal, 'finance', 'Editar');
    await user.click(submitButton(modal));

    await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(1));
    const [url, body] = api.patch.mock.calls[0];
    expect(url).toBe('/trainer/collaborators/c-1');
    expectPermissions(body.permissions, { students: 'edit', finance: 'edit' });
    expect(api.post).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('resends a pending invite with POST /trainer/collaborators/:id/resend and confirms it', async () => {
    const user = userEvent.setup();
    renderPage();

    await chooseRowItem(user, 'carol@exemplo.com', 'Reenviar');

    await waitFor(() => expect(callsTo(api.post, '/trainer/collaborators/c-2/resend')).toHaveLength(1));
    await waitFor(() => expect(showToast).toHaveBeenCalledWith(expect.any(String), 'success'));
  });

  it('shows the API message when a resend is refused', async () => {
    const user = userEvent.setup();
    renderPage();
    api.post.mockRejectedValueOnce(apiError(429, 'collaborator.invite.resendCooldown', 'Aguarde para reenviar o convite.', { retryAfterSeconds: 1800 }));

    await chooseRowItem(user, 'carol@exemplo.com', 'Reenviar');

    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Aguarde para reenviar o convite.', 'error'));
  });
});
