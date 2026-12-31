import { t, tf } from '../i18n';
import {
  PAYMENT_STATUS,
  SUBSCRIPTION_STATUS,
  formatCyclePeriod,
  formatPaidAtDate,
  formatShortDate,
} from './subscriptionHelpers';

const OPEN_STATUSES = [PAYMENT_STATUS.OVERDUE, PAYMENT_STATUS.PENDING];

// True when the charge is still open (overdue or pending), so it can be marked as paid.
export const isOpenPayment = (payment) => OPEN_STATUSES.includes(payment.effectiveStatus);

// "Vence/Venceu/Paga em/Venc." text of a charge: the date only picks the verb, never the status.
export const buildDateText = (payment, today) => {
  const dueShort = formatShortDate(payment.dueDate, today);
  switch (payment.effectiveStatus) {
    case PAYMENT_STATUS.PAID:
      return tf('finance.row.paidOn', { date: formatPaidAtDate(payment.paidAt, today) });
    case PAYMENT_STATUS.CANCELLED:
      return tf('finance.row.voidDue', { date: dueShort });
    case PAYMENT_STATUS.OVERDUE:
      return tf('finance.row.duePast', { date: dueShort });
    default:
      return payment.dueDate >= today
        ? tf('finance.row.dueFuture', { date: dueShort })
        : tf('finance.row.duePast', { date: dueShort });
  }
};

// Title and accessible labels of a charge named after its cycle and due date.
export const buildCycleLabels = (payment, today) => {
  const dueShort = formatShortDate(payment.dueDate, today);
  return {
    title: formatCyclePeriod(payment.cycleStartDate, payment.cycleEndDate),
    markPaidAria: tf('finance.row.markPaidAriaHistory', { date: dueShort }),
    menuAria: tf('finance.row.menuAriaHistory', { date: dueShort }),
  };
};

// Plan name of a charge, flagged when the debt comes from a cancelled plan.
export const buildPlanText = (payment) => {
  const planName = payment.plan?.name || t('finance.block.fallbackPlanName');
  return payment.subscriptionStatus === SUBSCRIPTION_STATUS.CANCELLED
    ? `${planName} · ${t('finance.row.planCancelled')}`
    : planName;
};

// Row menu items of a charge, by status: paid → edit/revert, voided → register, open → date/edit/void.
export const buildMenuItems = (payment, handlers) => {
  const edit = { label: t('finance.menu.edit'), onClick: () => handlers.onEdit(payment) };

  switch (payment.effectiveStatus) {
    case PAYMENT_STATUS.PAID:
      return [edit, { label: t('finance.menu.revert'), onClick: () => handlers.onRevert(payment) }];
    case PAYMENT_STATUS.CANCELLED:
      return [{ label: t('finance.menu.registerPayment'), onClick: () => handlers.onMarkPaidOnDate(payment) }];
    default:
      return [
        { label: t('finance.menu.markPaidOnDate'), onClick: () => handlers.onMarkPaidOnDate(payment) },
        edit,
        { label: t('finance.menu.void'), onClick: () => handlers.onVoid(payment), danger: true },
      ];
  }
};
