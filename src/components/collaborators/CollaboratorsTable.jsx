import PropTypes from 'prop-types';
import ListTable, { ListTableRow } from '../ds/ListTable';
import Avatar from '../ds/Avatar';
import Badge from '../ds/Badge';
import { CollaborationStatus, SEAT_STATUSES } from '../../constants/collaboration';
import { accessSummary, collaboratorDisplayName } from '../../utils/collaboration';
import { t, tf } from '../../i18n';

const COLUMN = Object.freeze({ STATUS: 'status', ACCESS: 'access' });
const COLUMNS = [
  { key: COLUMN.STATUS, label: t('collaboration.page.statusColumn') },
  { key: COLUMN.ACCESS, label: t('collaboration.page.accessColumn') },
];

const STATUS_TONE = { ACTIVE: 'success', PENDING: 'warning' };

// Row-menu items of a collaborator: seats (pending, active) can be edited, pending invites resent, every row's log read.
const menuItems = (collaborator, actions) => {
  const holdsSeat = SEAT_STATUSES.includes(collaborator.status);
  const isPending = collaborator.status === CollaborationStatus.PENDING;
  return [
    holdsSeat && { label: t('collaboration.page.editAccess'), onClick: () => actions.onEditAccess(collaborator) },
    isPending && { label: t('collaboration.page.resend'), onClick: () => actions.onResend(collaborator) },
    { label: t('collaboration.page.viewActivity'), onClick: () => actions.onViewActivity(collaborator) },
  ].filter(Boolean);
};

// One collaborator of the owner: avatar, name (or e-mail), status Badge, access summary and the row menu.
const CollaboratorRow = ({ collaborator, actions }) => {
  const name = collaboratorDisplayName(collaborator);
  const isActive = collaborator.status === CollaborationStatus.ACTIVE;
  const subtitle = name === collaborator.email ? undefined : collaborator.email;
  return (
    <ListTableRow
      lead={<Avatar name={name} src={collaborator.collaborator?.avatarUrl ?? undefined} />}
      title={name}
      subtitle={subtitle}
      cells={{
        [COLUMN.STATUS]: <Badge tone={STATUS_TONE[collaborator.status] ?? 'neutral'}>{t(`collaboration.status.${collaborator.status}`)}</Badge>,
        [COLUMN.ACCESS]: <span className="type-body">{accessSummary(collaborator.permissions)}</span>,
      }}
      rowMenuProps={{
        ariaLabel: tf('collaboration.page.rowActions', { name }),
        extraItems: menuItems(collaborator, actions),
        onDelete: () => actions.onRemove(collaborator),
        deleteLabel: isActive ? t('collaboration.page.remove') : t('collaboration.page.cancelInvite'),
      }}
    />
  );
};

const actionsShape = PropTypes.shape({
  onEditAccess: PropTypes.func.isRequired,
  onResend: PropTypes.func.isRequired,
  onViewActivity: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
});

CollaboratorRow.propTypes = {
  collaborator: PropTypes.shape({
    id: PropTypes.string.isRequired,
    email: PropTypes.string.isRequired,
    status: PropTypes.string.isRequired,
    permissions: PropTypes.object,
    collaborator: PropTypes.shape({ name: PropTypes.string, avatarUrl: PropTypes.string }),
  }).isRequired,
  actions: actionsShape.isRequired,
};

/** The owner's collaborators in a DS ListTable (Colaborador · Status · Acesso · ⋮). */
const CollaboratorsTable = ({ collaborators, actions }) => (
  <ListTable nameLabel={t('collaboration.page.nameColumn')} columns={COLUMNS}>
    {collaborators.map((collaborator) => (
      <CollaboratorRow key={collaborator.id} collaborator={collaborator} actions={actions} />
    ))}
  </ListTable>
);

CollaboratorsTable.propTypes = {
  collaborators: PropTypes.arrayOf(PropTypes.object).isRequired,
  actions: actionsShape.isRequired,
};

export default CollaboratorsTable;
