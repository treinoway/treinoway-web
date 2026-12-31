import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';
import Avatar from '../ds/Avatar';
import ListTable, { ListTableRow } from '../ds/ListTable';
import PaymentStatusBadge from './PaymentStatusBadge';
import { t, tCount, tf } from '../../i18n';
import useFinanceCopy from '../../hooks/useFinanceCopy';
import { useUiVersion } from '../../contexts/UiVersionContext';
import {
  PAYMENT_STATUS,
  formatMoneyBRL,
  formatShortDate,
  todayDateString,
} from '../../utils/subscriptionHelpers';
import { buildDateText, buildMenuItems, buildPlanText, isOpenPayment } from '../../utils/paymentRowText';

const COLUMN = Object.freeze({
  STATUS: 'status',
  PLAN: 'plan',
  DUE: 'due',
  AMOUNT: 'amount',
  ACTION: 'action',
});

const COLUMNS = [
  { key: COLUMN.STATUS, label: t('finance.table.status') },
  { key: COLUMN.PLAN, label: t('finance.table.plan') },
  { key: COLUMN.DUE, label: t('finance.table.due') },
  { key: COLUMN.AMOUNT, label: t('finance.table.amount') },
  { key: COLUMN.ACTION, label: t('finance.table.action'), hiddenLabel: true },
];

// In the next look the overdue days sit under the due date, so there is no status column.
const COLUMNS_NEXT = COLUMNS.filter(({ key }) => key !== COLUMN.STATUS);

const handlersShape = PropTypes.shape({
  onMarkPaid: PropTypes.func.isRequired,
  onMarkPaidOnDate: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onRevert: PropTypes.func.isRequired,
  onVoid: PropTypes.func.isRequired,
});

const paymentShape = PropTypes.shape({
  id: PropTypes.string.isRequired,
  amount: PropTypes.string,
  dueDate: PropTypes.string,
  effectiveStatus: PropTypes.oneOf(Object.values(PAYMENT_STATUS)).isRequired,
  daysOverdue: PropTypes.number,
  paidAt: PropTypes.string,
  subscriptionStatus: PropTypes.string,
  student: PropTypes.shape({ id: PropTypes.string, name: PropTypes.string, avatarUrl: PropTypes.string }),
  plan: PropTypes.shape({ name: PropTypes.string }),
});

// Student name and accessible labels of a charge row, named after the student (or the audience's unnamed fallback).
const buildLabels = (payment, today, unnamedLabel) => {
  const name = payment.student?.name || unnamedLabel;
  return {
    name,
    studentLinkAria: tf('finance.row.studentLinkAria', { name }),
    markPaidAria: tf('finance.row.markPaidAria', { name, amount: formatMoneyBRL(payment.amount) }),
    menuAria: tf('finance.row.menuAria', { name, date: formatShortDate(payment.dueDate, today) }),
  };
};

// The single visible action of an open charge; shows the loading label while the charge is being changed.
const MarkPaidButton = ({ payment, ariaLabel, isMutating, onMarkPaid }) => (
  <button
    type="button"
    className="btn btn--secondary"
    onClick={() => onMarkPaid(payment)}
    disabled={isMutating}
    aria-label={isMutating ? undefined : ariaLabel}
  >
    {isMutating ? t('finance.loading') : t('finance.row.markPaid')}
  </button>
);

MarkPaidButton.propTypes = {
  payment: paymentShape.isRequired,
  ariaLabel: PropTypes.string.isRequired,
  isMutating: PropTypes.bool.isRequired,
  onMarkPaid: PropTypes.func.isRequired,
};

// Date of a charge with its days overdue below (next look).
const DueCellNext = ({ payment, today }) => (
  <span className="charge-due-next">
    <span>{buildDateText(payment, today)}</span>
    {payment.effectiveStatus === PAYMENT_STATUS.OVERDUE && payment.daysOverdue > 0 && (
      <span className="charge-due-next__late">{tCount('finance.count.dayLate', payment.daysOverdue)}</span>
    )}
  </span>
);

DueCellNext.propTypes = { payment: paymentShape.isRequired, today: PropTypes.string.isRequired };

// Column cells of a charge row; the action cell holds "Marcar pago" only while the charge is open and writable.
const buildChargeCells = (payment, { today, labels, isMutating, readOnly, isNext, onMarkPaid }) => {
  const action = !readOnly && isOpenPayment(payment) && (
    <MarkPaidButton
      payment={payment}
      ariaLabel={labels.markPaidAria}
      isMutating={isMutating}
      onMarkPaid={onMarkPaid}
    />
  );
  return {
    [COLUMN.STATUS]: <PaymentStatusBadge status={payment.effectiveStatus} daysOverdue={payment.daysOverdue} />,
    [COLUMN.PLAN]: <span className="library-table__wrap">{buildPlanText(payment)}</span>,
    [COLUMN.DUE]: isNext ? <DueCellNext payment={payment} today={today} /> : buildDateText(payment, today),
    [COLUMN.AMOUNT]: formatMoneyBRL(payment.amount),
    [COLUMN.ACTION]: action,
  };
};

// One charge of the Financeiro overview: student, status, plan, date, amount, "Marcar pago" and the menu (both dropped when `readOnly`).
const ChargeRow = ({ payment, isMutating, readOnly, handlers }) => {
  const navigate = useNavigate();
  const { isNext } = useUiVersion();
  const { ft } = useFinanceCopy();
  const today = todayDateString();
  const labels = buildLabels(payment, today, ft('finance.unnamedStudent'));
  const studentId = payment.student?.id;
  const rowMenuProps = readOnly ? undefined : {
    ariaLabel: labels.menuAria,
    extraItems: buildMenuItems(payment, handlers),
    triggerDisabled: isMutating,
  };

  const handleOpen = () => navigate(`/financeiro/alunos/${studentId}`, {
    state: { studentName: labels.name },
  });

  return (
    <ListTableRow
      lead={<Avatar name={payment.student?.name || ''} src={payment.student?.avatarUrl ?? undefined} />}
      title={labels.name}
      ariaLabel={labels.studentLinkAria}
      onOpen={studentId ? handleOpen : undefined}
      muted={payment.effectiveStatus === PAYMENT_STATUS.CANCELLED}
      busy={isMutating}
      cells={buildChargeCells(payment, { today, labels, isMutating, readOnly, isNext, onMarkPaid: handlers.onMarkPaid })}
      rowMenuProps={rowMenuProps}
    />
  );
};

ChargeRow.propTypes = {
  payment: paymentShape.isRequired,
  isMutating: PropTypes.bool.isRequired,
  readOnly: PropTypes.bool.isRequired,
  handlers: handlersShape.isRequired,
};

// Charges of one status section of the Financeiro overview as a design-system table; `readOnly` offers no payment write.
const ChargesTable = ({ payments, mutatingId, readOnly = false, handlers }) => {
  const { ft } = useFinanceCopy();
  const { isNext } = useUiVersion();
  return (
    <ListTable nameLabel={ft('finance.table.student')} columns={isNext ? COLUMNS_NEXT : COLUMNS}>
      {payments.map((payment) => (
        <ChargeRow
          key={payment.id}
          payment={payment}
          isMutating={mutatingId === payment.id}
          readOnly={readOnly}
          handlers={handlers}
        />
      ))}
    </ListTable>
  );
};

ChargesTable.propTypes = {
  payments: PropTypes.arrayOf(paymentShape).isRequired,
  mutatingId: PropTypes.string,
  readOnly: PropTypes.bool,
  handlers: handlersShape.isRequired,
};

export default ChargesTable;
