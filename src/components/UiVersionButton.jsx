import PropTypes from 'prop-types';
import { Palette } from 'lucide-react';
import { useUiVersion } from '../contexts/UiVersionContext';
import { t } from '../i18n';

const VARIANTS = {
  sidebar: { button: 'sidebar-ui-version', label: 'sidebar-ui-version__label', iconSize: 18 },
  sheet: { button: 'nav-item profile-sheet__ui-version', label: 'nav-item__label', icon: 'nav-item__icon', iconSize: 20 },
};

// Button that switches between the classic and the new look; the label names the look it leads to.
const UiVersionButton = ({ variant = 'sidebar' }) => {
  const { isNext, toggleUiVersion } = useUiVersion();
  const classes = VARIANTS[variant];
  const label = isNext ? t('uiVersion.useClassic') : t('uiVersion.useNext');
  return (
    <button type="button" className={classes.button} onClick={toggleUiVersion} aria-label={label}>
      <Palette className={classes.icon} size={classes.iconSize} strokeWidth={2} aria-hidden="true" />
      <span className={classes.label}>{label}</span>
    </button>
  );
};

UiVersionButton.propTypes = {
  variant: PropTypes.oneOf(Object.keys(VARIANTS)),
};

export default UiVersionButton;
