import { describe, it, expect, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import ProfileSwitcher from './ProfileSwitcher';
import { makeCollaboration } from '../../test/collaborationFixtures';

const ANA = makeCollaboration({ id: 'collab-1', owner: { name: 'Ana Costa', avatarUrl: null } });

// Renders the switcher with `activeId` and returns the choose handler.
const renderSwitcher = (activeId = null) => {
  const onChoose = vi.fn();
  render(<ProfileSwitcher collaborations={[ANA]} activeId={activeId} onChoose={onChoose} />);
  return onChoose;
};

describe('ProfileSwitcher', () => {
  it('starts closed, with a "Trocar perfil" trigger', () => {
    renderSwitcher();

    expect(screen.getByRole('button', { name: 'Trocar perfil' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens a DS Popover with "Meu perfil" and the owners', async () => {
    const user = userEvent.setup();
    renderSwitcher();

    await user.click(screen.getByRole('button', { name: 'Trocar perfil' }));

    const popover = screen.getByRole('dialog', { name: 'Trocar perfil' });
    expect(popover).toHaveClass('ds-popover');
    expect(within(popover).getByRole('button', { name: /^Meu perfil/ })).toBeInTheDocument();
    expect(within(popover).getByRole('button', { name: /^Ana Costa/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trocar perfil' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('closes and passes the chosen collaboration on', async () => {
    const user = userEvent.setup();
    const onChoose = renderSwitcher();

    await user.click(screen.getByRole('button', { name: 'Trocar perfil' }));
    await user.click(screen.getByRole('button', { name: /^Ana Costa/ }));

    expect(onChoose).toHaveBeenCalledWith('collab-1');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('passes null when going back to "Meu perfil"', async () => {
    const user = userEvent.setup();
    const onChoose = renderSwitcher('collab-1');

    await user.click(screen.getByRole('button', { name: 'Trocar perfil' }));
    await user.click(screen.getByRole('button', { name: /^Meu perfil/ }));

    expect(onChoose).toHaveBeenCalledWith(null);
  });

  it('closes with the Popover "Fechar" without choosing', async () => {
    const user = userEvent.setup();
    const onChoose = renderSwitcher();

    await user.click(screen.getByRole('button', { name: 'Trocar perfil' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Fechar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onChoose).not.toHaveBeenCalled();
  });
});
