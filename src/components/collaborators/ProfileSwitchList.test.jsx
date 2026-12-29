import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import ProfileSwitchList from './ProfileSwitchList';
import { makeCollaboration } from '../../test/collaborationFixtures';

const ANA = makeCollaboration({ id: 'collab-1', owner: { name: 'Ana Costa', avatarUrl: null } });
const CARLA = makeCollaboration({ id: 'collab-2', owner: { name: 'Carla Mendes', avatarUrl: null } });

// Renders the list with `activeId` as the current profile.
const renderList = (activeId) => {
  const onChoose = vi.fn();
  render(<ProfileSwitchList collaborations={[ANA, CARLA]} activeId={activeId} onChoose={onChoose} />);
  return onChoose;
};

// Entry of the profile named `name`.
const entry = (name) => screen.getByRole('button', { name: new RegExp(`^${name}`) });

describe('ProfileSwitchList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists "Meu perfil" first and one entry per collaboration by owner name', () => {
    renderList(null);

    const names = screen.getAllByRole('button').map((button) => button.textContent);
    expect(names[0]).toMatch(/^Meu perfil/);
    expect(names.slice(1).map((name) => name.replace('Atual', ''))).toEqual(['Ana Costa', 'Carla Mendes']);
  });

  it('marks "Meu perfil" with the "Atual" DS Badge when not acting', () => {
    renderList(null);

    const badge = within(entry('Meu perfil')).getByText('Atual');
    expect(badge).toHaveClass('badge');
    expect(entry('Meu perfil')).toHaveAttribute('aria-current', 'true');
    expect(within(entry('Ana Costa')).queryByText('Atual')).not.toBeInTheDocument();
    expect(within(entry('Carla Mendes')).queryByText('Atual')).not.toBeInTheDocument();
  });

  it('moves the "Atual" badge to the collaboration being acted in, and only to it', () => {
    renderList('collab-2');

    expect(within(entry('Carla Mendes')).getByText('Atual')).toHaveClass('badge');
    expect(entry('Carla Mendes')).toHaveAttribute('aria-current', 'true');
    expect(within(entry('Meu perfil')).queryByText('Atual')).not.toBeInTheDocument();
    expect(entry('Meu perfil')).not.toHaveAttribute('aria-current');
    expect(within(entry('Ana Costa')).queryByText('Atual')).not.toBeInTheDocument();
    expect(screen.getAllByText('Atual')).toHaveLength(1);
  });

  it('chooses the collaboration id, or null for "Meu perfil"', async () => {
    const user = userEvent.setup();
    const onChoose = renderList('collab-1');

    await user.click(entry('Carla Mendes'));
    await user.click(entry('Meu perfil'));

    expect(onChoose).toHaveBeenNthCalledWith(1, 'collab-2');
    expect(onChoose).toHaveBeenNthCalledWith(2, null);
  });
});
