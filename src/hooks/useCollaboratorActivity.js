import { useCallback, useEffect, useRef, useState } from 'react';
import { getCollaboratorActivity } from '../api/collaborators';
import { translateError } from '../i18n';

const IDLE = { items: [], nextCursor: null, status: 'idle', error: null, loadingMore: false };

/**
 * Activity log of one collaborator, newest first, paged by cursor.
 * @param {string|null} collaboratorId - collaborator whose log is open; null while closed
 * @returns {object} `{ items, nextCursor, status: idle|loading|ready|error, error, loadingMore, loadMore }`
 */
const useCollaboratorActivity = (collaboratorId) => {
  const [state, setState] = useState(IDLE);
  const requestRef = useRef(0);

  useEffect(() => {
    requestRef.current += 1;
    if (!collaboratorId) {
      setState(IDLE);
      return;
    }
    const request = requestRef.current;
    setState({ ...IDLE, status: 'loading' });
    getCollaboratorActivity(collaboratorId)
      .then(({ items, nextCursor }) => {
        if (requestRef.current === request) setState({ ...IDLE, items, nextCursor, status: 'ready' });
      })
      .catch((error) => {
        if (requestRef.current === request) setState({ ...IDLE, status: 'error', error: error.userMessage || translateError(error) });
      });
  }, [collaboratorId]);

  const loadMore = useCallback(async () => {
    if (!state.nextCursor || state.loadingMore) return;
    const request = requestRef.current;
    setState((current) => ({ ...current, loadingMore: true }));
    try {
      const page = await getCollaboratorActivity(collaboratorId, state.nextCursor);
      if (requestRef.current !== request) return;
      setState((current) => ({ ...current, items: [...current.items, ...page.items], nextCursor: page.nextCursor, loadingMore: false }));
    } catch (error) {
      if (requestRef.current !== request) return;
      setState((current) => ({ ...current, loadingMore: false, error: error.userMessage || translateError(error) }));
    }
  }, [collaboratorId, state.nextCursor, state.loadingMore]);

  return { ...state, loadMore };
};

export default useCollaboratorActivity;
