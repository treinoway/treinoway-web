import userEvent from '@testing-library/user-event';
import { render, screen } from '../../test/test-utils';
import ProfileSwitchList from './ProfileSwitchList';
import { makeCollaboration } from '../../test/collaborationFixtures';

const ANA = makeCollaboration({ id: 'collab-1', owner: { name: 'Ana Costa', avatarUrl: null } });
const CARLA_INACTIVE = makeCollaboration({ id: 'collab-2', owner: { name: 'Carla Mendes', avatarUrl: null }, ownerPlanActive: false });
const NAMELESS = makeCollaboration({ id: 'collab-3', owner: { name: null, avatarUrl: null } });

// Renders the list of `collaborations` and returns the choose handler.
const renderList = (collaborations, activeId = null) => {
  const onChoose = vi.fn();
  render(<ProfileSwitchList collaborations={collaborations} activeId={activeId} onChoose={onChoose} />);
  return onChoose;
};

// Entry of the profile whose name starts with `name`.
const entry = (name) => screen.getByRole('button', { name: new RegExp(`^${name}`) });

// Whether the entry is announced as unavailable (native disabled or aria-disabled).
const isUnavailable = (button) => button.disabled || button.getAttribute('aria-disabled') === 'true';

// Text read with the entry: its own content plus whatever it points to with aria-describedby.
const announcedText = (button) => {
  const describedBy = (button.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
  const descriptions = describedBy.map((id) => document.getElementById(id)?.textContent ?? '');
  return [button.textContent, ...descriptions].join(' ');
};

describe('ProfileSwitchList — entries that cannot be acted in, and owners without a name', () => {
  it('lists an owner whose plan no longer allows collaborators as unavailable, with the reason', () => {
    renderList([ANA, CARLA_INACTIVE]);

    const carla = entry('Carla Mendes');
    expect(isUnavailable(carla)).toBe(true);
    expect(announcedText(carla)).toMatch(/Plano do dono inativo/i);
    expect(isUnavailable(entry('Ana Costa'))).toBe(false);
    expect(announcedText(entry('Ana Costa'))).not.toMatch(/Plano do dono inativo/i);
  });

  it('does not choose the unavailable entry, but still chooses the others', async () => {
    const user = userEvent.setup();
    const onChoose = renderList([ANA, CARLA_INACTIVE]);

    await user.click(entry('Carla Mendes'));
    expect(onChoose).not.toHaveBeenCalled();

    await user.click(entry('Ana Costa'));
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith('collab-1');
  });

  it('gives an owner without a name a visible, non-empty label instead of a blank entry', async () => {
    const user = userEvent.setup();
    const onChoose = renderList([ANA, NAMELESS]);

    const entries = screen.getAllByRole('button');
    expect(entries).toHaveLength(3);
    const nameless = entries[2];
    expect(nameless.textContent.replace('Atual', '').trim()).not.toBe('');
    expect(nameless).toHaveAccessibleName(/\S/);

    await user.click(nameless);
    expect(onChoose).toHaveBeenCalledWith('collab-3');
  });
});
