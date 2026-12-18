import PropTypes from 'prop-types';
import Banner from '../ds/Banner';
import { t, tf } from '../../i18n';

/** Info banner telling whose account the user is working in, with "Voltar ao meu perfil". */
const ActingBanner = ({ ownerName, onExit }) => (
  <Banner
    action={(
      <button type="button" className="btn btn--secondary" onClick={onExit}>
        {t('collaboration.acting.back')}
      </button>
    )}
  >
    {tf('collaboration.acting.banner', { owner: ownerName })}
  </Banner>
);

ActingBanner.propTypes = {
  ownerName: PropTypes.string.isRequired,
  onExit: PropTypes.func.isRequired,
};

export default ActingBanner;
