import PropTypes from 'prop-types';
import Badge from '../ds/Badge';
import Banner from '../ds/Banner';
import PlanCard from '../ds/PlanCard';
import Segmented from '../ds/Segmented';
import { BillingCycle } from '../../constants/platformPlan';
import {
  buildPlanFeatures,
  formatPlanDate,
  getBoughtPlanStart,
  getCyclePrice,
  getTierLabel,
  hasBoughtPlanDuringBeta,
  isCancelledInPeriod,
  isDowngradeScheduled,
  isSubscriber,
  isUpgradeAwaitingPayment,
  pickRecommendedTier,
} from '../../utils/platformPlan';
import { formatCurrencyBRL } from '../../utils/currencyFormat';
import { t, tf } from '../../i18n';

const CYCLES = [BillingCycle.MONTHLY, BillingCycle.YEARLY];

// True when the trainer has the right to the founder price (in use or still claimable).
const hasFounderRight = (plan) => Boolean(plan.founder?.active || plan.founder?.eligible);

// Intro of the section: the founder price in use, the founder offer on the first subscription, or the no lock-in line.
const buildIntro = ({ founder }) => {
  if (founder?.active) return tf('billing.plans.founderIntro', { percent: founder.discountPercent });
  if (founder?.eligible) return tf('billing.plans.founderOfferIntro', { percent: founder.discountPercent });
  return t('billing.plans.intro');
};

// Note under the price: what the yearly cycle saves, and that a founder gets no discount on this plan; undefined when there is nothing to say.
const buildPriceNote = (catalogPlan, cycle, founder) => {
  const notes = [
    cycle === BillingCycle.YEARLY && t('billing.plans.noteYearly'),
    founder && !catalogPlan.founderApplied && t('billing.plans.noFounder'),
  ].filter(Boolean);
  return notes.length > 0 ? notes.join('. ') : undefined;
};

// What the button of a plan card does: mark the plan bought during the beta (no button on the other cards), keep or mark the current plan, change for a subscriber, subscribe for everyone else.
const getActionKind = ({ current, subscriber, canKeep, bought }) => {
  if (bought) return current ? 'bought' : 'none';
  if (current) return canKeep ? 'keep' : 'current';
  return subscriber ? 'change' : 'subscribe';
};

// Button of a plan card: the disabled current or bought plan (or "Manter" while a change is pending), a change for a subscriber, or the subscribe action; nothing while another plan is bought.
const PlanAction = ({ kind, planName, recommended, disabled, busy, onSelect }) => {
  if (kind === 'none') return null;
  if (kind === 'bought') return <button type="button" className="btn btn--secondary" disabled>{t('billing.plans.bought')}</button>;
  if (kind === 'current') return <button type="button" className="btn btn--secondary" disabled>{t('billing.plans.current')}</button>;
  if (kind === 'keep') {
    return (
      <button type="button" className="btn btn--secondary" onClick={onSelect} disabled={busy}>
        {busy ? t('billing.loading') : tf('billing.plans.keep', { plan: planName })}
      </button>
    );
  }
  if (kind === 'change') {
    return (
      <button type="button" className="btn btn--secondary" onClick={onSelect} disabled={disabled}>
        {tf('billing.plans.change', { plan: planName })}
      </button>
    );
  }
  return (
    <button type="button" className={`btn ${recommended ? 'btn--primary' : 'btn--secondary'}`} onClick={onSelect}>
      {tf('billing.plans.subscribe', { plan: planName })}
    </button>
  );
};

PlanAction.propTypes = {
  kind: PropTypes.oneOf(['none', 'bought', 'current', 'keep', 'change', 'subscribe']).isRequired,
  planName: PropTypes.string.isRequired,
  recommended: PropTypes.bool.isRequired,
  disabled: PropTypes.bool.isRequired,
  busy: PropTypes.bool.isRequired,
  onSelect: PropTypes.func.isRequired,
};

// True when a subscriber is looking at the prices of the cycle they are not on (a plan change never switches the cycle).
const isOtherCycle = (plan, cycle) => isSubscriber(plan) && Boolean(plan.billingCycle) && plan.billingCycle !== cycle;

// True when the service would refuse a plan change: cancelled, another change pending, or the other cycle on screen.
const isChangeLocked = (plan, cycle) => Boolean(plan.cancelAtPeriodEnd || plan.pendingTier) || isOtherCycle(plan, cycle);

// Tag of the plan that comes next: the renewal day of a scheduled downgrade, the day a plan bought during the beta starts ("depois do beta" without a usable date), or null for the other cases.
const getStartLabel = (plan) => {
  if (isDowngradeScheduled(plan)) return tf('billing.plans.startsOn', { date: formatPlanDate(plan.currentPeriodEnd) });
  if (!hasBoughtPlanDuringBeta(plan)) return null;
  const date = getBoughtPlanStart(plan);
  return date ? tf('billing.plans.startsOn', { date }) : t('billing.plans.startsAfterBeta');
};

// Badge beside the plan name: when a bought plan or a scheduled downgrade starts, an upgrade waiting for payment, another pending change, or the plan that fits the active students.
const getPlanBadge = ({ startLabel, pending, awaitingPayment, recommended }) => {
  if (startLabel) return pending ? <Badge tone="brand" variant="tag">{startLabel}</Badge> : undefined;
  if (pending) {
    const label = awaitingPayment ? t('billing.plans.awaitingPayment') : t('billing.plans.pending');
    return <Badge tone="warning" variant="tag">{label}</Badge>;
  }
  return recommended ? <Badge tone="brand" variant="tag">{t('billing.plans.recommended')}</Badge> : undefined;
};

// Note above the change button: what the upgrade costs today, or that the amount is loading; nothing without a preview.
const getUpgradeNote = (preview) => {
  if (!preview) return undefined;
  if (preview.status === 'loading') return { detail: t('billing.plans.upgradeToday.loading') };
  if (preview.amount === 0) return { title: t('billing.plans.upgradeToday.noCharge') };
  return {
    title: tf('billing.plans.upgradeToday.charge', { amount: formatCurrencyBRL(preview.amount) }),
    detail: t('billing.plans.upgradeToday.chargeDetail'),
  };
};

// The plan cards of the catalog for one cycle.
const PlanGrid = ({ plan, plans, cycle, onSubscribe, onChange, onKeep, keeping, upgradePreviews }) => {
  const subscriber = isSubscriber(plan);
  const canKeep = Boolean(plan.pendingTier) && !plan.cancelAtPeriodEnd;
  const shownPreviews = plan.cancelAtPeriodEnd || isOtherCycle(plan, cycle) ? undefined : upgradePreviews;
  const changeLocked = isChangeLocked(plan, cycle);
  const handlers = { keep: () => onKeep?.(), change: onChange, subscribe: onSubscribe };
  const bought = hasBoughtPlanDuringBeta(plan);
  const startLabel = getStartLabel(plan);
  const awaitingPayment = isUpgradeAwaitingPayment(plan);
  // why: with a plan already bought (or in use) there is nothing left to recommend.
  const recommendedTier = subscriber || bought ? null : pickRecommendedTier(plans, plan.usage?.students?.active ?? 0);
  const founder = hasFounderRight(plan);
  return (
    <div className="billing-plans">
      {plans.map((catalogPlan) => {
        const planName = getTierLabel(catalogPlan.tier);
        const current = bought ? catalogPlan.tier === plan.pendingTier : subscriber && catalogPlan.tier === plan.tier;
        const recommended = catalogPlan.tier === recommendedTier;
        const kind = getActionKind({ current, subscriber, canKeep, bought });
        return (
          <PlanCard
            key={catalogPlan.tier}
            title={planName}
            current={current}
            price={{ ...getCyclePrice(catalogPlan, cycle), note: buildPriceNote(catalogPlan, cycle, founder) }}
            features={buildPlanFeatures(catalogPlan)}
            badge={getPlanBadge({ startLabel, pending: plan.pendingTier === catalogPlan.tier, awaitingPayment, recommended })}
            actionNote={kind === 'change' ? getUpgradeNote(shownPreviews?.[catalogPlan.tier]) : undefined}
            action={(
              <PlanAction
                kind={kind}
                planName={planName}
                recommended={recommended}
                disabled={changeLocked}
                busy={keeping}
                onSelect={() => handlers[kind]?.(catalogPlan)}
              />
            )}
          />
        );
      })}
    </div>
  );
};

const planShape = PropTypes.shape({
  tier: PropTypes.string.isRequired,
  pendingTier: PropTypes.string,
  billingCycle: PropTypes.string,
  cancelAtPeriodEnd: PropTypes.bool,
  founder: PropTypes.object,
  usage: PropTypes.object,
});

const upgradePreviewsShape = PropTypes.objectOf(PropTypes.shape({
  status: PropTypes.oneOf(['loading', 'ready']).isRequired,
  amount: PropTypes.number,
}));

PlanGrid.propTypes = {
  plan: planShape.isRequired,
  plans: PropTypes.arrayOf(PropTypes.object).isRequired,
  cycle: PropTypes.oneOf(CYCLES).isRequired,
  onSubscribe: PropTypes.func.isRequired,
  onChange: PropTypes.func.isRequired,
  onKeep: PropTypes.func,
  keeping: PropTypes.bool.isRequired,
  upgradePreviews: upgradePreviewsShape,
};

// "Planos" section: monthly / yearly switch and one card per purchasable plan, with the prices this trainer pays. `catalog` is the load state of the catalog (`data`, `error`, `reload`); `onKeep` undoes a pending change (`keeping` while it runs); `upgradePreviews` says by tier what an upgrade costs today.
const BillingPlans = ({ plan, catalog, cycle, onCycleChange, onSubscribe, onChange, onKeep, keeping = false, upgradePreviews }) => {
  const plans = Array.isArray(catalog.data?.plans) ? catalog.data.plans : null;
  // why: an answer without `plans` is a broken catalog, not one still loading.
  const error = catalog.error || (catalog.data && !plans ? t('billing.plans.loadError') : null);
  const retry = <button type="button" className="btn btn--secondary" onClick={() => catalog.reload()}>{t('billing.retry')}</button>;
  return (
    <section className="section-card billing-section" aria-label={t('billing.plans.title')}>
      <div className="billing-section__head">
        <div className="billing-section__intro">
          <h2 className="billing-section__title type-h3">{t('billing.plans.title')}</h2>
          <p className="billing-section__text type-body">{buildIntro(plan)}</p>
        </div>
        <Segmented
          ariaLabel={t('billing.cycle.aria')}
          items={CYCLES.map((id) => ({ id, label: t(`billing.cycle.${id}`) }))}
          value={cycle}
          onChange={onCycleChange}
        />
      </div>
      {isOtherCycle(plan, cycle) && (
        <p className="billing-section__text type-caption">{t(`billing.plans.cycleLocked.${plan.billingCycle}`)}</p>
      )}
      {isCancelledInPeriod(plan) && (
        <p className="billing-section__text type-caption">{t('billing.plans.reactivateToChange')}</p>
      )}
      {hasBoughtPlanDuringBeta(plan) && (
        <p className="billing-section__text type-caption">
          {tf('billing.plans.changeAfterStart', { plan: getTierLabel(plan.pendingTier) })}
        </p>
      )}
      {plans && (
        <PlanGrid
          plan={plan}
          plans={plans}
          cycle={cycle}
          onSubscribe={onSubscribe}
          onChange={onChange}
          onKeep={onKeep}
          keeping={keeping}
          upgradePreviews={upgradePreviews}
        />
      )}
      {!plans && error && <Banner tone="error" action={retry}>{error}</Banner>}
      {!plans && !error && <p className="billing-section__text type-body" role="status">{t('billing.loading')}</p>}
      <p className="billing-section__footnote type-caption">{t('billing.plans.footnote')}</p>
    </section>
  );
};

BillingPlans.propTypes = {
  plan: planShape.isRequired,
  catalog: PropTypes.shape({
    data: PropTypes.object,
    error: PropTypes.string,
    reload: PropTypes.func.isRequired,
  }).isRequired,
  cycle: PropTypes.oneOf(CYCLES).isRequired,
  onCycleChange: PropTypes.func.isRequired,
  onSubscribe: PropTypes.func.isRequired,
  onChange: PropTypes.func.isRequired,
  onKeep: PropTypes.func,
  keeping: PropTypes.bool,
  upgradePreviews: upgradePreviewsShape,
};

export default BillingPlans;
