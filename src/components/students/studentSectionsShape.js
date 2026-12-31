import PropTypes from 'prop-types';

/** Rendered sections of the student page; the gated ones are `false` when the user has no access. */
export const studentSectionsShape = PropTypes.shape({
  subscription: PropTypes.node,
  routines: PropTypes.node.isRequired,
  anamneses: PropTypes.node,
  feedback: PropTypes.node,
  nutrition: PropTypes.node,
  volume: PropTypes.node.isRequired,
  note: PropTypes.node.isRequired,
  sessions: PropTypes.node.isRequired,
  progression: PropTypes.node.isRequired,
}).isRequired;
