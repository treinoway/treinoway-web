import PropTypes from 'prop-types';
import Callout from '../ds/Callout';
import { t, tf } from '../../i18n';

// One pending invite: who invites, and Aceitar / Recusar.
const InviteCallout = ({ invite, busy, onAccept, onDecline, onDismiss }) => {
  const owner = invite.owner?.name ?? '';
  return (
    <Callout
      className="ds-callout--inline"
      title={tf('collaboration.invites.title', { owner })}
      onClose={() => onDismiss(invite)}
      closeLabel={t('collaboration.invites.dismiss')}
    >
      <div className="collaboration-invite__actions">
        <button type="button" className="btn btn--secondary" onClick={() => onAccept(invite)} disabled={busy}>
          {t('collaboration.invites.accept')}
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => onDecline(invite)} disabled={busy}>
          {t('collaboration.invites.decline')}
        </button>
      </div>
    </Callout>
  );
};

InviteCallout.propTypes = {
  invite: PropTypes.shape({
    id: PropTypes.string.isRequired,
    owner: PropTypes.shape({ name: PropTypes.string }),
  }).isRequired,
  busy: PropTypes.bool.isRequired,
  onAccept: PropTypes.func.isRequired,
  onDecline: PropTypes.func.isRequired,
  onDismiss: PropTypes.func.isRequired,
};

/** Pending collaborator invites of the dashboard, one DS Callout each; renders nothing without invites. */
const CollaborationInviteCallouts = ({ invites, busyId, onAccept, onDecline, onDismiss }) => {
  if (invites.length === 0) return null;
  return (
    <section className="collaboration-invites" aria-label={t('collaboration.nav.label')}>
      {invites.map((invite) => (
        <InviteCallout
          key={invite.id}
          invite={invite}
          busy={busyId === invite.id}
          onAccept={onAccept}
          onDecline={onDecline}
          onDismiss={onDismiss}
        />
      ))}
    </section>
  );
};

CollaborationInviteCallouts.propTypes = {
  invites: PropTypes.arrayOf(PropTypes.object).isRequired,
  busyId: PropTypes.string,
  onAccept: PropTypes.func.isRequired,
  onDecline: PropTypes.func.isRequired,
  onDismiss: PropTypes.func.isRequired,
};

export default CollaborationInviteCallouts;
