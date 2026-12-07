import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within, waitFor } from '../test/test-utils';
import CreateExerciseTemplateModal from './CreateExerciseTemplateModal';
import { useToast } from '../contexts/ToastContext';
import api from '../api/axios';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const DISCARD_MESSAGE = /descartar alterações\?/i;

// Renders the open modal and returns its onClose spy.
const renderModal = (props = {}) => {
  const onClose = vi.fn();
  render(<CreateExerciseTemplateModal open onClose={onClose} onSuccess={vi.fn()} {...props} />);
  return { onClose };
};

// The exercise name input.
const nameInput = () => screen.getByLabelText(/nome/i);

// The DS Modal dialog of the form.
const modalDialog = () => screen.getByRole('dialog');

// Taps the scrim around the modal dialog.
const tapScrim = (user) => user.click(modalDialog().parentElement);

// Types a name so the form becomes dirty; focus stays inside the dialog.
const makeDirty = async (user) => {
  await user.type(nameInput(), 'Supino reto');
};

// The discard confirmation (DS ConfirmDialog).
const discardDialog = () => screen.getByRole('alertdialog', { name: DISCARD_MESSAGE });

// Fills the name and submits with a request that never settles, leaving the form saving.
const startPendingSave = async (user) => {
  api.post.mockReturnValue(new Promise(() => {}));
  await makeDirty(user);
  await user.click(within(modalDialog()).getByRole('button', { name: 'Salvar' }));
  await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
};

beforeEach(() => {
  vi.clearAllMocks();
  useToast.mockReturnValue({ showToast: vi.fn() });
  api.get.mockResolvedValue({ data: { data: [] } });
});

describe('CreateExerciseTemplateModal — pristine close', () => {
  it('Escape closes a pristine form without asking', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('a scrim tap closes a pristine form without asking', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();

    await tapScrim(user);

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('Escape closes an untouched edit form without asking', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal({ exerciseTemplate: { id: 10, name: 'Supino', type: 'strength' } });
    nameInput().focus();

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});

describe('CreateExerciseTemplateModal — dirty guard', () => {
  it('Escape on a dirty form asks to discard instead of closing', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();
    await makeDirty(user);

    await user.keyboard('{Escape}');

    const dialog = discardDialog();
    expect(within(dialog).getByRole('button', { name: 'Descartar' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Continuar editando' })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('a scrim tap on a dirty form asks to discard instead of closing', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();
    await makeDirty(user);

    await tapScrim(user);

    expect(discardDialog()).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('the header "Fechar" on a dirty form asks to discard instead of closing', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();
    await makeDirty(user);

    await user.click(within(modalDialog()).getByRole('button', { name: 'Fechar' }));

    expect(discardDialog()).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('an edit form whose name was changed asks to discard on Escape', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal({ exerciseTemplate: { id: 10, name: 'Supino', type: 'strength' } });
    await user.type(nameInput(), ' inclinado');

    await user.keyboard('{Escape}');

    expect(discardDialog()).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('"Descartar" closes the modal', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();
    await makeDirty(user);
    await user.keyboard('{Escape}');

    await user.click(within(discardDialog()).getByRole('button', { name: 'Descartar' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(api.post).not.toHaveBeenCalled();
  });

  it('"Continuar editando" keeps the modal open with the typed values', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();
    await makeDirty(user);
    await tapScrim(user);

    await user.click(within(discardDialog()).getByRole('button', { name: 'Continuar editando' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(modalDialog()).toBeInTheDocument();
    expect(nameInput()).toHaveValue('Supino reto');
  });
});

describe('CreateExerciseTemplateModal — close blocked while saving', () => {
  it('Escape does nothing while the save is pending', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();
    await startPendingSave(user);
    nameInput().focus();

    await user.keyboard('{Escape}');

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(modalDialog()).toBeInTheDocument();
  });

  it('a scrim tap does nothing while the save is pending', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();
    await startPendingSave(user);

    await tapScrim(user);

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(modalDialog()).toBeInTheDocument();
  });

  it('the header "Fechar" is disabled and does nothing while the save is pending', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();
    await startPendingSave(user);
    const close = within(modalDialog()).getByRole('button', { name: 'Fechar' });

    expect(close).toBeDisabled();
    await user.click(close);

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
