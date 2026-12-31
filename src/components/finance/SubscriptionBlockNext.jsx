import PropTypes from 'prop-types';
import RowMenu from '../RowMenu';
import PaymentRow from './PaymentRow';
import OverdueChargeNext from './OverdueChargeNext';
import { t, tf } from '../../i18n';
import { PAYMENT_ROW_VARIANT } from '../../constants/finance';
import {
  PAYMENT_STATUS,
  RECURRENCE_PERIOD_LABEL,
  computeNetFromApi,
  formatCentsBRL,
  formatDiscountLine,
  toCents,
} from '../../utils/subscriptionHelpers';

const chargesShape = {
  charges: PropTypes.array.isRequired,
  rowProps: PropTypes.object.isRequired,
};

// True when the charge is past due, as the API says.
const isOverdue = (payment) => payment.effectiveStatus === PAYMENT_STATUS.OVERDUE;

// Overdue charges, oldest first; only the first has the primary button.
const OverdueCharges = ({ charges, rowProps }) => charges.filter(isOverdue).map((payment, index) => (
  <OverdueChargeNext
    key={payment.id}
    payment={payment}
    isPrimary={index === 0}
    isMutating={rowProps.mutatingId === payment.id}
    readOnly={rowProps.readOnly}
    handlers={rowProps.handlers}
  />
));

OverdueCharges.propTypes = chargesShape;

// Open charges that are not due yet, or the line that says there is no open charge at all.
const UpcomingCharges = ({ charges, rowProps }) => {
  const upcoming = charges.filter((payment) => !isOverdue(payment));
  if (charges.length === 0) return <p className="subscription-card__text type-body">{t('finance.block.noOpenCharges')}</p>;
  if (upcoming.length === 0) return null;
  return (
    <div className="subscription-card__charges">
      <h4 className="subscription-card__overline type-overline">{t('finance.block.openCharges')}</h4>
      <div className="charge-list">
        {upcoming.map((payment) => (
          <PaymentRow
            key={payment.id}
            payment={payment}
            variant={PAYMENT_ROW_VARIANT.HISTORY}
            isMutating={rowProps.mutatingId === payment.id}
            readOnly={rowProps.readOnly}
            {...rowProps.handlers}
          />
        ))}
      </div>
    </div>
  );
};

UpcomingCharges.propTypes = chargesShape;

// Way to the whole history when there are more open charges than the ones shown.
const MoreCharges = ({ shownCount, totalOpen, onViewHistory }) => totalOpen > shownCount && (
  <button type="button" className="btn btn--ghost subscription-card__more" onClick={onViewHistory}>
    {tf('finance.block.viewAll', { n: totalOpen })}
  </button>
);

MoreCharges.propTypes = {
  shownCount: PropTypes.number.isRequired,
  totalOpen: PropTypes.number.isRequired,
  onViewHistory: PropTypes.func.isRequired,
};

// Net price per cycle with the due day, and the discount line when there is one.
const PlanTerms = ({ subscription }) => {
  const period = RECURRENCE_PERIOD_LABEL[subscription.recurrence];
  const discountLine = formatDiscountLine(toCents(subscription.price), {
    percentHundredths: toCents(subscription.discountPercent),
    discountCents: toCents(subscription.discountAmount),
  });
  return (
    <>
      <p className="subscription-card__text type-body">
        <strong className="subscription-next__price">{formatCentsBRL(computeNetFromApi(subscription))}</strong>
        {' '}
        {subscription.billingDay ? tf('finance.block.priceDueDay', { period, day: subscription.billingDay }) : period}
      </p>
      {discountLine && <p className="subscription-card__text type-body">{discountLine}</p>}
    </>
  );
};

PlanTerms.propTypes = { subscription: PropTypes.object.isRequired };

/** Active subscription in UI next: overdue charges first, then the plan (terms, start, state) with its menu, then the other open charges. */
export const ActiveSubscriptionNext = ({
  subscription, planName, statusLabel, sinceText, openCharges, totalOpen, rowProps, menuItems, onViewHistory,
}) => (
  <article className="section-card cockpit-card subscription-card subscription-next">
    <OverdueCharges charges={openCharges} rowProps={rowProps} />
    <div className="subscription-next__plan">
      <header className="cockpit-card__header subscription-card__header">
        <h3 className="cockpit-card__title subscription-card__title type-h3">{planName}</h3>
        {menuItems.length > 0 && <RowMenu ariaLabel={t('finance.block.actionsAria')} extraItems={menuItems} />}
      </header>
      <PlanTerms subscription={subscription} />
      <p className="subscription-card__text type-body">{[sinceText, statusLabel].filter(Boolean).join(' · ')}</p>
      <UpcomingCharges charges={openCharges} rowProps={rowProps} />
      <MoreCharges shownCount={openCharges.length} totalOpen={totalOpen} onViewHistory={onViewHistory} />
    </div>
  </article>
);

ActiveSubscriptionNext.propTypes = {
  subscription: PropTypes.object.isRequired,
  planName: PropTypes.string.isRequired,
  statusLabel: PropTypes.string,
  sinceText: PropTypes.string.isRequired,
  openCharges: PropTypes.array.isRequired,
  totalOpen: PropTypes.number.isRequired,
  rowProps: PropTypes.object.isRequired,
  menuItems: PropTypes.array.isRequired,
  onViewHistory: PropTypes.func.isRequired,
};

/** No active plan but open debt of a cancelled one, in UI next; "Atribuir plano" gives the primary look to an overdue charge above it. */
export const DebtNext = ({ openCharges, totalOpen, rowProps, readOnly = false, onAssign, onViewHistory }) => (
  <article className="section-card cockpit-card subscription-card subscription-next">
    <OverdueCharges charges={openCharges} rowProps={rowProps} />
    <div className="subscription-next__plan">
      <h3 className="cockpit-card__title type-h3">{t('finance.block.noPlanTitle')}</h3>
      <p className="subscription-card__text type-body">{t('finance.block.debtText')}</p>
      <UpcomingCharges charges={openCharges} rowProps={rowProps} />
      <MoreCharges shownCount={openCharges.length} totalOpen={totalOpen} onViewHistory={onViewHistory} />
      {!readOnly && (
        <button
          type="button"
          className={`btn ${openCharges.some(isOverdue) ? 'btn--secondary' : 'btn--primary'} subscription-next__assign`}
          onClick={onAssign}
        >
          {t('finance.block.assignPlan')}
        </button>
      )}
    </div>
  </article>
);

DebtNext.propTypes = {
  openCharges: PropTypes.array.isRequired,
  totalOpen: PropTypes.number.isRequired,
  rowProps: PropTypes.object.isRequired,
  readOnly: PropTypes.bool,
  onAssign: PropTypes.func.isRequired,
  onViewHistory: PropTypes.func.isRequired,
};
