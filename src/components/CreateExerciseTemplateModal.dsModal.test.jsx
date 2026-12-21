import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../test/test-utils';
import Modal from './ds/Modal';
import CreateExerciseTemplateModal from './CreateExerciseTemplateModal';
import { useToast } from '../contexts/ToastContext';

vi.mock('./ds/Modal', async (importOriginal) => {
  const actual = await importOriginal();
  return { default: vi.fn(actual.default) };
});
vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn().mockResolvedValue({ data: { data: [] } }), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

// Renders the open modal with an unrelated button before it, so focus leaving the dialog is observable.
const renderModal = (props = {}) => {
  const onClose = vi.fn();
  render(
    <>
      <button type="button">Fora do diálogo</button>
      <CreateExerciseTemplateModal open onClose={onClose} onSuccess={vi.fn()} {...props} />
    </>,
  );
  return { onClose };
};

beforeEach(() => {
  vi.clearAllMocks();
  useToast.mockReturnValue({ showToast: vi.fn() });
});

describe('CreateExerciseTemplateModal — DS Modal', () => {
  it('renders as the DS Modal dialog named by its title, not the legacy bottom sheet', () => {
    renderModal();

    const dialog = screen.getByRole('dialog', { name: 'Criar exercício' });
    expect(Modal).toHaveBeenCalled();
    expect(dialog).toHaveClass('ds-modal');
    expect(document.querySelector('.bottom-sheet')).toBeNull();
  });

  it('is named "Editar exercício" when editing a template', () => {
    renderModal({ exerciseTemplate: { id: 10, name: 'Supino', type: 'strength' } });

    expect(screen.getByRole('dialog', { name: 'Editar exercício' })).toHaveClass('ds-modal');
  });

  it('has a header close button named "Fechar"', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();

    const close = within(screen.getByRole('dialog')).getByRole('button', { name: 'Fechar' });
    expect(close.closest('.ds-modal__header')).not.toBeNull();
    await user.click(close);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Escape closes the modal', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a tap outside the dialog closes the modal', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();

    await user.click(screen.getByRole('dialog').parentElement);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a tap inside the form does not close the modal', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();

    await user.click(screen.getByLabelText(/nome/i));

    expect(onClose).not.toHaveBeenCalled();
  });

  it('traps Tab inside the dialog', async () => {
    const user = userEvent.setup();
    renderModal();
    const dialog = screen.getByRole('dialog');
    const focusable = within(dialog).getAllByRole('button').filter((button) => !button.disabled);
    focusable[focusable.length - 1].focus();

    await user.tab();

    expect(dialog).toContainElement(document.activeElement);
  });

  it('renders nothing when closed', () => {
    renderModal({ open: false });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
