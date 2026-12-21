import PropTypes from 'prop-types';
import { ImageOff } from 'lucide-react';
import { t, tf } from '../../i18n';

// What the frame holds: the load failure, the empty label, or the image (inside the enlarge button when `onOpen` is given)
const PhotoFrameContent = ({ src, alt, failed, emptyLabel, onOpen, onError }) => {
  if (failed) {
    return (
      <span className="photo-frame__state type-caption">
        <ImageOff size={20} strokeWidth={2} aria-hidden="true" />
        {t('photoFrame.loadFailed')}
      </span>
    );
  }
  if (!src) return <span className="photo-frame__state type-body-strong">{emptyLabel}</span>;
  const image = <img className="photo-frame__image" src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={onError} />;
  if (!onOpen) return image;
  return (
    <button type="button" className="photo-frame__open" aria-label={tf('photoFrame.open', { alt })} onClick={onOpen}>
      {image}
    </button>
  );
};

PhotoFrameContent.propTypes = {
  src: PropTypes.string,
  alt: PropTypes.string.isRequired,
  failed: PropTypes.bool.isRequired,
  emptyLabel: PropTypes.string,
  onOpen: PropTypes.func,
  onError: PropTypes.func,
};

/** Photo in a fixed 3:4 frame with an optional caption; shows `emptyLabel` without `src` and the load failure when `failed`. `fit="contain"` shows the whole photo instead of filling the frame. */
const PhotoFrame = ({ src, alt, caption, onOpen, onError, failed = false, emptyLabel, fit = 'cover' }) => {
  const isEmpty = !failed && !src;
  return (
    <figure className={`photo-frame${fit === 'contain' ? ' photo-frame--contain' : ''}`}>
      <div className={`photo-frame__media${isEmpty ? ' photo-frame__media--empty' : ''}`}>
        <PhotoFrameContent src={src} alt={alt} failed={failed} emptyLabel={emptyLabel} onOpen={onOpen} onError={onError} />
      </div>
      {caption && <figcaption className="photo-frame__caption type-caption">{caption}</figcaption>}
    </figure>
  );
};

PhotoFrame.propTypes = {
  src: PropTypes.string,
  alt: PropTypes.string.isRequired,
  caption: PropTypes.node,
  onOpen: PropTypes.func,
  onError: PropTypes.func,
  failed: PropTypes.bool,
  emptyLabel: PropTypes.string,
  fit: PropTypes.oneOf(['cover', 'contain']),
};

export default PhotoFrame;
