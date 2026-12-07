import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../test/test-utils';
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

// The DS Modal dialog of the form.
const modalDialog = () => screen.getByRole('dialog');

// The footer "Cancelar" button of the modal.
const footerCancel = () => within(modalDialog()).getByRole('button', { name: 'Cancelar' });

// Types a name so the form becomes dirty.
const makeDirty = async (user) => {
  await user.type(screen.getByLabelText(/nome/i), 'Supino reto');
};

// The discard confirmation (DS ConfirmDialog).
const discardDialog = () => screen.getByRole('alertdialog', { name: DISCARD_MESSAGE });

beforeEach(() => {
  vi.clearAllMocks();
  useToast.mockReturnValue({ showToast: vi.fn() });
  api.get.mockResolvedValue({ data: { data: [] } });
});

describe('CreateExerciseTemplateModal — footer Cancelar', () => {
  it('closes a pristine create form directly, without asking', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();

    await user.click(footerCancel());

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('closes an untouched edit form directly, without asking', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal({ exerciseTemplate: { id: 10, name: 'Supino', type: 'strength' } });

    await user.click(footerCancel());

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('on a dirty form opens the "Descartar alterações?" dialog instead of closing', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();
    await makeDirty(user);

    await user.click(footerCancel());

    const dialog = discardDialog();
    expect(within(dialog).getByRole('button', { name: 'Descartar' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Continuar editando' })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('"Descartar" after a dirty Cancelar closes the modal without saving', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();
    await makeDirty(user);
    await user.click(footerCancel());

    await user.click(within(discardDialog()).getByRole('button', { name: 'Descartar' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(api.post).not.toHaveBeenCalled();
  });

  it('"Continuar editando" after a dirty Cancelar keeps the modal open with the typed name', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();
    await makeDirty(user);
    await user.click(footerCancel());

    await user.click(within(discardDialog()).getByRole('button', { name: 'Continuar editando' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(within(modalDialog()).getByLabelText(/nome/i)).toHaveValue('Supino reto');
  });
});
