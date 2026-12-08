import PropTypes from 'prop-types';
import { Copy, ExternalLink } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { formatCurrencyBRL } from '../../utils/currencyFormat';
import { BILLING_TIME_ZONE } from '../../constants/platformPlan';
import { formatDateForDisplay, isAfterTodayInTimeZone } from '../../utils/dateFormat';
import { hasPixData, isChargePending } from '../../utils/platformPlan';
import { t, tf } from '../../i18n';

const QR_PREFIX = 'data:image/png;base64,';

// Read-only Pix code with the button that copies it.
const PixCode = ({ code }) => {
  const { showToast } = useToast();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(t('billing.payment.copied'), 'success');
    } catch {
      showToast(t('billing.payment.copyFailed'), 'error');
    }
  };

  return (
    <div className="billing-pix__code">
      <input className="input" readOnly value={code} aria-label={t('billing.payment.pixCode')} />
      <button type="button" className="btn btn--secondary" onClick={handleCopy}>
        <Copy size={16} strokeWidth={2} aria-hidden="true" />
        {t('billing.payment.copy')}
      </button>
    </div>
  );
};

PixCode.propTypes = { code: PropTypes.string.isRequired };

// Pix data of a charge: QR code and copy-and-paste code.
const PixPayment = ({ payment }) => (
  <>
    <p className="billing-form__lead type-body">{t('billing.payment.pixText')}</p>
    {payment.qrCode && (
      <img className="billing-pix__qr" src={`${QR_PREFIX}${payment.qrCode}`} alt={t('billing.payment.qrAlt')} />
    )}
    {payment.pixCopyPaste && <PixCode code={payment.pixCopyPaste} />}
  </>
);

// Link to the hosted page where a card charge is paid.
const CardPayment = ({ payment }) => (
  <>
    <p className="billing-form__lead type-body">{t('billing.payment.cardText')}</p>
    <a className="btn btn--primary billing-pix__link" href={payment.checkoutUrl} target="_blank" rel="noopener noreferrer">
      <ExternalLink size={16} strokeWidth={2} aria-hidden="true" />
      {t('billing.payment.openPage')}
    </a>
  </>
);

const paymentShape = PropTypes.shape({
  checkoutUrl: PropTypes.string,
  qrCode: PropTypes.string,
  pixCopyPaste: PropTypes.string,
  amount: PropTypes.number,
  firstChargeDate: PropTypes.string,
});

PixPayment.propTypes = { payment: paymentShape.isRequired };
CardPayment.propTypes = { payment: paymentShape.isRequired };

// Sentence that closes the caption: nothing while the charge is pending, the early-payment note when the plan starts later.
const getClosingText = (pending, deferred) => {
  if (pending) return null;
  return deferred ? t('billing.payment.paidEarlyNote') : t('billing.payment.afterPay');
};

// Date and closing sentences under the instructions; a card paying for a plan that starts later gets a single sentence.
const getCaptionTexts = (payment, { pix, pending }) => {
  const { firstChargeDate } = payment;
  if (!firstChargeDate) return { dateText: null, closingText: getClosingText(pending, false) };
  const date = formatDateForDisplay(firstChargeDate);
  const deferred = !pending && isAfterTodayInTimeZone(firstChargeDate, BILLING_TIME_ZONE);
  if (deferred && !pix) return { dateText: tf('billing.payment.cardChargedNow', { date }), closingText: null };
  return { dateText: `${tf('billing.payment.firstCharge', { date })}.`, closingText: getClosingText(pending, deferred) };
};

// How to pay the charge a checkout or a plan change returned: Pix, the hosted card page, or a note when it is not created yet.
const PaymentInstructions = ({ payment }) => {
  const pix = hasPixData(payment);
  const pending = isChargePending(payment);
  const { dateText, closingText } = getCaptionTexts(payment, { pix, pending });
  return (
    <div className="billing-pix">
      {pix && <PixPayment payment={payment} />}
      {!pix && payment.checkoutUrl && <CardPayment payment={payment} />}
      {pending && <p className="billing-form__lead type-body">{t('billing.payment.pendingText')}</p>}
      <p className="billing-form__text type-caption">
        {payment.amount > 0 && <span>{tf('billing.payment.amount', { amount: formatCurrencyBRL(payment.amount) })}. </span>}
        {dateText && <span>{dateText} </span>}
        {closingText && <span>{closingText}</span>}
      </p>
    </div>
  );
};

PaymentInstructions.propTypes = { payment: paymentShape.isRequired };

export default PaymentInstructions;
