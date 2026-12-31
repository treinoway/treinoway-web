import PropTypes from 'prop-types';
import { Radar, Wallet, Activity, CircleCheck, Users } from 'lucide-react';
import ControlTile from './ControlTile';
import AdherenceDelta from './controlTower/AdherenceDelta';
import ControlTowerRetry from './controlTower/ControlTowerRetry';
import ControlTowerWelcome from './controlTower/ControlTowerWelcome';
import {
  CONTROL_TOWER_VIEWS, FINANCE_OVERDUE_PATH, FINANCE_PATH, formatAdherenceDeltaPp, formatAdherencePct, formatPrCount,
  getControlTowerView, getRetryMessage, isFinanceStale, overdueSubcue,
} from '../utils/controlTower';
import { formatCurrencyBRL, formatCurrencyCompactBRL } from '../utils/currencyFormat';
import formatRelativeTime from '../utils/relativeTime';
import { t } from '../i18n';

/* ─── Band shell ────────────────────────────────────────────────────────── */

const ControlBand = ({ icon: Icon, label, className, children }) => (
  <div className={`control-band${className ? ` ${className}` : ''}`} aria-live="polite">
    <div className="control-band-overline type-overline">
      <Icon size={16} strokeWidth={2} aria-hidden="true" />
      <span>{label}</span>
    </div>
    <div className="control-band-tiles">{children}</div>
  </div>
);

ControlBand.propTypes = {
  icon: PropTypes.elementType.isRequired,
  label: PropTypes.string.isRequired,
  className: PropTypes.string,
  children: PropTypes.node.isRequired,
};

const ControlBandCalm = ({ icon: Icon, label, message }) => (
  <div className="control-band" aria-live="polite">
    <div className="control-band-overline type-overline">
      <Icon size={16} strokeWidth={2} aria-hidden="true" />
      <span>{label}</span>
    </div>
    <div className="control-band-calm">
      <CircleCheck size={18} strokeWidth={2} className="control-band-calm-icon" aria-hidden="true" />
      <span>{message}</span>
    </div>
  </div>
);

ControlBandCalm.propTypes = {
  icon: PropTypes.elementType.isRequired,
  label: PropTypes.string.isRequired,
  message: PropTypes.string.isRequired,
};

/* ─── Radar band ────────────────────────────────────────────────────────── */

/**
 * Attention-by-exception: a metric only earns a tile when it is non-zero.
 * When all four counts are zero the band collapses to a single calm line —
 * "menos é mais" means the panel should visibly shrink when there is
 * nothing to act on, not fill the row with muted zero tiles.
 */
const RadarBand = ({ plans, routines }) => {
  const allZero = plans.expiredCount === 0 && plans.renewingSoonCount === 0
    && routines.expiredCount === 0 && routines.expiringSoonCount === 0;

  if (allZero) {
    return (
      <ControlBandCalm
        icon={Radar}
        label={t('controlTower.radar.label')}
        message={t('controlTower.radar.calmMessage')}
      />
    );
  }

  return (
    <ControlBand icon={Radar} label={t('controlTower.radar.label')}>
      {plans.expiredCount > 0 && (
        <ControlTile
          label={t('controlTower.radar.expiredPlans.label')}
          value={plans.expiredCount}
          subcue={t('controlTower.radar.expiredPlans.subcue')}
          severity="critical"
          to="/trainer/students?status=vencido"
          ariaLabel={(t('controlTower.radar.expiredPlans.ariaLabel') || '').replace('{count}', String(plans.expiredCount))}
        />
      )}
      {plans.renewingSoonCount > 0 && (
        <ControlTile
          label={t('controlTower.radar.renewingSoon.label')}
          value={plans.renewingSoonCount}
          subcue={t('controlTower.radar.renewingSoon.subcue')}
          severity="warn"
          to="/trainer/students?status=pendente"
          ariaLabel={(t('controlTower.radar.renewingSoon.ariaLabel') || '').replace('{count}', String(plans.renewingSoonCount))}
        />
      )}
      {routines.expiredCount > 0 && (
        <ControlTile
          label={t('controlTower.radar.expiredRoutines.label')}
          value={routines.expiredCount}
          subcue={t('controlTower.radar.expiredRoutines.subcue')}
          severity="critical"
        />
      )}
      {routines.expiringSoonCount > 0 && (
        <ControlTile
          label={t('controlTower.radar.routinesExpiringSoon.label')}
          value={routines.expiringSoonCount}
          subcue={t('controlTower.radar.routinesExpiringSoon.subcue')}
          severity="warn"
        />
      )}
    </ControlBand>
  );
};

RadarBand.propTypes = {
  plans: PropTypes.shape({
    expiredCount: PropTypes.number.isRequired,
    renewingSoonCount: PropTypes.number.isRequired,
  }).isRequired,
  routines: PropTypes.shape({
    expiredCount: PropTypes.number.isRequired,
    expiringSoonCount: PropTypes.number.isRequired,
  }).isRequired,
};

/* ─── Financeiro band ───────────────────────────────────────────────────── */

const FinanceiroBand = ({ finance, generatedAt, onRetry }) => {
  const stale = isFinanceStale(generatedAt);
  const hasOverdue = finance.overdueCount > 0;

  return (
    <ControlBand icon={Wallet} label={t('controlTower.finance.label')} className="control-band--finance">
      <ControlTile
        label={t('controlTower.finance.monthReceived')}
        value={formatCurrencyCompactBRL(finance.monthReceived)}
        severity="neutral"
        dimmed={stale}
        to={FINANCE_PATH}
        ariaLabel={(t('controlTower.finance.monthReceivedAriaLabel') || '').replace('{amount}', formatCurrencyBRL(finance.monthReceived))}
      />
      <ControlTile
        label={t('controlTower.finance.totalReceived')}
        value={formatCurrencyCompactBRL(finance.totalReceived)}
        severity="neutral"
        dimmed={stale}
      />
      {hasOverdue && (
        <ControlTile
          label={t('controlTower.finance.overdue.label')}
          value={finance.overdueCount}
          subcue={overdueSubcue(stale, finance.overdueAmount)}
          severity="critical"
          dimmed={stale}
          to={!stale ? FINANCE_OVERDUE_PATH : undefined}
          onAction={stale ? onRetry : undefined}
          ariaLabel={(t('controlTower.finance.overdue.ariaLabel') || '').replace('{count}', String(finance.overdueCount))}
        />
      )}
    </ControlBand>
  );
};

FinanceiroBand.propTypes = {
  finance: PropTypes.shape({
    monthReceived: PropTypes.oneOfType([PropTypes.number, PropTypes.string]).isRequired,
    totalReceived: PropTypes.oneOfType([PropTypes.number, PropTypes.string]).isRequired,
    overdueCount: PropTypes.number.isRequired,
    overdueAmount: PropTypes.oneOfType([PropTypes.number, PropTypes.string]).isRequired,
  }).isRequired,
  generatedAt: PropTypes.string.isRequired,
  onRetry: PropTypes.func.isRequired,
};

/* ─── Pulso band ────────────────────────────────────────────────────────── */

const PulsoBand = ({ engagement }) => {
  const hasInactive = engagement.inactiveStudentsCount > 0;
  const delta = formatAdherenceDeltaPp(engagement.adherenceDeltaPp);
  const prCount = engagement.weekPrCount;

  return (
    <ControlBand icon={Activity} label={t('controlTower.pulse.label')}>
      <ControlTile
        label={t('controlTower.pulse.inactiveStudents.label')}
        value={engagement.inactiveStudentsCount}
        subcue={hasInactive ? t('controlTower.pulse.inactiveStudents.subcue') : undefined}
        severity={hasInactive ? 'warn' : 'neutral'}
        icon={Users}
        to={hasInactive ? '/trainer/students' : undefined}
        ariaLabel={(t('controlTower.pulse.inactiveStudents.ariaLabel') || '').replace('{count}', String(engagement.inactiveStudentsCount))}
      />
      <ControlTile
        label={t('controlTower.pulse.adherenceMonth')}
        value={formatAdherencePct(engagement.adherenceMonthPct)}
        subcue={delta && <AdherenceDelta {...delta} />}
        severity="neutral"
      />
      {prCount > 0 ? (
        <ControlTile
          label={t('controlTower.pulse.weekPr.label')}
          value={formatPrCount(prCount)}
          severity="celebration"
        />
      ) : (
        <ControlTile
          label={t('controlTower.pulse.weekPr.label')}
          value={t('controlTower.pulse.weekPr.empty')}
          severity="neutral"
          valueFamily="message"
        />
      )}
    </ControlBand>
  );
};

PulsoBand.propTypes = {
  engagement: PropTypes.shape({
    inactiveStudentsCount: PropTypes.number.isRequired,
    adherenceMonthPct: PropTypes.oneOfType([PropTypes.number, PropTypes.string]).isRequired,
    adherenceDeltaPp: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    weekPrCount: PropTypes.number.isRequired,
  }).isRequired,
};

/* ─── Skeleton ───────────────────────────────────────────── */

const ControlBandSkeleton = ({ icon: Icon, label, tiles }) => (
  <div className="control-band">
    <div className="control-band-overline type-overline">
      <Icon size={16} strokeWidth={2} aria-hidden="true" />
      <span>{label}</span>
    </div>
    <div className="control-band-tiles">
      {Array.from({ length: tiles }, (_, i) => (
        <div key={i} className="skeleton control-tile-skeleton" />
      ))}
    </div>
  </div>
);

ControlBandSkeleton.propTypes = {
  icon: PropTypes.elementType.isRequired,
  label: PropTypes.string.isRequired,
  tiles: PropTypes.number.isRequired,
};

const ControlTowerSkeleton = () => (
  <div aria-busy="true" aria-label={t('controlTower.loadingAria')}>
    <ControlBandSkeleton icon={Radar} label={t('controlTower.radar.label')} tiles={4} />
    <ControlBandSkeleton icon={Wallet} label={t('controlTower.finance.label')} tiles={3} />
    <ControlBandSkeleton icon={Activity} label={t('controlTower.pulse.label')} tiles={3} />
  </div>
);

/* ─── ControlTower ──────────────────────────────────────────────────────── */

/**
 * "Sua semana em foco" — the trainer Home attention panel. A single card
 * surface with three bands (Radar / Financeiro / Pulso) fed by one data
 * source (useTrainerDashboard / GET /trainer/dashboard). Each band renders
 * its pendências as a responsive tile-card grid; attention-by-exception
 * means Radar and the Financeiro "em atraso" tile disappear entirely when
 * their count is zero, so the panel visibly shrinks when the week is calm.
 */
const ControlTower = ({ data, loading, error, rosterEmpty, onRetry }) => {
  const view = getControlTowerView({ data, loading, error, rosterEmpty });
  const showData = view === CONTROL_TOWER_VIEWS.DATA;
  const timestamp = showData ? formatRelativeTime(data.generatedAt) : null;

  const title = t('controlTower.title');
  const updatedText = timestamp ? (t('controlTower.updatedPrefix') || '').replace('{timestamp}', timestamp) : null;

  return (
    <section className="control-tower" aria-label={title}>
      <div className="control-tower-header">
        <h2 className="control-tower-title type-h2">{title}</h2>
        {updatedText && <span className="control-tower-timestamp type-caption">{updatedText}</span>}
      </div>

      {view === CONTROL_TOWER_VIEWS.WELCOME && <ControlTowerWelcome />}
      {view === CONTROL_TOWER_VIEWS.SKELETON && <ControlTowerSkeleton />}
      {view === CONTROL_TOWER_VIEWS.RETRY && <ControlTowerRetry message={getRetryMessage(error)} onRetry={onRetry} />}

      {showData && (
        <>
          <RadarBand plans={data.plans} routines={data.routines} />
          <FinanceiroBand finance={data.finance} generatedAt={data.generatedAt} onRetry={onRetry} />
          <PulsoBand engagement={data.engagement} />
        </>
      )}
    </section>
  );
};

ControlTower.propTypes = {
  data: PropTypes.shape({
    plans: PropTypes.object,
    routines: PropTypes.object,
    finance: PropTypes.object,
    engagement: PropTypes.object,
    generatedAt: PropTypes.string,
  }),
  loading: PropTypes.bool,
  error: PropTypes.oneOfType([PropTypes.bool, PropTypes.string]),
  rosterEmpty: PropTypes.bool,
  onRetry: PropTypes.func.isRequired,
};

export default ControlTower;
