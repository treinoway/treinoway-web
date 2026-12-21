import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import Drawer from './ds/Drawer';
import Badge from './ds/Badge';

// One destination of the Perfil sheet: a DS nav item with an optional count badge (bg + text pair).
const ProfileMenuEntry = ({ entry, onNavigate }) => (
  <Link
    to={entry.path}
    className="nav-item"
    aria-label={entry.ariaLabel ?? entry.label}
    aria-current={entry.active ? 'page' : undefined}
    onClick={onNavigate}
  >
    <entry.Icon className="nav-item__icon" size={20} strokeWidth={2} aria-hidden="true" />
    <span className="nav-item__label">{entry.label}</span>
    {entry.badge && <Badge tone="error" variant="tag" className="nav-item__count">{entry.badge}</Badge>}
  </Link>
);

const entryShape = PropTypes.shape({
  path: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired,
  Icon: PropTypes.elementType.isRequired,
  ariaLabel: PropTypes.string,
  badge: PropTypes.string,
  active: PropTypes.bool,
});

ProfileMenuEntry.propTypes = {
  entry: entryShape.isRequired,
  onNavigate: PropTypes.func.isRequired,
};

// Mobile Perfil menu: a DS Drawer sheet with the destinations the sidebar holds from 768px, plus Sair.
const ProfileMenuSheet = ({ title, subtitle, entries, onNavigate, onLogout, onClose }) => {
  const subtitleNode = subtitle ? <p className="profile-sheet__subtitle type-caption">{subtitle}</p> : null;
  return (
    <Drawer title={title} subtitle={subtitleNode} onClose={onClose}>
      <nav className="profile-sheet__nav" aria-label="Menu do perfil">
        {entries.map((entry) => <ProfileMenuEntry key={entry.path} entry={entry} onNavigate={onNavigate} />)}
      </nav>
      <button type="button" className="nav-item profile-sheet__logout" onClick={onLogout}>
        <LogOut className="nav-item__icon" size={20} strokeWidth={2} aria-hidden="true" />
        <span className="nav-item__label">Sair</span>
      </button>
    </Drawer>
  );
};

ProfileMenuSheet.propTypes = {
  title: PropTypes.string.isRequired,
  subtitle: PropTypes.string,
  entries: PropTypes.arrayOf(entryShape).isRequired,
  onNavigate: PropTypes.func.isRequired,
  onLogout: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default ProfileMenuSheet;
