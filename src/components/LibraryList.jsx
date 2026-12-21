import PropTypes from 'prop-types';
import { Inbox, SearchX } from 'lucide-react';
import EmptyBlock from './ds/EmptyBlock';
import ListTable, { ListTableRow } from './ds/ListTable';

// True when the list has at least one row; an empty `.map()` (a truthy []) does not count.
const hasRows = (children) =>
  Array.isArray(children) ? children.flat().filter(Boolean).length > 0 : !!children;

// One body row of the Biblioteca table: a ListTableRow (`ds/ListTable.jsx`, same props) under its Biblioteca name.
export const LibraryListRow = (props) => <ListTableRow {...props} />;

LibraryListRow.propTypes = ListTableRow.propTypes;

/**
 * Biblioteca list as a design-system table, or its empty / no-results block when there are no rows.
 *
 * @param {object} props
 * @param {node} props.children - LibraryListRow elements
 * @param {string} props.nameLabel - header of the first (name) column
 * @param {Array} [props.columns] - `[{ key, label }]` data columns, matched by key against each row's `cells`
 * @param {boolean} [props.selectable] - adds the trailing selection column to the header and to every row
 * @param {string} [props.emptyMessage] - empty state text (description when isNoResults, title otherwise)
 * @param {boolean} [props.isNoResults] - renders the "Sem resultados" block instead of the plain empty one
 * @returns {JSX.Element} the table or the empty block
 */
const LibraryList = ({
  children,
  nameLabel,
  columns,
  selectable = false,
  emptyMessage = 'Nenhum item encontrado',
  isNoResults = false,
}) => {
  if (!hasRows(children)) {
    return isNoResults
      ? <EmptyBlock icon={SearchX} title="Sem resultados" description={emptyMessage} />
      : <EmptyBlock icon={Inbox} title={emptyMessage} />;
  }

  return (
    <ListTable nameLabel={nameLabel} columns={columns} selectable={selectable}>
      {children}
    </ListTable>
  );
};

LibraryList.propTypes = {
  children: PropTypes.node,
  nameLabel: PropTypes.string.isRequired,
  columns: PropTypes.arrayOf(
    PropTypes.shape({ key: PropTypes.string.isRequired, label: PropTypes.string.isRequired }),
  ),
  selectable: PropTypes.bool,
  emptyMessage: PropTypes.string,
  isNoResults: PropTypes.bool,
};

export default LibraryList;
