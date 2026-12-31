import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { Users } from 'lucide-react';
import { t } from '../../i18n';

// Welcome state shown instead of the bands while the trainer has no students.
const ControlTowerWelcome = ({ ctaVariant = 'primary' }) => (
  <div className="control-tower-welcome">
    <Users size={32} strokeWidth={2} className="control-tower-welcome-icon" aria-hidden="true" />
    <h3 className="type-h3">{t('controlTower.welcome.title')}</h3>
    <p className="control-tower-welcome-description type-body">{t('controlTower.welcome.description')}</p>
    <Link to="/trainer/students" className={`btn btn--${ctaVariant}`}>
      {t('controlTower.welcome.cta')}
    </Link>
  </div>
);

ControlTowerWelcome.propTypes = {
  ctaVariant: PropTypes.oneOf(['primary', 'secondary']),
};

export default ControlTowerWelcome;
