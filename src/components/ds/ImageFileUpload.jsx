import { useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Upload } from 'lucide-react';
import useFilePreviewUrl from '../../hooks/useFilePreviewUrl';
import { t } from '../../i18n';

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 2 * 1024 * 1024;

// Client-side check mirroring the API contract; returns an error message or null.
const validateImage = (file) => {
  if (!ACCEPTED_TYPES.includes(file.type)) return t('imageUpload.invalidType');
  if (file.size > MAX_BYTES) return t('imageUpload.tooLarge');
  return null;
};

/**
 * Image picker (JPG, PNG or WEBP up to 2 MB) with a preview of the current or the picked image.
 * @param {object} props - `onFileSelect(file)` fires only for a valid file; the upload is the caller's job
 */
const ImageFileUpload = ({ currentUrl = null, onFileSelect, disabled = false }) => {
  const inputRef = useRef(null);
  const [localUrl, setLocalFile] = useFilePreviewUrl();
  const [error, setError] = useState(null);
  const previewUrl = localUrl || currentUrl;

  const handlePick = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const invalid = validateImage(file);
    setError(invalid);
    if (invalid) return;
    setLocalFile(file);
    onFileSelect(file);
  };

  return (
    <div className="image-upload">
      {previewUrl && <img className="image-upload__preview" src={previewUrl} alt={t('imageUpload.preview')} />}
      <div className="image-upload__actions">
        <button type="button" className="btn btn--secondary" disabled={disabled} onClick={() => inputRef.current?.click()}>
          <Upload size={16} strokeWidth={2} aria-hidden="true" />
          {previewUrl ? t('imageUpload.replace') : t('imageUpload.pick')}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_TYPES.join(',')}
          className="visually-hidden"
          tabIndex={-1}
          aria-label={t('imageUpload.inputLabel')}
          disabled={disabled}
          onChange={handlePick}
        />
      </div>
      {error
        ? <span className="field-error type-caption" role="alert">{error}</span>
        : <span className="field-hint type-caption">{t('imageUpload.hint')}</span>}
    </div>
  );
};

ImageFileUpload.propTypes = {
  /** URL of the image already saved (signed GET URL). */
  currentUrl: PropTypes.string,
  onFileSelect: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
};

export default ImageFileUpload;
