import { useRef } from 'react';
import PropTypes from 'prop-types';
import { Check, ChevronRight } from 'lucide-react';
import useViewedOnce from '../../hooks/useViewedOnce';
import { getStepAriaLabel } from '../../utils/onboardingProfile';

// One checklist step on a single line: a check when done, a white row with a chevron while pending.
const OnboardingStepRowNext = ({ title, subtitle = '', detail = '', status, onClick, onViewed = null }) => {
  const rowRef = useRef(null);
  const isDone = status === 'done';
  useViewedOnce(rowRef, isDone ? null : onViewed);

  return (
    <button
      ref={rowRef}
      type="button"
      className={`onboarding-next__step onboarding-next__step--${status}`}
      onClick={onClick}
      aria-label={getStepAriaLabel({ title, subtitle, isDone })}
    >
      <span className="onboarding-next__mark" aria-hidden="true">
        {isDone && <Check size={16} strokeWidth={2} />}
      </span>
      <span className="onboarding-next__text">
        <span>{title}</span>
        {detail && <span className="onboarding-next__detail type-caption">{detail}</span>}
      </span>
      {!isDone && <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />}
    </button>
  );
};

OnboardingStepRowNext.propTypes = {
  title: PropTypes.string.isRequired,
  subtitle: PropTypes.string,
  detail: PropTypes.string,
  status: PropTypes.oneOf(['pending', 'done']).isRequired,
  onClick: PropTypes.func.isRequired,
  onViewed: PropTypes.func,
};

export default OnboardingStepRowNext;
