import PropTypes from 'prop-types';
import { Search, SearchX } from 'lucide-react';
import Segmented from '../ds/Segmented';
import EmptyBlock from '../ds/EmptyBlock';
import ChargesTable from './ChargesTable';
import { t, tCount } from '../../i18n';
import useFinanceCopy from '../../hooks/useFinanceCopy';
import { useUiVersion } from '../../contexts/UiVersionContext';
import { CHARGE_FILTER } from '../../constants/finance';
import {
  countChargesByFilter,
  filterChargesByStudent,
  groupChargesByStatus,
  sumChargeCents,
} from '../../utils/financeCharges';
import { formatCentsBRL } from '../../utils/subscriptionHelpers';

const FILTERS = [
  { id: CHARGE_FILTER.ALL, label: t('finance.filter.all') },
  { id: CHARGE_FILTER.OVERDUE, label: t('finance.filter.overdue') },
  { id: CHARGE_FILTER.PENDING, label: t('finance.filter.pending') },
  { id: CHARGE_FILTER.PAID, label: t('finance.filter.paid') },
];

const SECTION_ORDER = [CHARGE_FILTER.OVERDUE, CHARGE_FILTER.PENDING, CHARGE_FILTER.PAID];

const EMPTY_FILTER_NOTICE = {
  [CHARGE_FILTER.OVERDUE]: 'finance.empty.noOverdue',
  [CHARGE_FILTER.PENDING]: 'finance.empty.noPending',
  [CHARGE_FILTER.PAID]: 'finance.empty.noPaid',
};

// Inline empty-state sentence shown above or instead of the charge sections.
const Notice = ({ text }) => <p className="finance-notice type-body">{text}</p>;

Notice.propTypes = { text: PropTypes.string.isRequired };

// Search field with the audience-aware copy.
const ChargesSearch = ({ value, onChange }) => {
  const { ft } = useFinanceCopy();
  return (
    <div className="input--search-wrap">
      <Search size={16} strokeWidth={2} aria-hidden="true" />
      <input
        type="text"
        className="input input--search input--on-elevated"
        placeholder={ft('finance.search.placeholder')}
        aria-label={ft('finance.search.aria')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
};

ChargesSearch.propTypes = { value: PropTypes.string.isRequired, onChange: PropTypes.func.isRequired };

// Search field and the status filter with row counts; the next look puts the filter first.
const ChargesToolbar = ({ searchValue, onSearchChange, filter, onFilterChange, counts }) => {
  const { isNext } = useUiVersion();
  const search = <ChargesSearch value={searchValue} onChange={onSearchChange} />;
  return (
    <div className="finance-toolbar section-card section-card--compact" role="search">
      {!isNext && search}
      <Segmented
        ariaLabel={t('finance.filter.aria')}
        items={FILTERS.map((item) => ({ ...item, count: counts[item.id] }))}
        value={filter}
        onChange={onFilterChange}
        wrap
      />
      {isNext && search}
    </div>
  );
};

ChargesToolbar.propTypes = {
  searchValue: PropTypes.string.isRequired,
  onSearchChange: PropTypes.func.isRequired,
  filter: PropTypes.string.isRequired,
  onFilterChange: PropTypes.func.isRequired,
  counts: PropTypes.object.isRequired,
};

// Heading of a status section: title with its count, or in the next look the title and "2 cobranças · R$ 300,00".
const ChargeSectionHeading = ({ status, rows }) => {
  const { isNext } = useUiVersion();
  const titleProps = { id: `charges-section-${status}`, className: 'finance-section__title type-body-lg-strong' };
  const title = t(`finance.section.${status}`);
  if (!isNext) return <h2 {...titleProps}>{title}<span className="finance-section__count"> · {rows.length}</span></h2>;
  return (
    <div className="finance-section__heading-next">
      <h2 {...titleProps}>{title}</h2>
      <span className="finance-section__total-next">
        {`${tCount('finance.count.charge', rows.length)} · ${formatCentsBRL(sumChargeCents(rows))}`}
      </span>
    </div>
  );
};

ChargeSectionHeading.propTypes = { status: PropTypes.string.isRequired, rows: PropTypes.array.isRequired };

// One status section: its heading and the charges table.
const ChargeSection = ({ status, rows, rowProps }) => (
  <section className="finance-section" aria-labelledby={`charges-section-${status}`}>
    <ChargeSectionHeading status={status} rows={rows} />
    <ChargesTable payments={rows} mutatingId={rowProps.mutatingId} readOnly={rowProps.readOnly} handlers={rowProps.handlers} />
  </section>
);

ChargeSection.propTypes = {
  status: PropTypes.string.isRequired,
  rows: PropTypes.array.isRequired,
  rowProps: PropTypes.object.isRequired,
};

// Sections for the active filter, or every non-empty section in Em atraso → Pendentes → Pagas order.
const ChargeSections = ({ groups, filter, rowProps }) => {
  if (filter !== CHARGE_FILTER.ALL) {
    const rows = groups[filter];
    if (rows.length === 0) return <Notice text={t(EMPTY_FILTER_NOTICE[filter])} />;
    return <ChargeSection status={filter} rows={rows} rowProps={rowProps} />;
  }
  const allPaid = groups.overdue.length === 0 && groups.pending.length === 0 && groups.paid.length > 0;
  return (
    <>
      {allPaid && <Notice text={t('finance.empty.allPaid')} />}
      {SECTION_ORDER.filter((status) => groups[status].length > 0).map((status) => (
        <ChargeSection key={status} status={status} rows={groups[status]} rowProps={rowProps} />
      ))}
    </>
  );
};

ChargeSections.propTypes = {
  groups: PropTypes.object.isRequired,
  filter: PropTypes.string.isRequired,
  rowProps: PropTypes.object.isRequired,
};

// Cobranças list: toolbar plus one table per status section; statuses come from the API; `readOnly` offers no payment write.
const ChargesPanel = ({
  payments,
  filter,
  onFilterChange,
  searchValue,
  onSearchChange,
  searchQuery,
  mutatingId,
  readOnly = false,
  rowHandlers,
}) => {
  const { ft } = useFinanceCopy();
  const counts = countChargesByFilter(groupChargesByStatus(payments));
  const matching = filterChargesByStudent(payments, searchQuery);
  const rowProps = { mutatingId, readOnly, handlers: rowHandlers };
  const noSearchResults = searchQuery.trim() !== '' && matching.length === 0;

  return (
    <>
      <ChargesToolbar
        searchValue={searchValue}
        onSearchChange={onSearchChange}
        filter={filter}
        onFilterChange={onFilterChange}
        counts={counts}
      />
      {noSearchResults
        ? <EmptyBlock icon={SearchX} title={ft('finance.search.noResults', { query: searchQuery.trim() })} />
        : <ChargeSections groups={groupChargesByStatus(matching)} filter={filter} rowProps={rowProps} />}
    </>
  );
};

ChargesPanel.propTypes = {
  payments: PropTypes.array.isRequired,
  filter: PropTypes.oneOf(Object.values(CHARGE_FILTER)).isRequired,
  onFilterChange: PropTypes.func.isRequired,
  searchValue: PropTypes.string.isRequired,
  onSearchChange: PropTypes.func.isRequired,
  searchQuery: PropTypes.string.isRequired,
  mutatingId: PropTypes.string,
  readOnly: PropTypes.bool,
  rowHandlers: PropTypes.object.isRequired,
};

export default ChargesPanel;
