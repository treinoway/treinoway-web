import PropTypes from 'prop-types';
import StrokeMeter from '../ds/StrokeMeter';
import useMediaQuery from '../../hooks/useMediaQuery';
import { t } from '../../i18n';
import OnboardingProgressPill from './OnboardingProgressPill';
import OnboardingStepRowNext from './OnboardingStepRowNext';

// Done steps first, as the path walked so far; the hook sends the pending ones first.
const withDoneFirst = (rows) => [...rows].sort((a, b) => (b.status === 'done') - (a.status === 'done'));

// Extra line of a step, only when it says more than the title: the profile fields missing or an invite not accepted yet.
const getStepDetail = (row) => {
  if (row.status === 'done') return row.doneSubtitle;
  return row.key === 'profileCompleted' ? row.subtitle : undefined;
};

// "Primeiros passos" of the UI next: title, progress and one step per line, while loading or incomplete.
const OnboardingChecklistNext = ({ checklist }) => {
  const isWide = useMediaQuery('(min-width: 768px)');
  const { phase, rows, doneCount, total } = checklist;

  if (phase === 'skeleton') {
    return <section className="onboarding-next onboarding-next--skeleton skeleton" aria-busy="true" aria-label={t('onboarding.title')} />;
  }
  if (phase !== 'incomplete') return null;

  return (
    <section className="onboarding-next" aria-label={t('onboarding.title')}>
      <div className="onboarding-next__header">
        <h2 className="onboarding-next__title">{t('onboarding.title')}</h2>
        <StrokeMeter value={doneCount} total={total} size="sm" />
        <OnboardingProgressPill doneCount={doneCount} totalCount={total} />
      </div>
      {(isWide ? withDoneFirst(rows) : rows).map((row) => (
        <OnboardingStepRowNext
          key={row.key}
          title={row.title}
          subtitle={row.subtitle}
          detail={getStepDetail(row)}
          status={row.status}
          onClick={() => checklist.handleStepClick(row.key)}
          onViewed={() => checklist.handleStepViewed(row.key)}
        />
      ))}
    </section>
  );
};

OnboardingChecklistNext.propTypes = {
  checklist: PropTypes.shape({
    phase: PropTypes.string.isRequired,
    rows: PropTypes.array.isRequired,
    doneCount: PropTypes.number.isRequired,
    total: PropTypes.number.isRequired,
    handleStepClick: PropTypes.func.isRequired,
    handleStepViewed: PropTypes.func.isRequired,
  }).isRequired,
};

export default OnboardingChecklistNext;
