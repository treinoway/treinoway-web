import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import CollaboratorAccessModal from './CollaboratorAccessModal';
import { apiError, makeCollaborator, makePermissions } from '../../test/collaborationFixtures';

const AI_READY = Object.freeze({ students: 'edit', library: 'edit', anamneses: 'view' });

const FULL_EDITOR = makeCollaborator({ permissions: makePermissions({ ...AI_READY, ai: 'edit' }) });

const AI_HINT = /^(?=.*Alunos)(?=.*Biblioteca)(?=.*Anamneses)/;

// Renders the Modal in invite mode (no collaborator).
const renderInvite = ({ onSubmit = vi.fn().mockResolvedValue(undefined), onClose = vi.fn() } = {}) => {
  render(<CollaboratorAccessModal onSubmit={onSubmit} onClose={onClose} />);
  return { onSubmit, onClose };
};

// Renders the Modal in edit mode for `collaborator`.
const renderEdit = ({ collaborator = FULL_EDITOR, onSubmit = vi.fn().mockResolvedValue(undefined), onClose = vi.fn() } = {}) => {
  render(<CollaboratorAccessModal collaborator={collaborator} name="Bruno Lima" onSubmit={onSubmit} onClose={onClose} />);
  return { onSubmit, onClose };
};

// Segmented of one area, found by its area name.
const areaControl = (area) => screen.getByRole('tablist', { name: area });

// One option of the Segmented of `area`.
const levelOption = (area, level) => within(areaControl(area)).getByRole('tab', { name: level });

// Option currently selected in the Segmented of `area`.
const selectedLevel = (area) => within(areaControl(area)).getByRole('tab', { selected: true });

// Picks `level` in the Segmented of `area`.
const pickLevel = (user, area, level) => user.click(levelOption(area, level));

// Picks Alunos "Editar", Biblioteca "Editar" and Anamneses `anamnesesLevel` (the iArnold prerequisites).
const pickAiPrerequisites = async (user, anamnesesLevel = 'Ver') => {
  await pickLevel(user, 'Alunos', 'Editar');
  await pickLevel(user, 'Biblioteca', 'Editar');
  await pickLevel(user, 'Anamneses', anamnesesLevel);
};

// Types a valid e-mail and sends the invite.
const sendInvite = async (user) => {
  await user.type(screen.getByLabelText('E-mail'), 'bruno@exemplo.com');
  await user.click(screen.getByRole('button', { name: 'Enviar convite' }));
};

describe('CollaboratorAccessModal — iArnold requires Alunos and Biblioteca at "Editar" and Anamneses at least "Ver"', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('disables "Usar" of iArnold and shows the hint when inviting with every area at "Sem acesso"', () => {
    renderInvite();

    expect(levelOption('iArnold', 'Usar')).toBeDisabled();
    expect(levelOption('iArnold', 'Sem acesso')).toBeEnabled();
    expect(selectedLevel('iArnold')).toHaveTextContent('Sem acesso');
    expect(screen.getByText(AI_HINT)).toBeInTheDocument();
  });

  it('keeps "Usar" disabled while only Alunos is at "Editar"', async () => {
    const user = userEvent.setup();
    renderInvite();

    await pickLevel(user, 'Alunos', 'Editar');

    expect(levelOption('iArnold', 'Usar')).toBeDisabled();
    expect(screen.getByText(AI_HINT)).toBeInTheDocument();
  });

  it('keeps "Usar" disabled while only Biblioteca is at "Editar"', async () => {
    const user = userEvent.setup();
    renderInvite();

    await pickLevel(user, 'Biblioteca', 'Editar');

    expect(levelOption('iArnold', 'Usar')).toBeDisabled();
    expect(screen.getByText(AI_HINT)).toBeInTheDocument();
  });

  it('keeps "Usar" disabled while Alunos and Biblioteca are at "Editar" but Anamneses is at "Sem acesso"', async () => {
    const user = userEvent.setup();
    renderInvite();

    await pickLevel(user, 'Alunos', 'Editar');
    await pickLevel(user, 'Biblioteca', 'Editar');

    expect(selectedLevel('Anamneses')).toHaveTextContent('Sem acesso');
    expect(levelOption('iArnold', 'Usar')).toBeDisabled();
    expect(screen.getByText(AI_HINT)).toBeInTheDocument();
  });

  it('keeps "Usar" disabled while Alunos and Anamneses are granted but Biblioteca is at "Ver"', async () => {
    const user = userEvent.setup();
    renderInvite();

    await pickLevel(user, 'Alunos', 'Editar');
    await pickLevel(user, 'Biblioteca', 'Ver');
    await pickLevel(user, 'Anamneses', 'Editar');

    expect(levelOption('iArnold', 'Usar')).toBeDisabled();
    expect(screen.getByText(AI_HINT)).toBeInTheDocument();
  });

  it('does not select "Usar" when the disabled option is clicked', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderInvite();

    await pickLevel(user, 'Alunos', 'Editar');
    await pickLevel(user, 'Biblioteca', 'Editar');
    await pickLevel(user, 'iArnold', 'Usar');
    await sendInvite(user);

    expect(levelOption('iArnold', 'Usar')).toBeDisabled();
    expect(selectedLevel('iArnold')).toHaveTextContent('Sem acesso');
    expect(onSubmit.mock.calls[0][0].permissions.ai).toBe('none');
  });

  it.each([
    ['Ver', 'view'],
    ['Editar', 'edit'],
  ])('enables "Usar" once Alunos and Biblioteca are at "Editar" and Anamneses at "%s", and invites with ai "edit"', async (anamnesesLabel, anamnesesLevel) => {
    const user = userEvent.setup();
    const { onSubmit } = renderInvite();

    await pickAiPrerequisites(user, anamnesesLabel);

    expect(levelOption('iArnold', 'Usar')).toBeEnabled();
    expect(screen.queryByText(AI_HINT)).not.toBeInTheDocument();

    await pickLevel(user, 'iArnold', 'Usar');
    await sendInvite(user);

    expect(selectedLevel('iArnold')).toHaveTextContent('Usar');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toEqual({
      email: 'bruno@exemplo.com',
      permissions: makePermissions({ students: 'edit', library: 'edit', anamneses: anamnesesLevel, ai: 'edit' }),
    });
  });

  it('switches iArnold back to "Sem acesso" when Biblioteca is lowered while inviting', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderInvite();

    await pickAiPrerequisites(user);
    await pickLevel(user, 'iArnold', 'Usar');
    await pickLevel(user, 'Biblioteca', 'Ver');

    expect(selectedLevel('iArnold')).toHaveTextContent('Sem acesso');
    expect(levelOption('iArnold', 'Usar')).toBeDisabled();
    expect(screen.getByText(AI_HINT)).toBeInTheDocument();

    await sendInvite(user);

    expect(onSubmit.mock.calls[0][0].permissions).toEqual(makePermissions({ students: 'edit', library: 'view', anamneses: 'view', ai: 'none' }));
  });

  it('switches iArnold back to "Sem acesso" when Anamneses is lowered to "Sem acesso" while inviting', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderInvite();

    await pickAiPrerequisites(user);
    await pickLevel(user, 'iArnold', 'Usar');
    await pickLevel(user, 'Anamneses', 'Sem acesso');

    expect(selectedLevel('iArnold')).toHaveTextContent('Sem acesso');
    expect(levelOption('iArnold', 'Usar')).toBeDisabled();
    expect(screen.getByText(AI_HINT)).toBeInTheDocument();

    await sendInvite(user);

    expect(onSubmit.mock.calls[0][0].permissions).toEqual(makePermissions({ students: 'edit', library: 'edit', anamneses: 'none', ai: 'none' }));
  });

  it('enables "Usar" in edit mode when the collaborator has Alunos and Biblioteca at "Editar" and Anamneses at "Ver"', () => {
    renderEdit();

    expect(selectedLevel('iArnold')).toHaveTextContent('Usar');
    expect(levelOption('iArnold', 'Usar')).toBeEnabled();
    expect(screen.queryByText(AI_HINT)).not.toBeInTheDocument();
  });

  it('disables "Usar" in edit mode when the collaborator has Alunos and Biblioteca at "Editar" but no Anamneses', () => {
    renderEdit({ collaborator: makeCollaborator({ permissions: makePermissions({ students: 'edit', library: 'edit' }) }) });

    expect(selectedLevel('iArnold')).toHaveTextContent('Sem acesso');
    expect(levelOption('iArnold', 'Usar')).toBeDisabled();
    expect(screen.getByText(AI_HINT)).toBeInTheDocument();
  });

  it('switches iArnold back to "Sem acesso" and saves ai "none" when Alunos is lowered to "Ver"', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderEdit();

    await pickLevel(user, 'Alunos', 'Ver');

    expect(selectedLevel('iArnold')).toHaveTextContent('Sem acesso');
    expect(levelOption('iArnold', 'Usar')).toBeDisabled();
    expect(screen.getByText(AI_HINT)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].permissions).toEqual(makePermissions({ students: 'view', library: 'edit', anamneses: 'view', ai: 'none' }));
  });

  it('switches iArnold back to "Sem acesso" and saves ai "none" when Biblioteca is lowered to "Sem acesso"', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderEdit();

    await pickLevel(user, 'Biblioteca', 'Sem acesso');

    expect(selectedLevel('iArnold')).toHaveTextContent('Sem acesso');
    expect(levelOption('iArnold', 'Usar')).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(onSubmit.mock.calls[0][0].permissions).toEqual(makePermissions({ students: 'edit', library: 'none', anamneses: 'view', ai: 'none' }));
  });

  it('switches iArnold back to "Sem acesso" and saves ai "none" when Anamneses is lowered to "Sem acesso"', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderEdit();

    await pickLevel(user, 'Anamneses', 'Sem acesso');

    expect(selectedLevel('iArnold')).toHaveTextContent('Sem acesso');
    expect(levelOption('iArnold', 'Usar')).toBeDisabled();
    expect(screen.getByText(AI_HINT)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].permissions).toEqual(makePermissions({ students: 'edit', library: 'edit', anamneses: 'none', ai: 'none' }));
  });

  it('keeps iArnold at "Usar" and saves ai "edit" when Anamneses is lowered from "Editar" to "Ver"', async () => {
    const user = userEvent.setup();
    const collaborator = makeCollaborator({ permissions: makePermissions({ ...AI_READY, anamneses: 'edit', ai: 'edit' }) });
    const { onSubmit } = renderEdit({ collaborator });

    await pickLevel(user, 'Anamneses', 'Ver');

    expect(selectedLevel('iArnold')).toHaveTextContent('Usar');
    expect(levelOption('iArnold', 'Usar')).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(onSubmit.mock.calls[0][0].permissions).toEqual(makePermissions({ ...AI_READY, ai: 'edit' }));
  });

  it('saves ai "edit" in edit mode when Alunos and Biblioteca stay at "Editar" and Anamneses at "Ver"', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderEdit({ collaborator: makeCollaborator({ permissions: makePermissions(AI_READY) }) });

    await pickLevel(user, 'iArnold', 'Usar');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(onSubmit.mock.calls[0][0].permissions).toEqual(makePermissions({ ...AI_READY, ai: 'edit' }));
  });

  it('shows error.userMessage when the API rejects the combination with 400 validation.failed', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValueOnce(apiError(400, 'validation.failed', 'Dados inválidos. Verifique os campos.'));
    renderEdit({ onSubmit });

    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Dados inválidos. Verifique os campos.')).toBeInTheDocument();
  });
});
