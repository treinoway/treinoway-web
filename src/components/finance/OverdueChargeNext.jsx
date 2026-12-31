import PropTypes from 'prop-types';
import { Check } from 'lucide-react';
import RowMenu from '../RowMenu';
import { t, tCount, tf } from '../../i18n';
import { formatMoneyBRL, todayDateString } from '../../utils/subscriptionHelpers';
import { buildCycleLabels, buildDateText, buildMenuItems, buildPlanText } from '../../utils/paymentRowText';

// "Venceu 10/12, há 21 dias"; only the due date when the API gives no day count.
const buildDueText = (payment, today) => {
  const due = buildDateText(payment, today);
  if (!payment.daysOverdue) return due;
  return tf('finance.block.overdueSince', { due, days: tCount('finance.count.day', payment.daysOverdue) });
};

// "Marcar pago" and the ⋮ menu of the charge.
const OverdueActions = ({ payment, labels, isPrimary, isMutating, handlers }) => (
  <div className="overdue-charge-next__actions">
    <button
      type="button"
      className={`btn ${isPrimary ? 'btn--primary' : 'btn--secondary'}`}
      onClick={() => handlers.onMarkPaid(payment)}
      disabled={isMutating}
      aria-label={isMutating ? undefined : labels.markPaidAria}
    >
      <Check size={16} strokeWidth={2} aria-hidden="true" />
      {isMutating ? t('finance.loading') : t('finance.row.markPaid')}
    </button>
    <RowMenu ariaLabel={labels.menuAria} extraItems={buildMenuItems(payment, handlers)} triggerDisabled={isMutating} />
  </div>
);

OverdueActions.propTypes = {
  payment: PropTypes.object.isRequired,
  labels: PropTypes.object.isRequired,
  isPrimary: PropTypes.bool.isRequired,
  isMutating: PropTypes.bool.isRequired,
  handlers: PropTypes.object.isRequired,
};

/** Overdue charge of the "Assinatura" section in UI next, on the danger tone: due date, value, cycle, plan and actions (none when `readOnly`). */
const OverdueChargeNext = ({ payment, isPrimary = false, isMutating = false, readOnly = false, handlers }) => {
  const today = todayDateString();
  const labels = buildCycleLabels(payment, today);

  return (
    <article className="overdue-charge-next" aria-busy={isMutating || undefined}>
      <div className="overdue-charge-next__head">
        <div className="overdue-charge-next__text">
          <h4 className="type-body-lg-strong">{t('finance.block.overdueTitle')}</h4>
          <p className="type-body">{buildDueText(payment, today)}</p>
        </div>
        <span className="overdue-charge-next__amount type-h2">{formatMoneyBRL(payment.amount)}</span>
      </div>
      <p className="overdue-charge-next__meta type-caption">{`${labels.title} · ${buildPlanText(payment)}`}</p>
      {payment.notes && (
        <p className="overdue-charge-next__meta type-caption">{tf('finance.row.notes', { notes: payment.notes })}</p>
      )}
      {!readOnly && (
        <OverdueActions payment={payment} labels={labels} isPrimary={isPrimary} isMutating={isMutating} handlers={handlers} />
      )}
    </article>
  );
};

OverdueChargeNext.propTypes = {
  payment: PropTypes.object.isRequired,
  isPrimary: PropTypes.bool,
  isMutating: PropTypes.bool,
  readOnly: PropTypes.bool,
  handlers: PropTypes.object.isRequired,
};

export default OverdueChargeNext;
