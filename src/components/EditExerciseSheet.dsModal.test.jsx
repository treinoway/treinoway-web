import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../test/test-utils';
import Modal from './ds/Modal';
import EditExerciseSheet from './EditExerciseSheet';

vi.mock('./ds/Modal', async (importOriginal) => {
  const actual = await importOriginal();
  return { default: vi.fn(actual.default) };
});

const SNAPSHOT = {
  id: 'junction-1',
  type: 'strength',
  sets: 4,
  repetitions: { min: 10, max: 10 },
  duration: null,
  restInterval: 60,
  hasLoad: true,
  suggestedLoad: 20,
  notes: '',
};

// Renders the sheet with an unrelated button before it, so focus leaving the dialog is observable.
const renderSheet = (props = {}) => {
  const handlers = { onSubmit: vi.fn().mockResolvedValue(), onClose: vi.fn(), onLightDiscard: vi.fn() };
  render(
    <>
      <button type="button">Fora do diálogo</button>
      <EditExerciseSheet snapshot={SNAPSHOT} exerciseName="Supino reto" {...handlers} {...props} />
    </>,
  );
  return handlers;
};

// Makes three fields dirty, enough to require the discard confirmation.
const makeHeavyEdits = async (user) => {
  await user.click(screen.getByRole('button', { name: /aumentar séries/i }));
  await user.click(screen.getByRole('button', { name: /aumentar descanso/i }));
  await user.click(screen.getByRole('button', { name: /aumentar carga/i }));
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe('EditExerciseSheet — DS Modal', () => {
  it('renders as the DS Modal dialog, not the legacy bottom sheet', () => {
    renderSheet();

    const dialog = screen.getByRole('dialog');
    expect(Modal).toHaveBeenCalled();
    expect(dialog).toHaveClass('ds-modal');
    expect(dialog.closest('.bottom-sheet')).toBeNull();
    expect(document.querySelector('.bottom-sheet')).toBeNull();
  });

  it('keeps the exercise name as the dialog title', () => {
    renderSheet();

    expect(within(screen.getByRole('dialog')).getByRole('heading', { name: /Supino reto/ })).toBeInTheDocument();
  });

  it('puts "Salvar" in the fixed modal footer, outside the scrolling body', () => {
    renderSheet();

    const save = within(screen.getByRole('dialog')).getByRole('button', { name: /^Salvar$/ });
    expect(save.closest('.ds-modal__footer')).not.toBeNull();
    expect(save.closest('.ds-modal__body')).toBeNull();
  });

  it('"Salvar" in the footer still submits the form', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderSheet();

    await user.click(screen.getByRole('button', { name: /^Salvar$/ }));

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ sets: 4, restInterval: 60, suggestedLoad: 20 }));
  });

  it('has a header close button named "Fechar" that closes a clean sheet once', async () => {
    const user = userEvent.setup();
    const { onClose } = renderSheet();

    const close = within(screen.getByRole('dialog')).getByRole('button', { name: 'Fechar' });
    expect(close.closest('.ds-modal__header')).not.toBeNull();
    await user.click(close);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Escape closes a clean sheet exactly once', async () => {
    const user = userEvent.setup();
    const { onClose } = renderSheet();

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Escape with heavy edits asks to discard instead of closing', async () => {
    const user = userEvent.setup();
    const { onClose } = renderSheet();
    await makeHeavyEdits(user);

    await user.keyboard('{Escape}');

    expect(screen.getByText(/descartar alterações\?/i)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('a tap outside the dialog closes a clean sheet', async () => {
    const user = userEvent.setup();
    const { onClose } = renderSheet();

    await user.click(screen.getByRole('dialog').parentElement);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('traps Tab inside the dialog', async () => {
    const user = userEvent.setup();
    renderSheet();
    const dialog = screen.getByRole('dialog');
    screen.getByRole('button', { name: /^Salvar$/ }).focus();

    await user.tab();

    expect(dialog).toContainElement(document.activeElement);
  });
});
