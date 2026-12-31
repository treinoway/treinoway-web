import PropTypes from 'prop-types';
import { t } from '../../i18n';

// Error line of the panel with a button that loads it again.
const ControlTowerRetry = ({ message, onRetry }) => (
  <div className="control-tower-retry-row">
    <span className="text-sm text-steel">{message}</span>
    <button type="button" className="control-tower-retry" onClick={onRetry}>
      {t('controlTower.retryButton')}
    </button>
  </div>
);

ControlTowerRetry.propTypes = {
  message: PropTypes.string.isRequired,
  onRetry: PropTypes.func.isRequired,
};

export default ControlTowerRetry;
