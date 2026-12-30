import PropTypes from 'prop-types';
import Badge from '../ds/Badge';
import ListTable, { ListTableRow } from '../ds/ListTable';
import { formatCurrencyBRL } from '../../utils/currencyFormat';
import { formatDateForDisplay } from '../../utils/dateFormat';
import { getPaymentMethodLabel, getPaymentStatusBadge } from '../../utils/platformPlan';
import { t } from '../../i18n';

const REFUNDED_STATUS = 'REFUNDED';

// Columns of the charges table after the description; the link column keeps its header for assistive tech only.
const buildColumns = () => [
  { key: 'dueDate', label: t('billing.charges.dueDate') },
  { key: 'method', label: t('billing.charges.method') },
  { key: 'amount', label: t('billing.charges.amount') },
  { key: 'status', label: t('billing.charges.status') },
  { key: 'invoice', label: t('billing.charges.invoice'), hiddenLabel: true },
];

// Cells of one charge; the link to the hosted invoice shows only when the charge has one and links are allowed.
const buildCells = (payment, showLinks) => {
  const status = getPaymentStatusBadge(payment.status);
  return {
    dueDate: formatDateForDisplay(payment.dueDate),
    method: getPaymentMethodLabel(payment.billingType),
    amount: <span className="billing-charges__amount">{formatCurrencyBRL(payment.amount)}</span>,
    status: <Badge tone={status.tone}>{status.label}</Badge>,
    invoice: showLinks && payment.invoiceUrl ? (
      <a className="text-link" href={payment.invoiceUrl} target="_blank" rel="noopener noreferrer">
        {t('billing.charges.openInvoice')}
      </a>
    ) : null,
  };
};

// Caption of a refunded charge: how long the money takes to show on the card statement; undefined for any other status.
const getRefundNotice = (status) => (status === REFUNDED_STATUS ? t('billing.charges.refundNotice') : undefined);

/** "Cobranças" section: the charges of the subscription, newest first, in a ListTable. */
const BillingCharges = ({ payments, showLinks }) => (
  <section className="section-card billing-section" aria-label={t('billing.charges.title')}>
    <h2 className="billing-section__title type-h3">{t('billing.charges.title')}</h2>
    <ListTable nameLabel={t('billing.charges.description')} columns={buildColumns()}>
      {payments.map((payment) => (
        <ListTableRow
          key={payment.id}
          title={payment.description || '-'}
          subtitle={getRefundNotice(payment.status)}
          cells={buildCells(payment, showLinks)}
        />
      ))}
    </ListTable>
  </section>
);

BillingCharges.propTypes = {
  payments: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string.isRequired,
    description: PropTypes.string,
    amount: PropTypes.number,
    billingType: PropTypes.string,
    status: PropTypes.string,
    dueDate: PropTypes.string,
    invoiceUrl: PropTypes.string,
  })).isRequired,
  showLinks: PropTypes.bool.isRequired,
};

export default BillingCharges;
