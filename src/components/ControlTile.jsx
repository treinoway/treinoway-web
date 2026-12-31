import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { AlertTriangle, Clock, Sparkles } from 'lucide-react';

const SEVERITY_ICON = {
  critical: AlertTriangle,
  warn: Clock,
  celebration: Sparkles,
};

/**
 * One metric of the ControlTower panel: label, value and support on a neutral surface; severity colours only the value and the icon.
 *
 * It is the tap target itself when `to` (link) or `onAction` (button) is given. `dimmed` mutes the value when the data is
 * known to be stale, `valueFamily="message"` renders a sentence instead of a number, and `children` replaces the whole body.
 */
const ControlTile = ({
  label,
  value,
  subcue,
  severity,
  icon,
  to,
  onAction,
  ariaLabel,
  valueFamily = 'stat',
  dimmed = false,
  children,
}) => {
  const clickable = Boolean(to) || Boolean(onAction);
  const Icon = icon || SEVERITY_ICON[severity];

  const valueClassName = [
    'control-tile-value',
    `control-tile-value--${severity}`,
    `control-tile-value--${valueFamily}`,
    dimmed ? 'control-tile-value--dimmed' : '',
  ].filter(Boolean).join(' ');

  const body = children || (
    <>
      <span className="control-tile-label-row">
        {Icon && (
          <Icon size={16} strokeWidth={2} className="control-tile-icon" aria-hidden="true" />
        )}
        <span className="control-tile-label type-body-strong">{label}</span>
      </span>
      <span className={valueClassName}>{value}</span>
      {subcue && <span className="control-tile-subcue type-caption">{subcue}</span>}
    </>
  );

  const wrapperClassName = [
    'control-tile',
    `control-tile--${severity}`,
    clickable ? 'control-tile--clickable' : '',
  ].filter(Boolean).join(' ');

  if (clickable && to) {
    return (
      <Link to={to} className={wrapperClassName} aria-label={ariaLabel}>
        {body}
      </Link>
    );
  }

  if (clickable && onAction) {
    return (
      <button type="button" onClick={onAction} className={wrapperClassName} aria-label={ariaLabel}>
        {body}
      </button>
    );
  }

  return <div className={wrapperClassName}>{body}</div>;
};

ControlTile.propTypes = {
  label: PropTypes.string,
  value: PropTypes.node,
  subcue: PropTypes.node,
  severity: PropTypes.oneOf(['critical', 'warn', 'neutral', 'celebration']).isRequired,
  icon: PropTypes.elementType,
  to: PropTypes.string,
  onAction: PropTypes.func,
  ariaLabel: PropTypes.string,
  valueFamily: PropTypes.oneOf(['stat', 'message']),
  dimmed: PropTypes.bool,
  children: PropTypes.node,
};

export default ControlTile;
