import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { CircleAlert, Gift, Info, Sparkles, TriangleAlert, X } from 'lucide-react';
import Badge from './Badge';
import getBannerLinkKind from '../../utils/bannerLink';
import { BANNER_TYPES } from '../../constants/appBanner';
import { t } from '../../i18n';

// Fixed decorative icon of each banner type, shown in the tile when the banner has no image.
const ICON_BY_TYPE = {
  feature: Sparkles,
  info: Info,
  warning: TriangleAlert,
  danger: CircleAlert,
  promo: Gift,
};

// deviation: btn--danger outside the confirm dialog (skill §4.2) for the danger banner CTA, per the approved mock.
const CTA_VARIANT_BY_TYPE = {
  feature: 'primary',
  info: 'secondary',
  warning: 'secondary',
  danger: 'danger',
  promo: 'secondary',
};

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
  variant: PropTypes.oneOf(['primary', 'secondary', 'danger']).isRequired,
  tabIndex: PropTypes.number,
};

// Visual anchor of the banner: the manager's image when given, else the decorative icon tile of the type.
const AppBannerMedia = ({ type, imageUrl }) => {
  if (imageUrl) return <img className="ds-app-banner__image" src={imageUrl} alt="" />;
  const Icon = ICON_BY_TYPE[type];
  return (
    <div className="ds-app-banner__icon">
      <Icon size={24} strokeWidth={2} aria-hidden="true" />
    </div>
  );
};

AppBannerMedia.propTypes = {
  type: PropTypes.oneOf(BANNER_TYPES).isRequired,
  imageUrl: PropTypes.string,
};

// Cancels the default action of every click inside a preview banner, so its CTA never navigates.
const blockPreviewClick = (event) => event.preventDefault();

// Manager-configured dashboard banner (`.ds-app-banner--{type}`): image or icon, title, description, CTA and optional "Fechar aviso"; `preview` makes it inert.
const AppBanner = ({ type, title, description = null, imageUrl = null, linkUrl = null, ctaLabel = null, onDismiss, dismissRef, preview = false }) => {
  const dismissLabel = t('banner.dismiss');
  const controlTabIndex = preview ? -1 : undefined;
  return (
    <div className={`ds-app-banner ds-app-banner--${type}`} onClickCapture={preview ? blockPreviewClick : undefined}>
      <AppBannerMedia type={type} imageUrl={imageUrl} />
      <div className="ds-app-banner__body">
        <div className="ds-app-banner__heading">
          <h2 className="ds-app-banner__title type-h4">{title}</h2>
          {type === 'feature' && <Badge tone="brand" variant="tag">{t('appBanner.newBadge')}</Badge>}
        </div>
        {description && <p className="ds-app-banner__description type-body">{description}</p>}
      </div>
      <AppBannerCta linkUrl={linkUrl} label={ctaLabel} variant={CTA_VARIANT_BY_TYPE[type]} tabIndex={controlTabIndex} />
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
