import PropTypes from 'prop-types';
import { Navigate, useLocation } from 'react-router-dom';
import { useCollaboration } from '../contexts/CollaborationContext';
import { OWNER_ONLY } from '../constants/collaboration';
import { areaOfPath, firstAllowedPath } from '../utils/collaboration';
import { t } from '../i18n';

// Keeps a collaborator inside the areas they were given: any other area (or an owner-only page) sends them to the first allowed one.
const CollaborationAreaGuard = ({ children }) => {
  const { isActing, resuming, can } = useCollaboration();
  const { pathname } = useLocation();
  const area = areaOfPath(pathname);

  if (!area) return children;
  if (resuming) {
    return (
      <div className="loading-screen">
        <span className="loading-text type-body">{t('collaboration.acting.loading')}</span>
      </div>
    );
  }
  if (!isActing) return children;
  if (area !== OWNER_ONLY && can(area, 'view')) return children;

  const target = firstAllowedPath(can);
  return target === pathname ? children : <Navigate to={target} replace />;
};

CollaborationAreaGuard.propTypes = {
  children: PropTypes.node.isRequired,
};

export default CollaborationAreaGuard;
