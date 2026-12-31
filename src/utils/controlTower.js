import { formatCurrencyBRL } from './currencyFormat';
import { t } from '../i18n';

// Finance numbers older than this are shown dimmed and ask for an update instead of linking
const FINANCE_FRESHNESS_MS = 15 * 60 * 1000;

export const FINANCE_PATH = '/trainer/financeiro';
export const FINANCE_OVERDUE_PATH = '/trainer/financeiro?status=overdue';

export const CONTROL_TOWER_VIEWS = { RETRY: 'retry', WELCOME: 'welcome', DATA: 'data', SKELETON: 'skeleton' };

// Decides which body the panel shows; null when there is neither data, nor loading, nor error.
export const getControlTowerView = ({ data, loading, error, rosterEmpty }) => {
  if (data === null && !loading && error) return CONTROL_TOWER_VIEWS.RETRY;
  if (rosterEmpty) return CONTROL_TOWER_VIEWS.WELCOME;
  if (data !== null) return CONTROL_TOWER_VIEWS.DATA;
  return loading ? CONTROL_TOWER_VIEWS.SKELETON : null;
};

// Message of the retry state: the error text when there is one, a generic one otherwise.
export const getRetryMessage = (error) => (
  typeof error === 'string' && error ? error : t('controlTower.retryFallback')
);

// Whether the finance numbers are too old to be trusted.
export const isFinanceStale = (generatedAt) => {
  if (!generatedAt) return false;
  const generatedMs = new Date(generatedAt).getTime();
  if (Number.isNaN(generatedMs)) return false;
  return Date.now() - generatedMs > FINANCE_FRESHNESS_MS;
};

// Formats an adherence given as a number or a numeric string ("78.50") as "78,5%".
export const formatAdherencePct = (pct) =>
  `${Number(pct).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

// Text and direction of the adherence change in percentage points, or null without a value.
export const formatAdherenceDeltaPp = (deltaPp) => {
  if (deltaPp === null || deltaPp === undefined) return null;
  const numeric = Number(deltaPp);
  if (!Number.isFinite(numeric)) return null;
  const rounded = Math.round(numeric * 10) / 10;
  if (rounded === 0) return { text: '0 pp', direction: 'neutral' };
  const abs = Math.abs(rounded).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return rounded > 0
    ? { text: `+${abs} pp`, direction: 'up' }
    : { text: `−${abs} pp`, direction: 'down' };
};

// "1 PR" or "{count} PRs".
export const formatPrCount = (count) => (count === 1 ? t('controlTower.pulse.weekPr.countOne') : (t('controlTower.pulse.weekPr.countOther') || '').replace('{count}', String(count)));

// Support text of the overdue metric: the amount, or the cue to update while stale.
export const overdueSubcue = (stale, amount) => (stale
  ? t('controlTower.finance.overdue.subcueStale')
  : (t('controlTower.finance.overdue.subcueAmount') || '').replace('{amount}', formatCurrencyBRL(amount)));
