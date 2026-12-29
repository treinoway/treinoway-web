import PropTypes from 'prop-types';
import { User, Users } from 'lucide-react';
import Badge from '../ds/Badge';
import { t } from '../../i18n';

// One profile the user can switch to; the current one carries an "Atual" badge, an unavailable one shows its reason and ignores clicks.
const ProfileOption = ({ label, Icon, current, unavailableReason, onChoose }) => {
  const unavailable = Boolean(unavailableReason);
  return (
    <button
      type="button"
      className="nav-item profile-switch__option"
      aria-current={current ? 'true' : undefined}
      aria-disabled={unavailable || undefined}
      onClick={unavailable ? undefined : onChoose}
    >
      <Icon className="nav-item__icon" size={20} strokeWidth={2} aria-hidden="true" />
      <span className="profile-switch__text">
        <span className="nav-item__label">{label}</span>
        {unavailable && <span className="profile-switch__reason type-caption">{unavailableReason}</span>}
      </span>
      {current && <Badge tone="brand" variant="tag">{t('collaboration.switcher.current')}</Badge>}
    </button>
  );
};

ProfileOption.propTypes = {
  label: PropTypes.string.isRequired,
  Icon: PropTypes.elementType.isRequired,
  current: PropTypes.bool.isRequired,
  unavailableReason: PropTypes.string,
  onChoose: PropTypes.func.isRequired,
};

// Name shown for the owner of a collaboration, with a fallback when the account has no name.
const ownerLabel = (collaboration) => collaboration.owner?.name || t('collaboration.switcher.unnamedOwner');

// Why the collaboration cannot be acted in right now, or undefined when it can.
const unavailableReasonOf = (collaboration) => (
  collaboration.ownerPlanActive === false ? t('collaboration.switcher.ownerPlanInactive') : undefined
);

/** "Meu perfil" plus one entry per active collaboration (owner name); `onChoose(null)` means the own profile. Owners whose plan is inactive are listed but cannot be chosen. */
const ProfileSwitchList = ({ collaborations, activeId, onChoose }) => (
  <div className="profile-switch">
    <ProfileOption label={t('collaboration.switcher.myProfile')} Icon={User} current={!activeId} onChoose={() => onChoose(null)} />
    {collaborations.map((collaboration) => (
      <ProfileOption
        key={collaboration.id}
        label={ownerLabel(collaboration)}
        Icon={Users}
        current={collaboration.id === activeId}
        unavailableReason={unavailableReasonOf(collaboration)}
        onChoose={() => onChoose(collaboration.id)}
      />
    ))}
  </div>
);

ProfileSwitchList.propTypes = {
  collaborations: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string.isRequired,
    owner: PropTypes.shape({ name: PropTypes.string }),
    ownerPlanActive: PropTypes.bool,
  })).isRequired,
  activeId: PropTypes.string,
  onChoose: PropTypes.func.isRequired,
};

export default ProfileSwitchList;
