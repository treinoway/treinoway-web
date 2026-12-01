import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import Badge from './Badge';
import getBannerLinkKind from '../../utils/bannerLink';
import { BANNER_TYPES } from '../../constants/appBanner';
import { t } from '../../i18n';

// Call to action of the banner: in-app Link for `/…`, new-tab anchor for `https://…`, nothing otherwise.
const AppBannerCta = ({ linkUrl, label, variant, tabIndex }) => {
  const kind = getBannerLinkKind(linkUrl);
  if (!kind || !label) return null;
  const className = `btn btn--${variant} ds-app-banner__cta`;
  if (kind === 'internal') {
    return <Link to={linkUrl} className={className} tabIndex={tabIndex}>{label}</Link>;
  }
  return (
    <a href={linkUrl} className={className} target="_blank" rel="noopener noreferrer" tabIndex={tabIndex}>{label}</a>
  );
};

AppBannerCta.propTypes = {
  linkUrl: PropTypes.string,
  label: PropTypes.string,
  variant: PropTypes.oneOf(['ghost', 'secondary']).isRequired,
  tabIndex: PropTypes.number,
};

// Cancels the default action of every click inside a preview banner, so its CTA never navigates.
const blockPreviewClick = (event) => event.preventDefault();

// Manager-configured dashboard banner (`.ds-app-banner--{type}`): image, title, description, CTA and optional "Fechar aviso"; `preview` makes it inert.
const AppBanner = ({ type, title, description = null, imageUrl = null, linkUrl = null, ctaLabel = null, onDismiss, dismissRef, preview = false }) => {
  const dismissLabel = t('banner.dismiss');
  const ctaVariant = type === 'promo' ? 'secondary' : 'ghost';
  const controlTabIndex = preview ? -1 : undefined;
  return (
    <div className={`ds-app-banner ds-app-banner--${type}`} onClickCapture={preview ? blockPreviewClick : undefined}>
      {imageUrl && <img className="ds-app-banner__image" src={imageUrl} alt="" />}
      <div className="ds-app-banner__body">
        {type === 'feature' && <Badge tone="brand" variant="tag">{t('appBanner.newBadge')}</Badge>}
        <h2 className="ds-app-banner__title type-h4">{title}</h2>
        {description && <p className="ds-app-banner__description type-body">{description}</p>}
        <AppBannerCta linkUrl={linkUrl} label={ctaLabel} variant={ctaVariant} tabIndex={controlTabIndex} />
      </div>
      {onDismiss && (
        <button
          ref={dismissRef}
          type="button"
          tabIndex={controlTabIndex}
          className="icon-button ds-app-banner__dismiss"
          aria-label={dismissLabel}
          title={dismissLabel}
          onClick={onDismiss}
        >
          <X size={20} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

AppBanner.propTypes = {
  type: PropTypes.oneOf(BANNER_TYPES).isRequired,
  title: PropTypes.string.isRequired,
  description: PropTypes.string,
  imageUrl: PropTypes.string,
  linkUrl: PropTypes.string,
  ctaLabel: PropTypes.string,
  onDismiss: PropTypes.func,
  dismissRef: PropTypes.oneOfType([PropTypes.func, PropTypes.object]),
  preview: PropTypes.bool,
};

export default AppBanner;
