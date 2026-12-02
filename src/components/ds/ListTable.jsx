import { createContext, useContext, useId } from 'react';
import PropTypes from 'prop-types';
import RowMenu from '../RowMenu';

const EMPTY_CELL = '—';
const NO_COLUMNS = [];
const INTERACTIVE_SELECTOR = 'button, a, input, label, select, textarea';

const ListTableContext = createContext({ columns: NO_COLUMNS, selectable: false });

const columnShape = PropTypes.shape({
  key: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired,
  hiddenLabel: PropTypes.bool,
});

// True when a cell has nothing to show and falls back to the dash.
const isBlank = (value) => value === null || value === undefined || value === '' || value === false;

// Joins the base class of a row with the modifiers that apply to it.
const buildRowClass = ({ clickable, muted }) => [
  'library-table__row',
  clickable ? 'library-table__row--clickable' : '',
  muted ? 'library-table__row--muted' : '',
].filter(Boolean).join(' ');

// Title of a row: a button when the row opens, plain text otherwise.
const RowTitle = ({ title, onOpen, ariaLabel, titleId }) => {
  if (!onOpen) return <span className="library-table__title type-body-strong">{title}</span>;
  return (
    <button
      type="button"
      id={titleId}
      className="library-table__title library-table__link type-body-strong"
      aria-label={ariaLabel}
      onClick={onOpen}
    >
      {title}
    </button>
  );
};

RowTitle.propTypes = {
  title: PropTypes.string.isRequired,
  onOpen: PropTypes.func,
  ariaLabel: PropTypes.string,
  titleId: PropTypes.string.isRequired,
};

// Text block of the name cell: title (with its badge), subtitle below and the extra content last.
const NameText = ({ title, titleBadge, subtitle, nameExtra, onOpen, ariaLabel, titleId }) => (
  <>
    <div className="library-table__title-line">
      <RowTitle title={title} onOpen={onOpen} ariaLabel={ariaLabel} titleId={titleId} />
      {titleBadge}
    </div>
    {subtitle && <span className="library-table__subtitle type-caption">{subtitle}</span>}
    {nameExtra && <div className="library-table__name-extra">{nameExtra}</div>}
  </>
);

NameText.propTypes = {
  title: PropTypes.string.isRequired,
  titleBadge: PropTypes.node,
  subtitle: PropTypes.string,
  nameExtra: PropTypes.node,
  onOpen: PropTypes.func,
  ariaLabel: PropTypes.string,
  titleId: PropTypes.string.isRequired,
};

// Name cell of a row: the text block, beside the lead (e.g. an avatar) when the row has one.
const NameCell = ({ lead, ...textProps }) => (
  <td role="cell" className="library-table__name">
    {lead ? (
      <div className="library-table__identity">
        <span className="library-table__lead">{lead}</span>
        <div className="library-table__identity-text">
          <NameText {...textProps} />
        </div>
      </div>
    ) : (
      <NameText {...textProps} />
    )}
  </td>
);

NameCell.propTypes = {
  lead: PropTypes.node,
};

// Data cell of a row: the value of one list column, or the dash when it is blank.
const DataCell = ({ value }) => {
  const blank = isBlank(value);
  return (
    <td role="cell" className={`library-table__cell${blank ? ' library-table__cell--empty' : ''}`}>
      {blank ? EMPTY_CELL : value}
    </td>
  );
};

DataCell.propTypes = {
  value: PropTypes.node,
};

// Selection cell of a row: the batch checkbox, or an empty cell when the row cannot be selected.
const SelectionCell = ({ selectable, selected, onToggleSelect, selectAriaLabel, selectDisabled }) => (
  <td role="cell" className="library-table__selection">
    {selectable && (
      <label className="library-table__select">
        <input
          type="checkbox"
          className="library-table__checkbox"
          checked={selected}
          onChange={() => onToggleSelect?.()}
          disabled={selectDisabled}
          aria-label={selectAriaLabel}
        />
      </label>
    )}
  </td>
);

SelectionCell.propTypes = {
  selectable: PropTypes.bool.isRequired,
  selected: PropTypes.bool.isRequired,
  onToggleSelect: PropTypes.func,
  selectAriaLabel: PropTypes.string,
  selectDisabled: PropTypes.bool.isRequired,
};

/**
 * One body row of a ListTable: name cell, one cell per table column, row menu and optional checkbox.
 *
 * @param {object} props
 * @param {string} props.title - name of the row; a button when `onOpen` is given
 * @param {node} [props.titleBadge] - badge shown beside the title, in the name cell
 * @param {string} [props.subtitle] - caption line under the title
 * @param {node} [props.lead] - shown before the title (e.g. Avatar), outside the title button
 * @param {node} [props.nameExtra] - shown under the subtitle, outside the title button
 * @param {object} [props.cells] - `{ [columnKey]: node }`; blank values render "—", unknown keys are ignored
 * @param {object} [props.rowMenuProps] - forwarded to RowMenu, in the actions cell
 * @param {Function} [props.onOpen] - makes the whole row clickable; the row is then labelled by its title button
 * @param {string} [props.ariaLabel] - aria-label of the title button
 * @param {boolean} [props.muted] - subdued text for a row that no longer counts (e.g. a voided charge)
 * @param {boolean} [props.busy] - aria-busy while the row is being changed
 * @param {boolean} [props.selectable] - shows the batch checkbox in the trailing cell
 * @param {boolean} [props.selected] - checkbox state
 * @param {Function} [props.onToggleSelect] - called when the checkbox changes
 * @param {string} [props.selectAriaLabel] - aria-label of the checkbox
 * @param {boolean} [props.selectDisabled] - keeps the checkbox but disables it
 * @returns {JSX.Element} a `tr` with explicit ARIA roles, so CSS can restack it below the desktop breakpoint
 */
export const ListTableRow = ({
  title,
  titleBadge,
  subtitle,
  lead,
  nameExtra,
  cells = {},
  rowMenuProps,
  onOpen,
  ariaLabel,
  muted = false,
  busy = false,
  selectable = false,
  selected = false,
  onToggleSelect,
  selectAriaLabel,
  selectDisabled = false,
}) => {
  const { columns, selectable: listSelectable } = useContext(ListTableContext);
  const titleId = useId();

  const handleRowClick = (event) => {
    if (event.target.closest(INTERACTIVE_SELECTOR)) return;
    onOpen();
  };

  return (
    <tr
      role="row"
      aria-labelledby={onOpen ? titleId : undefined}
      aria-busy={busy || undefined}
      className={buildRowClass({ clickable: Boolean(onOpen), muted })}
      onClick={onOpen ? handleRowClick : undefined}
    >
      <NameCell
        lead={lead}
        title={title}
        titleBadge={titleBadge}
        subtitle={subtitle}
        nameExtra={nameExtra}
        onOpen={onOpen}
        ariaLabel={ariaLabel}
        titleId={titleId}
      />
      {columns.map(({ key }) => (
        <DataCell key={key} value={cells[key]} />
      ))}
      <td role="cell" className="library-table__actions">
        {rowMenuProps && <RowMenu {...rowMenuProps} />}
      </td>
      {listSelectable && (
        <SelectionCell
          selectable={selectable}
          selected={selected}
          onToggleSelect={onToggleSelect}
          selectAriaLabel={selectAriaLabel}
          selectDisabled={selectDisabled}
        />
      )}
    </tr>
  );
};

ListTableRow.propTypes = {
  title: PropTypes.string.isRequired,
  titleBadge: PropTypes.node,
  subtitle: PropTypes.string,
  lead: PropTypes.node,
  nameExtra: PropTypes.node,
  cells: PropTypes.objectOf(PropTypes.node),
  rowMenuProps: PropTypes.object,
  onOpen: PropTypes.func,
  ariaLabel: PropTypes.string,
  muted: PropTypes.bool,
  busy: PropTypes.bool,
  selectable: PropTypes.bool,
  selected: PropTypes.bool,
  onToggleSelect: PropTypes.func,
  selectAriaLabel: PropTypes.string,
  selectDisabled: PropTypes.bool,
};

// Header row of the table: name, data columns, actions and (when selectable) selection.
const ListTableHead = ({ nameLabel, columns, selectable }) => (
  <thead role="rowgroup">
    <tr role="row">
      <th role="columnheader" scope="col">{nameLabel}</th>
      {columns.map(({ key, label, hiddenLabel }) => (
        <th role="columnheader" scope="col" key={key}>
          {hiddenLabel ? <span className="visually-hidden">{label}</span> : label}
        </th>
      ))}
      <th role="columnheader" scope="col" className="library-table__actions">
        <span className="visually-hidden">Ações</span>
      </th>
      {selectable && (
        <th role="columnheader" scope="col" className="library-table__selection">
          <span className="visually-hidden">Selecionar</span>
        </th>
      )}
    </tr>
  </thead>
);

ListTableHead.propTypes = {
  nameLabel: PropTypes.string.isRequired,
  columns: PropTypes.arrayOf(columnShape).isRequired,
  selectable: PropTypes.bool.isRequired,
};

/**
 * A list as a design-system table inside a table card.
 *
 * @param {object} props
 * @param {node} props.children - ListTableRow elements
 * @param {string} props.nameLabel - header of the first (name) column
 * @param {Array} [props.columns] - `[{ key, label, hiddenLabel? }]`, matched by key against each row's `cells`;
 *   `hiddenLabel` keeps the header for assistive tech only
 * @param {boolean} [props.selectable] - adds the trailing selection column to the header and to every row
 * @returns {JSX.Element} the table card
 */
const ListTable = ({ children, nameLabel, columns = NO_COLUMNS, selectable = false }) => (
  <div className="table-card table-card--overflow-visible">
    <table role="table" className="table library-table">
      <ListTableHead nameLabel={nameLabel} columns={columns} selectable={selectable} />
      <ListTableContext.Provider value={{ columns, selectable }}>
        <tbody role="rowgroup">{children}</tbody>
      </ListTableContext.Provider>
    </table>
  </div>
);

ListTable.propTypes = {
  children: PropTypes.node,
  nameLabel: PropTypes.string.isRequired,
  columns: PropTypes.arrayOf(columnShape),
  selectable: PropTypes.bool,
};

export default ListTable;
