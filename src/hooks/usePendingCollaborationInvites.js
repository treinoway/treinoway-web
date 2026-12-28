import { useState } from 'react';
import { useCollaboration } from '../contexts/CollaborationContext';
import { useToast } from '../contexts/ToastContext';
import { acceptCollaboration, declineCollaboration } from '../api/collaborators';
import { t, tf, translateError } from '../i18n';

/**
 * Pending collaborator invites of the signed-in user, answered from the dashboard; an answered invite leaves the list on refresh.
 * @returns {object} `{ invites, busyId, accept, decline, dismiss }`
 */
const usePendingCollaborationInvites = () => {
  const { invites, refresh } = useCollaboration();
  const { showToast } = useToast();
  const [busyId, setBusyId] = useState(null);
  const [dismissedIds, setDismissedIds] = useState([]);

  const answer = async (invite, request, successMessage) => {
    setBusyId(invite.id);
    try {
      await request(invite.id);
      await refresh();
      showToast(successMessage, 'success');
    } catch (error) {
      showToast(error.userMessage || translateError(error), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const owner = (invite) => invite.owner?.name ?? '';

  return {
    invites: invites.filter((invite) => !dismissedIds.includes(invite.id)),
    busyId,
    accept: (invite) => answer(invite, acceptCollaboration, tf('collaboration.invites.accepted', { owner: owner(invite) })),
    decline: (invite) => answer(invite, declineCollaboration, t('collaboration.invites.declined')),
    dismiss: (invite) => setDismissedIds((current) => [...current, invite.id]),
  };
};

export default usePendingCollaborationInvites;
