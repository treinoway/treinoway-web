import { describe, it, expect, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import CollaborationInviteCallouts from './CollaborationInviteCallouts';
import { makePendingInvite } from '../../test/collaborationFixtures';

const CARLA = makePendingInvite();
const DIEGO = makePendingInvite({ id: 'collab-10', owner: { name: 'Diego Prado', avatarUrl: null } });

// Renders the callouts for `invites` with mocked handlers and returns them.
const renderCallouts = ({ invites = [CARLA, DIEGO], busyId = null } = {}) => {
  const handlers = { onAccept: vi.fn(), onDecline: vi.fn(), onDismiss: vi.fn() };
  const view = render(<CollaborationInviteCallouts invites={invites} busyId={busyId} {...handlers} />);
  return { ...view, ...handlers };
};

// Callout of the invite sent by `owner`.
const calloutOf = (owner) => screen.getByText(`${owner} convidou você para colaborar`).closest('.ds-callout');

describe('CollaborationInviteCallouts', () => {
  it('renders nothing without invites', () => {
    const { container } = renderCallouts({ invites: [] });

    expect(container).toBeEmptyDOMElement();
  });

  it('shows one DS Callout per invite, titled with the owner name', () => {
    renderCallouts();

    expect(calloutOf('Carla Mendes')).not.toBeNull();
    expect(calloutOf('Diego Prado')).not.toBeNull();
  });

  it('accepts, declines and dismisses the invite of its own callout', async () => {
    const user = userEvent.setup();
    const { onAccept, onDecline, onDismiss } = renderCallouts();

    await user.click(within(calloutOf('Diego Prado')).getByRole('button', { name: 'Aceitar' }));
    await user.click(within(calloutOf('Carla Mendes')).getByRole('button', { name: 'Recusar' }));
    await user.click(within(calloutOf('Carla Mendes')).getByRole('button', { name: 'Fechar convite' }));

    expect(onAccept).toHaveBeenCalledWith(DIEGO);
    expect(onDecline).toHaveBeenCalledWith(CARLA);
    expect(onDismiss).toHaveBeenCalledWith(CARLA);
  });

  it('disables only the buttons of the invite being answered', () => {
    renderCallouts({ busyId: 'collab-9' });

    expect(within(calloutOf('Carla Mendes')).getByRole('button', { name: 'Aceitar' })).toBeDisabled();
    expect(within(calloutOf('Carla Mendes')).getByRole('button', { name: 'Recusar' })).toBeDisabled();
    expect(within(calloutOf('Diego Prado')).getByRole('button', { name: 'Aceitar' })).toBeEnabled();
  });
});
