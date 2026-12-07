import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, waitFor } from '../test/test-utils';
import RowMenu from './RowMenu';

const TRIGGER_NAME = 'Ações do convite';

// Renders the menu inside a list row, like the nutri Convites card.
const renderRow = (props = {}) => render(
  <div role="list">
    <div role="listitem">
      <span>convite@exemplo.com</span>
      <RowMenu ariaLabel={TRIGGER_NAME} {...props} />
    </div>
  </div>
);

// The ⋮ trigger button.
const trigger = () => screen.getByRole('button', { name: TRIGGER_NAME });

// A menu item by its visible label (items stay buttons, as the locked portal tests query them).
const item = (name) => screen.getByRole('button', { name });

// Focuses the trigger and opens the menu with the given key ('{Enter}' or ' ').
const openWithKeyboard = async (user, key = '{Enter}') => {
  trigger().focus();
  await user.keyboard(key);
};

describe('RowMenu keyboard access', () => {
  let onEdit;
  let onDelete;
  let onResend;

  beforeEach(() => {
    onEdit = vi.fn();
    onDelete = vi.fn();
    onResend = vi.fn();
  });

  it('opening with Enter moves focus to the first item', async () => {
    const user = userEvent.setup();
    renderRow({ onEdit, onDelete });

    await openWithKeyboard(user, '{Enter}');

    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(item('Editar')).toHaveFocus());
  });

  it('opening with Space moves focus to the first item', async () => {
    const user = userEvent.setup();
    renderRow({ onEdit, onDelete });

    await openWithKeyboard(user, ' ');

    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(item('Editar')).toHaveFocus());
  });

  it('opening with the keyboard skips a disabled first item and focuses the first enabled one', async () => {
    const user = userEvent.setup();
    renderRow({
      onDelete,
      extraItems: [
        { label: 'Reenviar', onClick: onResend, disabled: true },
        { label: 'Copiar link', onClick: vi.fn() },
      ],
    });

    await openWithKeyboard(user);

    await waitFor(() => expect(item('Copiar link')).toHaveFocus());
    expect(item('Reenviar')).not.toHaveFocus();
  });

  it('ArrowDown and ArrowUp move focus between the items', async () => {
    const user = userEvent.setup();
    renderRow({ onEdit, onDelete, extraItems: [{ label: 'Reenviar', onClick: onResend }] });
    await openWithKeyboard(user);
    await waitFor(() => expect(item('Editar')).toHaveFocus());

    await user.keyboard('{ArrowDown}');
    expect(item('Reenviar')).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    expect(item('Excluir')).toHaveFocus();

    await user.keyboard('{ArrowUp}');
    expect(item('Reenviar')).toHaveFocus();
  });

  it('ArrowDown on the last item wraps to the first, ArrowUp on the first wraps to the last', async () => {
    const user = userEvent.setup();
    renderRow({ onEdit, onDelete, extraItems: [{ label: 'Reenviar', onClick: onResend }] });
    await openWithKeyboard(user);
    item('Excluir').focus();

    await user.keyboard('{ArrowDown}');
    expect(item('Editar')).toHaveFocus();

    await user.keyboard('{ArrowUp}');
    expect(item('Excluir')).toHaveFocus();
  });

  it('arrow keys skip disabled items', async () => {
    const user = userEvent.setup();
    renderRow({ onEdit, onDelete, extraItems: [{ label: 'Reenviar', onClick: onResend, disabled: true }] });
    await openWithKeyboard(user);
    item('Editar').focus();

    await user.keyboard('{ArrowDown}');
    expect(item('Excluir')).toHaveFocus();

    await user.keyboard('{ArrowUp}');
    expect(item('Editar')).toHaveFocus();
  });

  it('Enter on a focused item runs its action and closes the menu', async () => {
    const user = userEvent.setup();
    renderRow({ onEdit, onDelete, extraItems: [{ label: 'Reenviar', onClick: onResend }] });
    await openWithKeyboard(user);
    await waitFor(() => expect(item('Editar')).toHaveFocus());

    await user.keyboard('{ArrowDown}');
    await user.keyboard('{Enter}');

    expect(onResend).toHaveBeenCalledOnce();
    expect(onEdit).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Reenviar' })).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();
  });

  it('Escape from inside the menu closes it and returns focus to the trigger', async () => {
    const user = userEvent.setup();
    renderRow({ onEdit, onDelete });
    await openWithKeyboard(user);
    item('Excluir').focus();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('button', { name: 'Excluir' })).not.toBeInTheDocument();
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    expect(trigger()).toHaveFocus();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('Tab from inside the menu closes it without running any action', async () => {
    const user = userEvent.setup();
    renderRow({ onEdit, onDelete });
    await openWithKeyboard(user);
    item('Editar').focus();

    await user.tab();

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument());
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    expect(onEdit).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('Shift+Tab from inside the menu also closes it', async () => {
    const user = userEvent.setup();
    renderRow({ onEdit, onDelete });
    await openWithKeyboard(user);
    item('Editar').focus();

    await user.tab({ shift: true });

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument());
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('RowMenu mouse open', () => {
  it('a mouse click on the trigger still opens the menu with every item', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    renderRow({ onEdit, onDelete: vi.fn() });

    await user.click(trigger());

    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    expect(item('Editar')).toBeInTheDocument();
    expect(item('Excluir')).toBeInTheDocument();

    await user.click(item('Editar'));
    expect(onEdit).toHaveBeenCalledOnce();
  });

  it('a second click on the trigger closes the menu', async () => {
    const user = userEvent.setup();
    renderRow({ onEdit: vi.fn(), onDelete: vi.fn() });

    await user.click(trigger());
    await user.click(trigger());

    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
  });
});
