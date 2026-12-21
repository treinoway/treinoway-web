import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, CircleAlert, Clock, RotateCcw } from 'lucide-react';
import { PRESCRIPTION_STEPS } from '../../constants/prescriptionSteps';
import useMediaQuery from '../../hooks/useMediaQuery';

const DEFAULT_SAVE_TEXT = 'As alterações são salvas automaticamente.';
const PHONE_QUERY = '(max-width: 767px)';
const RETRY_LABEL = 'Tentar novamente';

// Neighbour steps of the current one (null at the ends).
const neighbours = (step) => {
  const index = PRESCRIPTION_STEPS.findIndex((candidate) => candidate.id === step);
  return { previous: PRESCRIPTION_STEPS[index - 1] ?? null, next: PRESCRIPTION_STEPS[index + 1] ?? null };
};

// Back/next labels: the step names on wide screens, plain "Voltar"/"Próximo" in the compact phone bar.
const linkLabels = (compact, previous, next) => {
  if (compact) return { back: 'Voltar', next: 'Próximo' };
  return { back: previous?.short, next: next ? `Próximo: ${next.short}` : '' };
};

// Status text class: full text on wide screens; one truncated line in the compact bar, screen-reader only while the retry needs the room.
const statusTextClass = (compact, canRetry) => {
  if (!compact) return undefined;
  return canRetry ? 'visually-hidden' : 'prescription-footer__status-text';
};

// Retry of a failed save: a text button on wide screens, an icon button in the compact bar.
const RetryButton = ({ compact, onRetry }) => {
  if (!compact) {
    return <button type="button" className="prescription-footer__retry" onClick={onRetry}>{RETRY_LABEL}</button>;
  }
  return (
    <button type="button" className="icon-button prescription-footer__retry-icon" aria-label={RETRY_LABEL} title={RETRY_LABEL} onClick={onRetry}>
      <RotateCcw size={20} strokeWidth={2} aria-hidden="true" />
    </button>
  );
};

RetryButton.propTypes = { compact: PropTypes.bool.isRequired, onRetry: PropTypes.func.isRequired };

// Save status, announced to screen readers, with the retry action when the save failed.
const FooterStatus = ({ text, compact, canRetry, onRetry }) => {
  const alertIcon = compact && canRetry;
  const StatusIcon = alertIcon ? CircleAlert : Clock;
  return (
    <p className="prescription-footer__status" role="status" aria-live="polite">
      <StatusIcon size={18} strokeWidth={2} aria-hidden="true" className={alertIcon ? 'prescription-footer__status-icon--error' : undefined} />
      <span className={statusTextClass(compact, canRetry)}>{text}</span>
      {canRetry && <RetryButton compact={compact} onRetry={onRetry} />}
    </p>
  );
};

FooterStatus.propTypes = {
  text: PropTypes.string.isRequired,
  compact: PropTypes.bool.isRequired,
  canRetry: PropTypes.bool.isRequired,
  onRetry: PropTypes.func,
};

// Sticky bar of the prescription: save status on the left, back/next (and the extra action) on the right; one compact row on phones.
const PrescriptionFooter = ({ step, basePath, saveStatusText, saveFailed, onRetrySave, onLinkClick, extra }) => {
  const compact = useMediaQuery(PHONE_QUERY);
  const { previous, next } = neighbours(step);
  const labels = linkLabels(compact, previous, next);
  const className = compact ? 'prescription-footer prescription-footer--compact' : 'prescription-footer';
  const canRetry = Boolean(saveFailed && onRetrySave);
  return (
    <div className={className}>
      <FooterStatus text={saveStatusText || DEFAULT_SAVE_TEXT} compact={compact} canRetry={canRetry} onRetry={onRetrySave} />
      <div className="prescription-footer__actions">
        {previous && (
          <Link to={`${basePath}/${previous.id}`} className="btn btn--secondary prescription-footer__button" onClick={onLinkClick(`${basePath}/${previous.id}`)}>
            <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
            {labels.back}
          </Link>
        )}
        {extra}
        {next && (
          <Link to={`${basePath}/${next.id}`} className="btn btn--primary prescription-footer__button" onClick={onLinkClick(`${basePath}/${next.id}`)}>
            {labels.next}
            <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
          </Link>
        )}
      </div>
    </div>
  );
};

PrescriptionFooter.propTypes = {
  step: PropTypes.oneOf(PRESCRIPTION_STEPS.map((candidate) => candidate.id)).isRequired,
  basePath: PropTypes.string.isRequired,
  saveStatusText: PropTypes.string,
  saveFailed: PropTypes.bool,
  onRetrySave: PropTypes.func,
  onLinkClick: PropTypes.func.isRequired,
  extra: PropTypes.node,
};

export default PrescriptionFooter;
