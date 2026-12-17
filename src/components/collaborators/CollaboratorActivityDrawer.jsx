import PropTypes from 'prop-types';
import { History } from 'lucide-react';
import Drawer from '../ds/Drawer';
import Timeline from '../ds/Timeline';
import EmptyBlock from '../ds/EmptyBlock';
import Banner from '../ds/Banner';
import { formatActivityMoment } from '../../utils/collaboration';
import { t, tf } from '../../i18n';

const DENIED_STATUS = 403;

// Timeline step of one activity entry: the action label, then the student and the moment; a refused attempt is drawn as expired.
const toTimelineItem = (entry) => ({
  id: entry.id,
  state: entry.statusCode === DENIED_STATUS ? 'expired' : 'answered',
  title: entry.actionLabel,
  caption: [entry.studentName, formatActivityMoment(entry.createdAt)].filter(Boolean).join(' · '),
});

// Body of the drawer for the current load state: loading, error, empty or the timeline.
const ActivityBody = ({ name, items, status, error }) => {
  if (status === 'loading' || status === 'idle') {
    return <p className="loading-text type-body" role="status">{t('collaboration.activity.loading')}</p>;
  }
  if (status === 'error') return <Banner tone="error">{error}</Banner>;
  if (items.length === 0) {
    return <EmptyBlock icon={History} title={t('collaboration.activity.emptyTitle')} description={t('collaboration.activity.emptyText')} />;
  }
  return (
    <>
      {error && <Banner tone="error">{error}</Banner>}
      <Timeline ariaLabel={tf('collaboration.activity.timelineLabel', { name })} items={items.map(toTimelineItem)} orientation="vertical" />
    </>
  );
};

ActivityBody.propTypes = {
  name: PropTypes.string.isRequired,
  items: PropTypes.arrayOf(PropTypes.object).isRequired,
  status: PropTypes.oneOf(['idle', 'loading', 'ready', 'error']).isRequired,
  error: PropTypes.string,
};

/**
 * Side Drawer with the activity log of one collaborator: a vertical Timeline, newest first, with "Carregar mais".
 * @param {object} props
 * @param {string} props.name - collaborator shown in the title
 * @param {object} props.activity - state of `useCollaboratorActivity` (`items`, `status`, `error`, `nextCursor`, `loadingMore`, `loadMore`)
 * @param {Function} props.onClose - closes the drawer
 * @returns {JSX.Element} the DS Drawer
 */
const CollaboratorActivityDrawer = ({ name, activity, onClose }) => {
  const showLoadMore = activity.status === 'ready' && Boolean(activity.nextCursor);
  const footer = showLoadMore ? (
    <button type="button" className="btn btn--secondary" onClick={activity.loadMore} disabled={activity.loadingMore}>
      {activity.loadingMore ? t('collaboration.activity.loadingMore') : t('collaboration.activity.loadMore')}
    </button>
  ) : null;

  return (
    <Drawer title={tf('collaboration.activity.title', { name })} onClose={onClose} footer={footer}>
      <ActivityBody name={name} items={activity.items} status={activity.status} error={activity.error} />
    </Drawer>
  );
};

CollaboratorActivityDrawer.propTypes = {
  name: PropTypes.string.isRequired,
  activity: PropTypes.shape({
    items: PropTypes.arrayOf(PropTypes.object).isRequired,
    status: PropTypes.string.isRequired,
    error: PropTypes.string,
    nextCursor: PropTypes.string,
    loadingMore: PropTypes.bool,
    loadMore: PropTypes.func.isRequired,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
};

export default CollaboratorActivityDrawer;
