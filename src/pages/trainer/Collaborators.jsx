import { useState } from 'react';
import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';
import { CircleAlert, Gem, Plus, UserRoundPlus, UsersRound } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { useCollaboration } from '../../contexts/CollaborationContext';
import useCollaboratorTeam from '../../hooks/useCollaboratorTeam';
import useCollaboratorActivity from '../../hooks/useCollaboratorActivity';
import useConfirmDialog from '../../hooks/useConfirmDialog';
import { leaveCollaboration } from '../../api/collaborators';
import Tabs from '../../components/ds/Tabs';
import EmptyBlock from '../../components/ds/EmptyBlock';
import ConfirmDialog from '../../components/ds/ConfirmDialog';
import CollaboratorsTable from '../../components/collaborators/CollaboratorsTable';
import CollaborationsTable from '../../components/collaborators/CollaborationsTable';
import CollaboratorAccessModal from '../../components/collaborators/CollaboratorAccessModal';
import CollaboratorActivityDrawer from '../../components/collaborators/CollaboratorActivityDrawer';
import LeftoverCollaboratorsList from '../../components/collaborators/LeftoverCollaboratorsList';
import { BILLING_PATH, isDiamondTier } from '../../constants/platformPlan';
import { CollaborationStatus, DEFAULT_COLLABORATOR_CAP } from '../../constants/collaboration';
import { collaboratorDisplayName, countSeats } from '../../utils/collaboration';
import { t, tf, translateError } from '../../i18n';

const TEAM_TAB = 'team';
const WHERE_TAB = 'where';
const CONFIRM_BUSY_LABEL = 'Carregando...';

// Loading line of a list still on its way.
const LoadingLine = () => (
  <div className="loading-screen">
    <span className="loading-text type-body">{t('collaboration.page.loading')}</span>
  </div>
);

// "Minha equipe": the owner's collaborators, the seats in use and the states before the list.
const TeamPanel = ({ team, actions }) => {
  if (team.loading) return <LoadingLine />;
  if (team.loadError) {
    return (
      <EmptyBlock
        icon={CircleAlert}
        role="alert"
        title={t('collaboration.page.loadErrorTitle')}
        description={team.loadError}
        actionLabel={t('collaboration.page.retry')}
        onAction={team.reload}
      />
    );
  }
  if (team.team.length === 0) {
    return <EmptyBlock icon={UserRoundPlus} title={t('collaboration.page.emptyTitle')} description={t('collaboration.page.emptyText')} />;
  }
  return (
    <>
      <p className="collaborators-seats type-caption">{tf('collaboration.page.seats', { used: team.seats, cap: team.cap })}</p>
      <CollaboratorsTable collaborators={team.team} actions={actions} />
    </>
  );
};

TeamPanel.propTypes = {
  team: PropTypes.shape({
    team: PropTypes.array.isRequired,
    loading: PropTypes.bool.isRequired,
    loadError: PropTypes.string,
    reload: PropTypes.func.isRequired,
    seats: PropTypes.number.isRequired,
    cap: PropTypes.number.isRequired,
  }).isRequired,
  actions: PropTypes.object.isRequired,
};

// Lock of a trainer below DIAMOND: collaborators are a Diamond feature, with the way to the plans.
const DiamondLock = ({ onSeePlans }) => (
  <EmptyBlock
    icon={Gem}
    title={t('collaboration.page.lockedTitle')}
    description={t('collaboration.page.lockedText')}
    actionLabel={t('collaboration.page.lockedAction')}
    onAction={onSeePlans}
  />
);

DiamondLock.propTypes = { onSeePlans: PropTypes.func.isRequired };

// "Minha equipe" below DIAMOND: the Diamond lock and, once loaded, the collaborators still on the team (remove only).
const LockedTeamPanel = ({ team, onRemove, onSeePlans }) => {
  const hasLeftovers = !team.loading && team.team.length > 0;
  return (
    <div className="collaborators-locked">
      <DiamondLock onSeePlans={onSeePlans} />
      {hasLeftovers && <LeftoverCollaboratorsList collaborators={team.team} onRemove={onRemove} />}
    </div>
  );
};

LockedTeamPanel.propTypes = {
  team: PropTypes.shape({ team: PropTypes.array.isRequired, loading: PropTypes.bool.isRequired }).isRequired,
  onRemove: PropTypes.func.isRequired,
  onSeePlans: PropTypes.func.isRequired,
};

// "Onde colaboro": the accounts the user works in, each with "Sair".
const WherePanel = ({ collaborations, loading, onLeave }) => {
  if (loading && collaborations.length === 0) return <LoadingLine />;
  if (collaborations.length === 0) {
    return <EmptyBlock icon={UsersRound} title={t('collaboration.where.emptyTitle')} description={t('collaboration.where.emptyText')} />;
  }
  return <CollaborationsTable collaborations={collaborations} onLeave={onLeave} />;
};

WherePanel.propTypes = {
  collaborations: PropTypes.array.isRequired,
  loading: PropTypes.bool.isRequired,
  onLeave: PropTypes.func.isRequired,
};

// Page header: title and, for an owner on DIAMOND, the "Convidar" primary (disabled at the cap).
const CollaboratorsHeader = ({ showInvite, inviteDisabled, onInvite }) => (
  <header className="ds-page-header">
    <div className="ds-page-header__heading">
      <UsersRound size={24} strokeWidth={2} aria-hidden="true" />
      <h1 className="ds-page-header__title type-h1">{t('collaboration.page.title')}</h1>
    </div>
    {showInvite && (
      <div className="ds-page-header__actions">
        <button type="button" className="btn btn--primary btn--lg" onClick={onInvite} disabled={inviteDisabled}>
          <Plus size={20} strokeWidth={2} aria-hidden="true" />
          {t('collaboration.page.invite')}
        </button>
      </div>
    )}
  </header>
);

CollaboratorsHeader.propTypes = {
  showInvite: PropTypes.bool.isRequired,
  inviteDisabled: PropTypes.bool.isRequired,
  onInvite: PropTypes.func.isRequired,
};

// Modal state (invite or edit), the drawer of the activity log and their handlers.
const useCollaboratorDialogs = ({ team, showToast }) => {
  const [accessTarget, setAccessTarget] = useState(null);
  const [activityTarget, setActivityTarget] = useState(null);
  const activity = useCollaboratorActivity(activityTarget?.id ?? null);

  const handleAccessSubmit = async ({ email, permissions }) => {
    if (accessTarget.collaborator) {
      await team.updateAccess(accessTarget.collaborator.id, permissions);
      showToast(t('collaboration.page.saved'), 'success');
    } else {
      const created = await team.invite({ email, permissions });
      showToast(tf('collaboration.page.invited', { email: created?.email ?? email }), 'success');
    }
    setAccessTarget(null);
  };

  return {
    accessTarget,
    activityTarget,
    activity,
    openInvite: () => setAccessTarget({ collaborator: null }),
    openEdit: (collaborator) => setAccessTarget({ collaborator }),
    closeAccess: () => setAccessTarget(null),
    openActivity: setActivityTarget,
    closeActivity: () => setActivityTarget(null),
    handleAccessSubmit,
  };
};

// Row actions of the team list: edit access, resend, activity and the confirmed remove / cancel.
const useTeamActions = ({ team, dialogs, requestConfirm, showToast }) => {
  const handleResend = async (collaborator) => {
    try {
      await team.resend(collaborator.id);
      showToast(t('collaboration.page.resent'), 'success');
    } catch (error) {
      showToast(error.userMessage || translateError(error), 'error');
    }
  };

  const handleRemove = (collaborator) => {
    const name = collaboratorDisplayName(collaborator);
    const isActive = collaborator.status === CollaborationStatus.ACTIVE;
    requestConfirm({
      message: tf(isActive ? 'collaboration.page.removeConfirm' : 'collaboration.page.cancelConfirm', { name }),
      confirmLabel: isActive ? t('collaboration.page.remove') : t('collaboration.page.cancelInvite'),
      busyLabel: CONFIRM_BUSY_LABEL,
      onConfirm: async () => {
        await team.remove(collaborator.id);
        showToast(isActive ? t('collaboration.page.removed') : t('collaboration.page.cancelled'), 'success');
      },
    });
  };

  return { onEditAccess: dialogs.openEdit, onResend: handleResend, onViewActivity: dialogs.openActivity, onRemove: handleRemove };
};

// Leaves an account the user collaborates in, after a confirm dialog.
const useLeaveAction = ({ refresh, requestConfirm, showToast }) => (collaboration) => {
  const owner = collaboration.owner?.name ?? '';
  requestConfirm({
    message: tf('collaboration.where.leaveConfirm', { owner }),
    confirmLabel: t('collaboration.where.leave'),
    busyLabel: t('collaboration.where.leaving'),
    onConfirm: async () => {
      await leaveCollaboration(collaboration.id);
      await refresh();
      showToast(tf('collaboration.where.left', { owner }), 'success');
    },
  });
};

/** /colaboradores: "Minha equipe" for trainers (DIAMOND/BETA, else the Diamond lock plus any leftover collaborators) and "Onde colaboro" for everyone. */
const Collaborators = () => {
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { collaborations, loading: collaborationsLoading, refresh } = useCollaboration();
  const { dialogProps, requestConfirm } = useConfirmDialog();
  const isTrainer = hasRole('TRAINER');
  const isOwner = isTrainer && isDiamondTier(user?.platformPlan?.tier);
  const [activeTab, setActiveTab] = useState(isTrainer ? TEAM_TAB : WHERE_TAB);

  const teamState = useCollaboratorTeam(isTrainer);
  const cap = user?.platformPlan?.limits?.collaboratorCap || DEFAULT_COLLABORATOR_CAP;
  const seats = countSeats(teamState.team);
  const team = { ...teamState, seats, cap };
  const dialogs = useCollaboratorDialogs({ team, showToast });
  const teamActions = useTeamActions({ team, dialogs, requestConfirm, showToast });
  const handleLeave = useLeaveAction({ refresh, requestConfirm, showToast });

  const tabs = [
    { id: TEAM_TAB, label: t('collaboration.page.teamTab') },
    { id: WHERE_TAB, label: t('collaboration.page.whereTab') },
  ];
  const showTeam = isTrainer && activeTab === TEAM_TAB;
  const accessName = dialogs.accessTarget?.collaborator ? collaboratorDisplayName(dialogs.accessTarget.collaborator) : undefined;

  return (
    <div>
      <CollaboratorsHeader showInvite={isOwner} inviteDisabled={team.loading || seats >= cap} onInvite={dialogs.openInvite} />
      {isTrainer && <Tabs ariaLabel={t('collaboration.page.tabsLabel')} tabs={tabs} value={activeTab} onChange={setActiveTab} />}
      <div className="collaborators-panel">
        {showTeam && isOwner && <TeamPanel team={team} actions={teamActions} />}
        {showTeam && !isOwner && <LockedTeamPanel team={team} onRemove={teamActions.onRemove} onSeePlans={() => navigate(BILLING_PATH)} />}
        {!showTeam && <WherePanel collaborations={collaborations} loading={collaborationsLoading} onLeave={handleLeave} />}
      </div>

      {dialogs.accessTarget && (
        <CollaboratorAccessModal
          collaborator={dialogs.accessTarget.collaborator ?? undefined}
          name={accessName}
          onSubmit={dialogs.handleAccessSubmit}
          onClose={dialogs.closeAccess}
        />
      )}
      {dialogs.activityTarget && (
        <CollaboratorActivityDrawer name={collaboratorDisplayName(dialogs.activityTarget)} activity={dialogs.activity} onClose={dialogs.closeActivity} />
      )}
      {dialogProps && <ConfirmDialog {...dialogProps} />}
    </div>
  );
};

export default Collaborators;
