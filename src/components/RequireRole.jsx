import PropTypes from 'prop-types';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useCollaboration } from '../contexts/CollaborationContext';

// Renders the route for users with one of `roles`; `allowCollaborator` also lets in whoever acts inside an owner's account.
const RequireRole = ({ roles, children, allowCollaborator = false }) => {
  const { isAuthenticated, hasRole } = useAuth();
  const { isActing } = useCollaboration();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const hasAnyRequiredRole = roles.some((role) => hasRole(role)) || (allowCollaborator && isActing);

  if (!hasAnyRequiredRole) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

RequireRole.propTypes = {
  roles: PropTypes.arrayOf(PropTypes.string).isRequired,
  children: PropTypes.node.isRequired,
  allowCollaborator: PropTypes.bool,
};

export default RequireRole;
