import PropTypes from 'prop-types';
import ListTable, { ListTableRow } from '../ds/ListTable';
import Avatar from '../ds/Avatar';
import { accessSummary } from '../../utils/collaboration';
import { formatDateTimeForDisplay } from '../../utils/dateFormat';
import { t, tf } from '../../i18n';

const COLUMN = Object.freeze({ ACCESS: 'access', LEAVE: 'leave' });
const COLUMNS = [
  { key: COLUMN.ACCESS, label: t('collaboration.page.accessColumn') },
  { key: COLUMN.LEAVE, label: t('collaboration.where.leave'), hiddenLabel: true },
];

// One account the user collaborates in: owner avatar and name, since when, the access given and "Sair".
const CollaborationRow = ({ collaboration, onLeave }) => {
  const owner = collaboration.owner?.name ?? '';
  const since = collaboration.acceptedAt ? tf('collaboration.where.since', { date: formatDateTimeForDisplay(collaboration.acceptedAt) }) : undefined;
  return (
    <ListTableRow
      lead={<Avatar name={owner} src={collaboration.owner?.avatarUrl ?? undefined} />}
      title={owner}
      subtitle={since}
      cells={{
        [COLUMN.ACCESS]: <span className="type-body">{accessSummary(collaboration.permissions)}</span>,
        [COLUMN.LEAVE]: (
          <button type="button" className="btn btn--ghost" onClick={() => onLeave(collaboration)}>
            {t('collaboration.where.leave')}
          </button>
        ),
      }}
    />
  );
};

CollaborationRow.propTypes = {
  collaboration: PropTypes.shape({
    id: PropTypes.string.isRequired,
    owner: PropTypes.shape({ name: PropTypes.string, avatarUrl: PropTypes.string }),
    permissions: PropTypes.object,
    acceptedAt: PropTypes.string,
  }).isRequired,
  onLeave: PropTypes.func.isRequired,
};

/** The accounts the user collaborates in ("Onde colaboro"), each with a direct "Sair". */
const CollaborationsTable = ({ collaborations, onLeave }) => (
  <ListTable nameLabel={t('collaboration.page.whereTab')} columns={COLUMNS}>
    {collaborations.map((collaboration) => (
      <CollaborationRow key={collaboration.id} collaboration={collaboration} onLeave={onLeave} />
    ))}
  </ListTable>
);

CollaborationsTable.propTypes = {
  collaborations: PropTypes.arrayOf(PropTypes.object).isRequired,
  onLeave: PropTypes.func.isRequired,
};

export default CollaborationsTable;
