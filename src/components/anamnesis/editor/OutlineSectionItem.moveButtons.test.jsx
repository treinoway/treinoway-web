import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '../../../test/test-utils';
import OutlineSectionItem from './OutlineSectionItem';

const SECTION = { id: 's2', title: 'Treino', description: '', questions: [] };
const MIDDLE = { isFirst: false, isLast: false };

const callbacks = {
  onMoveSection: vi.fn(),
  onSelectSection: vi.fn(),
  onSelectQuestion: vi.fn(),
  onDeleteSection: vi.fn(),
  onEditSection: vi.fn(),
  onDeleteQuestion: vi.fn(),
};

// Renders one outline section at `position`, editable unless `isGeneral`.
const renderItem = ({ position = MIDDLE, isGeneral = false } = {}) =>
  render(<OutlineSectionItem section={SECTION} position={position} isGeneral={isGeneral} {...callbacks} />);

// The up or down move button of the "Treino" section.
const moveButton = (direction) => screen.getByRole('button', { name: `Mover seção Treino para ${direction}` });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('OutlineSectionItem — move buttons', () => {
  it('a middle section can move both ways', () => {
    renderItem();

    expect(moveButton('cima')).toBeEnabled();
    expect(moveButton('baixo')).toBeEnabled();
  });

  it('the first section cannot move up', () => {
    renderItem({ position: { isFirst: true, isLast: false } });

    expect(moveButton('cima')).toBeDisabled();
    expect(moveButton('baixo')).toBeEnabled();
  });

  it('the last section cannot move down', () => {
    renderItem({ position: { isFirst: false, isLast: true } });

    expect(moveButton('cima')).toBeEnabled();
    expect(moveButton('baixo')).toBeDisabled();
  });

  it('an only section cannot move at all', () => {
    renderItem({ position: { isFirst: true, isLast: true } });

    expect(moveButton('cima')).toBeDisabled();
    expect(moveButton('baixo')).toBeDisabled();
  });

  it('"para cima" asks to move the section by -1 without selecting it', async () => {
    const user = userEvent.setup();
    renderItem();

    await user.click(moveButton('cima'));

    expect(callbacks.onMoveSection).toHaveBeenCalledWith('s2', -1);
    expect(callbacks.onSelectSection).not.toHaveBeenCalled();
  });

  it('"para baixo" asks to move the section by +1 without selecting it', async () => {
    const user = userEvent.setup();
    renderItem();

    await user.click(moveButton('baixo'));

    expect(callbacks.onMoveSection).toHaveBeenCalledWith('s2', 1);
    expect(callbacks.onSelectSection).not.toHaveBeenCalled();
  });

  it('a disabled end button does not ask to move', async () => {
    const user = userEvent.setup();
    renderItem({ position: { isFirst: true, isLast: false } });

    await user.click(moveButton('cima'));

    expect(callbacks.onMoveSection).not.toHaveBeenCalled();
  });

  it('clicking the section itself still selects it', async () => {
    const user = userEvent.setup();
    renderItem();

    await user.click(screen.getByText('Treino'));

    expect(callbacks.onSelectSection).toHaveBeenCalledWith('s2');
    expect(callbacks.onMoveSection).not.toHaveBeenCalled();
  });

  it('a section of the general anamnesis (reorder not offered) has no move buttons', () => {
    renderItem({ isGeneral: true });

    expect(screen.queryByRole('button', { name: /^Mover seção/ })).not.toBeInTheDocument();
  });
});

const ACTIVATION_KEYS = [['Enter', '{Enter}'], ['Space', ' ']];

// Focuses the named section action and presses `keys` on it.
const pressOn = async (name, keys) => {
  const user = userEvent.setup();
  screen.getByRole('button', { name }).focus();
  await user.keyboard(keys);
};

describe('OutlineSectionItem — section actions from the keyboard', () => {
  it.each(ACTIVATION_KEYS)('%s on "para baixo" moves the section down without selecting it', async (_key, keys) => {
    renderItem();

    await pressOn('Mover seção Treino para baixo', keys);

    expect(callbacks.onMoveSection).toHaveBeenCalledWith('s2', 1);
    expect(callbacks.onSelectSection).not.toHaveBeenCalled();
  });

  it.each(ACTIVATION_KEYS)('%s on "para cima" moves the section up without selecting it', async (_key, keys) => {
    renderItem();

    await pressOn('Mover seção Treino para cima', keys);

    expect(callbacks.onMoveSection).toHaveBeenCalledWith('s2', -1);
    expect(callbacks.onSelectSection).not.toHaveBeenCalled();
  });

  it.each(ACTIVATION_KEYS)('%s on Editar opens the title form without selecting the section', async (_key, keys) => {
    renderItem();

    await pressOn('Editar seção Treino', keys);

    expect(screen.getByRole('textbox', { name: 'Título da seção' })).toHaveValue('Treino');
    expect(callbacks.onSelectSection).not.toHaveBeenCalled();
  });

  it.each(ACTIVATION_KEYS)('%s on Excluir asks to delete the section without selecting it', async (_key, keys) => {
    renderItem();

    await pressOn('Excluir seção Treino', keys);

    expect(callbacks.onDeleteSection).toHaveBeenCalledWith(SECTION);
    expect(callbacks.onSelectSection).not.toHaveBeenCalled();
  });

  it.each(ACTIVATION_KEYS)('%s on the section itself still selects it', async (_key, keys) => {
    renderItem();
    const user = userEvent.setup();
    screen.getByRole('button', { name: (name) => name.startsWith('Treino') }).focus();

    await user.keyboard(keys);

    expect(callbacks.onSelectSection).toHaveBeenCalledWith('s2');
    expect(callbacks.onMoveSection).not.toHaveBeenCalled();
  });
});
