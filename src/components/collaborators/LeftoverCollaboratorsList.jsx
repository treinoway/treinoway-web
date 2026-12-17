import { useId } from 'react';
import PropTypes from 'prop-types';
import Avatar from '../ds/Avatar';
import Badge from '../ds/Badge';
import RowMenu from '../RowMenu';
import { CollaborationStatus } from '../../constants/collaboration';
import { collaboratorDisplayName } from '../../utils/collaboration';
import { t, tf } from '../../i18n';

const STATUS_TONE = { ACTIVE: 'success', PENDING: 'warning' };

// One collaborator left on a team below DIAMOND: avatar, name (or e-mail), status Badge and a menu with only remove / cancel.
const LeftoverCollaboratorRow = ({ collaborator, onRemove }) => {
  const name = collaboratorDisplayName(collaborator);
  const isActive = collaborator.status === CollaborationStatus.ACTIVE;
  const subtitle = name === collaborator.email ? null : collaborator.email;
  return (
    <li className="collaborators-leftover__row">
      <Avatar name={name} src={collaborator.collaborator?.avatarUrl ?? undefined} />
      <div className="collaborators-leftover__identity">
        <span className="collaborators-leftover__name type-body-strong">{name}</span>
        {subtitle && <span className="collaborators-leftover__email type-caption">{subtitle}</span>}
      </div>
      <Badge tone={STATUS_TONE[collaborator.status] ?? 'neutral'}>{t(`collaboration.status.${collaborator.status}`)}</Badge>
      <RowMenu
        ariaLabel={tf('collaboration.page.rowActions', { name })}
        onDelete={() => onRemove(collaborator)}
        deleteLabel={isActive ? t('collaboration.page.remove') : t('collaboration.page.cancelInvite')}
      />
    </li>
  );
};

LeftoverCollaboratorRow.propTypes = {
  collaborator: PropTypes.shape({
    id: PropTypes.string.isRequired,
    email: PropTypes.string.isRequired,
    status: PropTypes.string.isRequired,
    collaborator: PropTypes.shape({ name: PropTypes.string, avatarUrl: PropTypes.string }),
  }).isRequired,
  onRemove: PropTypes.func.isRequired,
};

/** Collaborators still on the team of an owner below DIAMOND, as a plain list whose only action is remove / cancel. */
const LeftoverCollaboratorsList = ({ collaborators, onRemove }) => {
  const titleId = useId();
  return (
    <section className="collaborators-leftover" aria-labelledby={titleId}>
      <h2 id={titleId} className="collaborators-leftover__title type-h4">{t('collaboration.page.currentTeam')}</h2>
      <ul className="collaborators-leftover__list">
        {collaborators.map((collaborator) => (
          <LeftoverCollaboratorRow key={collaborator.id} collaborator={collaborator} onRemove={onRemove} />
        ))}
      </ul>
    </section>
  );
};

LeftoverCollaboratorsList.propTypes = {
  collaborators: PropTypes.arrayOf(PropTypes.object).isRequired,
  onRemove: PropTypes.func.isRequired,
};

export default LeftoverCollaboratorsList;
