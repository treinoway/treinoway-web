import { useCallback, useEffect, useState } from 'react';
import {
  inviteCollaborator,
  listCollaborators,
  removeCollaborator,
  resendCollaboratorInvite,
  updateCollaboratorAccess,
} from '../api/collaborators';
import { translateError } from '../i18n';

// Replaces the collaborator with the same id, keeping the list order.
const replaceById = (list, updated) => list.map((item) => (item.id === updated.id ? { ...item, ...updated } : item));

/**
 * The owner's collaborators (GET /trainer/collaborators) and the writes on them; each write updates the list.
 * @param {boolean} enabled - loads only for an owner allowed to have collaborators
 * @returns {object} `{ team, loading, loadError, reload, invite, updateAccess, remove, resend }`
 */
const useCollaboratorTeam = (enabled) => {
  const [team, setTeam] = useState([]);
  const [loading, setLoading] = useState(enabled);
  const [loadError, setLoadError] = useState(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setTeam(await listCollaborators());
    } catch (error) {
      setLoadError(error.userMessage || translateError(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) reload();
  }, [enabled, reload]);

  const invite = useCallback(async (payload) => {
    const created = await inviteCollaborator(payload);
    setTeam((current) => [...current, created]);
    return created;
  }, []);

  const updateAccess = useCallback(async (id, permissions) => {
    const updated = await updateCollaboratorAccess(id, permissions);
    setTeam((current) => replaceById(current, { ...updated, id }));
  }, []);

  const remove = useCallback(async (id) => {
    await removeCollaborator(id);
    setTeam((current) => current.filter((item) => item.id !== id));
  }, []);

  const resend = useCallback(async (id) => {
    const updated = await resendCollaboratorInvite(id);
    if (updated?.id) setTeam((current) => replaceById(current, updated));
  }, []);

  return { team, loading, loadError, reload, invite, updateAccess, remove, resend };
};

export default useCollaboratorTeam;
