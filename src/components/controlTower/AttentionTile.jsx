import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { ChevronRight, RefreshCw } from 'lucide-react';

// Text and icon that tell the metric can be opened (or updated, while its data is stale).
const TileCue = ({ label, isAction }) => {
  const Icon = isAction ? RefreshCw : ChevronRight;
  return (
    <span className="attention-tile__cue">
      <span className="attention-tile__cue-text">{label}</span>
      <Icon size={16} strokeWidth={2} aria-hidden="true" />
    </span>
  );
};

TileCue.propTypes = {
  label: PropTypes.string.isRequired,
  isAction: PropTypes.bool.isRequired,
};

// One metric to act on (UI next), a row on phones and a gray tile from 768px: a link with `to`, a button with `onAction`, else plain text.
const AttentionTile = ({ count, label, support, isUrgent = false, dimmed = false, cueLabel, to, onAction, ariaLabel }) => {
  const isInteractive = Boolean(to || onAction);
  const className = [
    'attention-tile',
    isInteractive ? 'attention-tile--interactive' : '',
    isUrgent ? 'attention-tile--urgent' : '',
    dimmed ? 'attention-tile--dimmed' : '',
  ].filter(Boolean).join(' ');

  const body = (
    <>
      <span className="attention-tile__count">{count}</span>
      <span className="attention-tile__text">
        <span className="attention-tile__label">{label}</span>
        <span className="attention-tile__support">{support}</span>
      </span>
      {isInteractive && <TileCue label={cueLabel} isAction={!to} />}
    </>
  );

  if (to) return <Link to={to} className={className} aria-label={ariaLabel}>{body}</Link>;
  if (onAction) return <button type="button" onClick={onAction} className={className} aria-label={ariaLabel}>{body}</button>;
  return <div className={className}>{body}</div>;
};

AttentionTile.propTypes = {
  count: PropTypes.number.isRequired,
  label: PropTypes.string.isRequired,
  support: PropTypes.string.isRequired,
  isUrgent: PropTypes.bool,
  dimmed: PropTypes.bool,
  cueLabel: PropTypes.string,
  to: PropTypes.string,
  onAction: PropTypes.func,
  ariaLabel: PropTypes.string,
};

export default AttentionTile;
