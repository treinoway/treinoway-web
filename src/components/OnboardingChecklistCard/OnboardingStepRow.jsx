import { useRef } from 'react';
import PropTypes from 'prop-types';
import { ChevronRight, Circle, CheckCircle2 } from 'lucide-react';
import useViewedOnce from '../../hooks/useViewedOnce';
import { getStepAriaLabel } from '../../utils/onboardingProfile';
import { t } from '../../i18n';

const OnboardingStepRow = ({
  title,
  subtitle,
  doneSubtitle,
  status,
  onClick,
  onViewed,
}) => {
  const rowRef = useRef(null);
  const isDone = status === 'done';
  useViewedOnce(rowRef, isDone ? null : onViewed);

  const ariaLabel = getStepAriaLabel({ title, subtitle, isDone });

  const Icon = isDone ? CheckCircle2 : Circle;
  const subtitleText = isDone ? (doneSubtitle || t('onboarding.profileCompleted.doneSubtitle')) : subtitle;

  return (
    <button
      ref={rowRef}
      type="button"
      className={`onboarding-row${isDone ? ' onboarding-row--done' : ''}`}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      <span className="onboarding-row-icon" aria-hidden="true">
        <Icon size={24} strokeWidth={2} />
      </span>
      <span className="onboarding-row-body">
        <span className="onboarding-row-title">{title}</span>
        <span className="onboarding-row-subtitle">{subtitleText}</span>
      </span>
      <span className="onboarding-row-chevron" aria-hidden="true">
        <ChevronRight size={20} strokeWidth={2} />
      </span>
    </button>
  );
};

OnboardingStepRow.propTypes = {
  title: PropTypes.string.isRequired,
  subtitle: PropTypes.string,
  doneSubtitle: PropTypes.string,
  status: PropTypes.oneOf(['pending', 'done']).isRequired,
  onClick: PropTypes.func.isRequired,
  onViewed: PropTypes.func,
};

OnboardingStepRow.defaultProps = {
  subtitle: '',
  doneSubtitle: '',
  onViewed: null,
};

export default OnboardingStepRow;
