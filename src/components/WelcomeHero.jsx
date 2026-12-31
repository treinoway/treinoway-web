import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

// Home greeting card: date, greeting and subtitle, plus one contextual CTA (beside the texts from 768px).
const WelcomeHero = ({ name = null, dateLabel = null, subtitle = null, cta = null, greeting = 'Bom dia' }) => {
  const heading = name ? `${greeting}, ${name}` : 'Bem-vindo';

  return (
    <div className="dashboard-hero">
      <div className="dashboard-hero__text">
        {dateLabel && <span className="dashboard-hero__secondary type-overline">{dateLabel}</span>}
        <h1 className="type-h1">{heading}</h1>
        {subtitle && <p className="dashboard-hero__secondary type-body">{subtitle}</p>}
      </div>

      {cta && cta.to && (
        <Link to={cta.to} className="btn btn--primary">
          {cta.label}
        </Link>
      )}

      {cta && !cta.to && (
        <button
          type="button"
          className="btn btn--primary"
          onClick={cta.onClick}
          disabled={cta.disabled || cta.loading}
        >
          {cta.loading ? 'Carregando...' : cta.label}
        </button>
      )}
    </div>
  );
};

WelcomeHero.propTypes = {
  name: PropTypes.string,
  dateLabel: PropTypes.string,
  subtitle: PropTypes.string,
  cta: PropTypes.shape({
    label: PropTypes.string.isRequired,
    to: PropTypes.string,
    onClick: PropTypes.func,
    loading: PropTypes.bool,
    disabled: PropTypes.bool,
  }),
  greeting: PropTypes.string,
};

export default WelcomeHero;
