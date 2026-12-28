import { useCallback, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { ArrowLeftRight } from 'lucide-react';
import Popover from '../ds/Popover';
import ProfileSwitchList from './ProfileSwitchList';
import useDismissablePopover from '../../hooks/useDismissablePopover';
import { t } from '../../i18n';

/** Sidebar "Trocar perfil" button opening a DS Popover with the own profile and each collaboration. */
const ProfileSwitcher = ({ collaborations, activeId, onChoose }) => {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useDismissablePopover({ open, refs: [wrapperRef], onDismiss: close });

  const handleChoose = (id) => {
    close();
    onChoose(id);
  };

  return (
    <div className="profile-switcher" ref={wrapperRef}>
      <button
        type="button"
        className="btn btn--ghost profile-switcher__trigger"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t('collaboration.switcher.trigger')}
      >
        <ArrowLeftRight size={18} strokeWidth={2} aria-hidden="true" />
        <span className="profile-switcher__label">{t('collaboration.switcher.trigger')}</span>
      </button>
      {open && (
        <Popover title={t('collaboration.switcher.title')} onClose={close}>
          <ProfileSwitchList collaborations={collaborations} activeId={activeId} onChoose={handleChoose} />
        </Popover>
      )}
    </div>
  );
};

ProfileSwitcher.propTypes = {
  collaborations: PropTypes.arrayOf(PropTypes.object).isRequired,
  activeId: PropTypes.string,
  onChoose: PropTypes.func.isRequired,
};

export default ProfileSwitcher;
