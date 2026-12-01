import PropTypes from 'prop-types';
import RowMenu from '../RowMenu';
import PaymentStatusBadge from './PaymentStatusBadge';
import { t, tf } from '../../i18n';
import { PAYMENT_ROW_VARIANT } from '../../constants/finance';
import {
  PAYMENT_STATUS,
  formatCyclePeriod,
  formatMoneyBRL,
  formatShortDate,
  todayDateString,
} from '../../utils/subscriptionHelpers';
import { buildDateText, buildMenuItems, buildPlanText, isOpenPayment } from '../../utils/paymentRowText';

// Title and accessible labels of a history row, named after the cycle and the due date.
const buildLabels = (payment, today) => {
  const dueShort = formatShortDate(payment.dueDate, today);
  return {
    title: formatCyclePeriod(payment.cycleStartDate, payment.cycleEndDate),
    markPaidAria: tf('finance.row.markPaidAriaHistory', { date: dueShort }),
    menuAria: tf('finance.row.menuAriaHistory', { date: dueShort }),
  };
};

// Row class, with the void modifier on a cancelled charge.
const buildRowClass = (payment) => [
  'charge-row',
  payment.effectiveStatus === PAYMENT_STATUS.CANCELLED ? 'charge-row--void' : '',
].filter(Boolean).join(' ');

/**
 * One charge row of the history / StudentDetail lists, identified by its cycle period.
 *
 * Status comes from the API and is shown as a Badge — never a stripe. One visible action
 * ("Marcar pago" on open charges) + the ⋮ menu. The Financeiro overview uses ChargesTable instead.
 */
const PaymentRow = ({
  payment,
  isMutating = false,
  onMarkPaid,
  onMarkPaidOnDate,
  onEdit,
  onRevert,
  onVoid,
}) => {
  const today = todayDateString();
  const labels = buildLabels(payment, today);
  const menuItems = buildMenuItems(payment, { onMarkPaidOnDate, onEdit, onRevert, onVoid });

  return (
    <article className={buildRowClass(payment)} aria-busy={isMutating || undefined}>
      <div className="charge-row__identity">
        <p className="charge-row__title type-h4" title={labels.title}>{labels.title}</p>
        <div className="charge-row__meta">
          <PaymentStatusBadge status={payment.effectiveStatus} daysOverdue={payment.daysOverdue} />
          <span className="charge-row__plan type-caption">{buildPlanText(payment)}</span>
          <span className="charge-row__date type-caption">{buildDateText(payment, today)}</span>
        </div>
        {payment.notes && (
          <p className="charge-row__notes type-caption" title={payment.notes}>
            {tf('finance.row.notes', { notes: payment.notes })}
          </p>
        )}
      </div>
      <div className="charge-row__figures">
        <span className="charge-row__amount type-h4">{formatMoneyBRL(payment.amount)}</span>
        <div className="charge-row__action">
          {isOpenPayment(payment) && (
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => onMarkPaid(payment)}
              disabled={isMutating}
              aria-label={isMutating ? undefined : labels.markPaidAria}
            >
              {isMutating ? t('finance.loading') : t('finance.row.markPaid')}
            </button>
          )}
        </div>
      </div>
      <div className="charge-row__menu">
        <RowMenu ariaLabel={labels.menuAria} extraItems={menuItems} triggerDisabled={isMutating} />
      </div>
    </article>
  );
};

PaymentRow.propTypes = {
  payment: PropTypes.shape({
    id: PropTypes.string.isRequired,
    amount: PropTypes.string,
    dueDate: PropTypes.string,
    cycleStartDate: PropTypes.string,
    cycleEndDate: PropTypes.string,
    effectiveStatus: PropTypes.oneOf(Object.values(PAYMENT_STATUS)).isRequired,
    daysOverdue: PropTypes.number,
    paidAt: PropTypes.string,
    notes: PropTypes.string,
    subscriptionStatus: PropTypes.string,
    plan: PropTypes.shape({ name: PropTypes.string }),
  }).isRequired,
  variant: PropTypes.oneOf(Object.values(PAYMENT_ROW_VARIANT)),
  isMutating: PropTypes.bool,
  onMarkPaid: PropTypes.func.isRequired,
  onMarkPaidOnDate: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onRevert: PropTypes.func.isRequired,
  onVoid: PropTypes.func.isRequired,
};

export default PaymentRow;
