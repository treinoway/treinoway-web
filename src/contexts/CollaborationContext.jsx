import { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { listMyCollaborations } from '../api/collaborators';
import {
  clearActiveCollaborationId,
  getActiveCollaborationId,
  onActingRevoked,
  setActiveCollaborationId,
} from '../api/activeCollaboration';
import { CollaborationArea, CollaborationStatus } from '../constants/collaboration';
import useStudentFeedbackAccess from '../hooks/useStudentFeedbackAccess';
import { clearTrainerCaches } from '../utils/trainerCaches';
import { invalidateFinanceSummary } from '../utils/financeSummaryCache';
import { firstAllowedPath, openAreaCheck } from '../utils/collaboration';
import { t, tf } from '../i18n';

const OWN_DASHBOARD_PATH = '/';
const EMPTY_LIST = [];
const FEEDBACKS_CLOSED = Object.freeze([CollaborationArea.FEEDBACKS]);

// Answer of a screen rendered on the own profile: it may do everything on its own account.
const allowEverything = () => true;

// Does nothing; the actions of the context outside a provider.
const noop = () => undefined;

// Value outside a provider: the own profile, so screens rendered alone keep every action.
const OWN_PROFILE_VALUE = Object.freeze({
  activeCollaboration: null,
  permissions: null,
  isActing: false,
  resuming: false,
  can: allowEverything,
  collaborations: EMPTY_LIST,
  invites: EMPTY_LIST,
  loading: false,
  switchTo: noop,
  exit: noop,
  refresh: noop,
});

const CollaborationContext = createContext(OWN_PROFILE_VALUE);

/** Acting state of the signed-in user: the collaboration in use, `can(area, level)`, the lists and switch/exit. */
export const useCollaboration = () => useContext(CollaborationContext);

// Active collaborations of the user (the only ones that can be acted in).
const activeOnly = (items) => items.filter((item) => item.status === CollaborationStatus.ACTIVE);

// Loads GET /my/collaborations while signed in and keeps the active ones and the pending invites; `loaded` only after a successful load.
const useMyCollaborations = (isAuthenticated, userId) => {
  const [lists, setLists] = useState({ collaborations: EMPTY_LIST, invites: EMPTY_LIST });
  const [loading, setLoading] = useState(isAuthenticated);
  const [loaded, setLoaded] = useState(false);
  const listsRef = useRef(lists);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const { items, invites } = await listMyCollaborations();
      const next = { collaborations: activeOnly(items), invites };
      listsRef.current = next;
      setLists(next);
      setLoaded(true);
      return next;
    } catch (error) {
      console.error('Failed to load collaborations:', error);
      return listsRef.current;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      refresh();
      return;
    }
    listsRef.current = { collaborations: EMPTY_LIST, invites: EMPTY_LIST };
    setLists(listsRef.current);
    setLoading(false);
    setLoaded(false);
  }, [isAuthenticated, userId, refresh]);

  return { ...lists, loading, loaded, refresh, listsRef };
};

// Ends acting when the service revokes it: toast naming the owner, the own dashboard, then a reload of the list so the switcher drops that owner.
const useActingRevoked = ({ listsRef, changeAccount, leaveAccount, refresh }) => {
  const { showToast } = useToast();

  useEffect(() => onActingRevoked(({ collaborationId }) => {
    const owner = listsRef.current.collaborations.find((item) => item.id === collaborationId)?.owner?.name;
    changeAccount(null);
    leaveAccount();
    showToast(owner ? tf('collaboration.acting.revoked', { owner }) : t('collaboration.acting.revokedGeneric'), 'error');
    refresh();
  }), [listsRef, changeAccount, leaveAccount, refresh, showToast]);
};

// Drops a stored collaboration that a successful load no longer lists as active.
const useStaleActingCleanup = ({ loaded, activeId, collaborations, setActiveId }) => {
  useEffect(() => {
    if (!loaded || !activeId) return;
    if (collaborations.some((item) => item.id === activeId)) return;
    clearActiveCollaborationId();
    setActiveId(null);
  }, [loaded, activeId, collaborations, setActiveId]);
};

/** Provides the acting state: the stored collaboration (localStorage `activeCollaborationId`), its permissions and the switch; `can` also refuses areas whose rollout flag is off. */
export const CollaborationProvider = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const [activeId, setActiveId] = useState(getActiveCollaborationId);
  const { collaborations, invites, loading, loaded, refresh, listsRef } = useMyCollaborations(isAuthenticated, user?.id);
  const closedAreas = useStudentFeedbackAccess() ? EMPTY_LIST : FEEDBACKS_CLOSED;

  const dropAccountCaches = useCallback(() => {
    clearTrainerCaches();
    invalidateFinanceSummary(user);
  }, [user]);

  const changeAccount = useCallback((id) => {
    // why: the router applies navigations in a transition; the account change rides the same one, so page and account commit together
    startTransition(() => setActiveId(id));
  }, []);

  const leaveAccount = useCallback(() => {
    dropAccountCaches();
    navigate(OWN_DASHBOARD_PATH, { replace: true });
  }, [dropAccountCaches, navigate]);

  useActingRevoked({ listsRef, changeAccount, leaveAccount, refresh });
  useStaleActingCleanup({ loaded, activeId, collaborations, setActiveId });

  const activeCollaboration = collaborations.find((item) => item.id === activeId) ?? null;
  const permissions = activeCollaboration?.permissions ?? null;

  const switchTo = useCallback(async (id) => {
    const known = listsRef.current.collaborations.find((item) => item.id === id);
    const target = known ?? (await refresh()).collaborations.find((item) => item.id === id);
    if (!target) return;
    setActiveCollaborationId(id);
    dropAccountCaches();
    changeAccount(id);
    navigate(firstAllowedPath(openAreaCheck(target.permissions, closedAreas)));
  }, [listsRef, refresh, dropAccountCaches, changeAccount, navigate, closedAreas]);

  const exit = useCallback(() => {
    clearActiveCollaborationId();
    changeAccount(null);
    leaveAccount();
  }, [changeAccount, leaveAccount]);

  const value = useMemo(() => ({
    activeCollaboration,
    permissions,
    isActing: Boolean(activeCollaboration),
    resuming: Boolean(activeId) && !activeCollaboration && !loaded,
    can: activeCollaboration ? openAreaCheck(permissions, closedAreas) : allowEverything,
    collaborations,
    invites,
    loading,
    switchTo,
    exit,
    refresh,
  }), [activeCollaboration, permissions, closedAreas, activeId, loading, loaded, collaborations, invites, switchTo, exit, refresh]);

  return <CollaborationContext.Provider value={value}>{children}</CollaborationContext.Provider>;
};

CollaborationProvider.propTypes = {
  children: PropTypes.node.isRequired,
};
