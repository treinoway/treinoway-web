import { useId, useState } from 'react';
import PropTypes from 'prop-types';
import AppBanner from '../../components/ds/AppBanner';
import Banner from '../../components/ds/Banner';
import Drawer from '../../components/ds/Drawer';
import ImageFileUpload from '../../components/ds/ImageFileUpload';
import Segmented from '../../components/ds/Segmented';
import Toggle from '../../components/ds/Toggle';
import useFilePreviewUrl from '../../hooks/useFilePreviewUrl';
import getBannerLinkKind from '../../utils/bannerLink';
import { PLATFORM_PLAN_TIERS } from '../../constants/platformPlan';
import {
  BANNER_TYPES,
  BANNER_DISMISS_POLICIES,
  BANNER_PROFILES,
  BANNER_TITLE_MAX,
  BANNER_DESCRIPTION_MAX,
  BANNER_CTA_MAX,
} from '../../constants/appBanner';
import { t, translateError } from '../../i18n';

// `{ id, label }` options for enum ids, labelled from `adminBanners.<group>.<id>`.
const toOptions = (ids, group) => ids.map((id) => ({ id, label: t(`adminBanners.${group}.${id}`) }));

const TYPE_ITEMS = toOptions(BANNER_TYPES, 'types');
const DISMISS_ITEMS = toOptions(BANNER_DISMISS_POLICIES, 'dismissPolicies');
const PROFILE_OPTIONS = toOptions(BANNER_PROFILES, 'profiles');
const PLAN_OPTIONS = toOptions(PLATFORM_PLAN_TIERS, 'planTiers');

// Editable form state of a banner (strings for the text inputs, empty for a new banner).
const toFormState = (banner) => ({
  type: banner?.type ?? 'info',
  title: banner?.title ?? '',
  description: banner?.description ?? '',
  linkUrl: banner?.linkUrl ?? '',
  ctaLabel: banner?.ctaLabel ?? '',
  dismissPolicy: banner?.dismissPolicy ?? 'session',
  profiles: banner?.profiles ?? [...BANNER_PROFILES],
  planTiers: banner?.planTiers ?? [],
  startDate: banner?.startDate ?? '',
  endDate: banner?.endDate ?? '',
  isActive: banner?.isActive ?? true,
});

// Field errors of the form, keyed by field; empty when valid.
const validateForm = (form) => {
  const errors = {};
  const link = form.linkUrl.trim();
  if (!form.title.trim()) errors.title = t('adminBanners.form.errorTitle');
  if (form.profiles.length === 0) errors.profiles = t('adminBanners.form.errorProfiles');
  if (link && !getBannerLinkKind(link)) errors.link = t('adminBanners.form.errorLink');
  if (link && !form.ctaLabel.trim()) errors.cta = t('adminBanners.form.errorCta');
  if (form.startDate && form.endDate && form.endDate < form.startDate) errors.dates = t('adminBanners.form.errorDates');
  return errors;
};

// Values handed to `onSubmit`: trimmed text, null for empty optionals, the kept imageKey and the picked file.
const toSubmitValues = (form, banner, imageFile) => ({
  type: form.type,
  title: form.title.trim(),
  description: form.description.trim() || null,
  linkUrl: form.linkUrl.trim() || null,
  ctaLabel: form.ctaLabel.trim() || null,
  dismissPolicy: form.dismissPolicy,
  profiles: BANNER_PROFILES.filter((id) => form.profiles.includes(id)),
  planTiers: PLATFORM_PLAN_TIERS.filter((id) => form.planTiers.includes(id)),
  startDate: form.startDate || null,
  endDate: form.endDate || null,
  isActive: form.isActive,
  imageKey: banner?.imageKey ?? null,
  imageFile,
});

// Adds or removes `id` from a list of selected ids.
const toggleId = (list, id) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);

// Labelled `.field` with an `.input` (or textarea), its optional hint and inline error.
const TextField = ({ id, label, value, onChange, error, hint, multiline = false, ...inputProps }) => {
  const Control = multiline ? 'textarea' : 'input';
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label className="field-label type-caption-strong" htmlFor={id}>{label}</label>
      <Control
        id={id}
        className={`input${error ? ' input--error' : ''}`}
        value={value}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        {...inputProps}
      />
      {hint && <span id={`${id}-hint`} className="field-hint type-caption">{hint}</span>}
      {error && <span id={`${id}-error`} className="field-error type-caption" role="alert">{error}</span>}
    </div>
  );
};

TextField.propTypes = {
  id: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  error: PropTypes.string,
  hint: PropTypes.string,
  multiline: PropTypes.bool,
};

// Fieldset of checkboxes over `options`, with an optional hint and inline error.
const CheckboxGroup = ({ legend, options, selected, onToggle, hint, error }) => (
  <fieldset className="banner-form__group">
    <legend className="field-label type-caption-strong">{legend}</legend>
    <div className="banner-form__checks">
      {options.map((option) => (
        <label key={option.id} className="banner-form__check type-body">
          <input type="checkbox" checked={selected.includes(option.id)} onChange={() => onToggle(option.id)} />
          {option.label}
        </label>
      ))}
    </div>
    {hint && <span className="field-hint type-caption">{hint}</span>}
    {error && <span className="field-error type-caption" role="alert">{error}</span>}
  </fieldset>
);

CheckboxGroup.propTypes = {
  legend: PropTypes.string.isRequired,
  options: PropTypes.array.isRequired,
  selected: PropTypes.array.isRequired,
  onToggle: PropTypes.func.isRequired,
  hint: PropTypes.string,
  error: PropTypes.string,
};

// Segmented control with a visible caption above it.
const SegmentedField = ({ label, items, value, onChange }) => (
  <div className="field">
    <span className="field-label type-caption-strong" aria-hidden="true">{label}</span>
    <Segmented ariaLabel={label} items={items} value={value} onChange={onChange} wrap />
  </div>
);

SegmentedField.propTypes = {
  label: PropTypes.string.isRequired,
  items: PropTypes.array.isRequired,
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
};

// Live AppBanner showing how the banner will look on the dashboard.
const BannerPreview = ({ form, imageUrl }) => (
  <section className="banner-form__preview" aria-label={t('adminBanners.form.preview')}>
    <span className="field-label type-caption-strong" aria-hidden="true">{t('adminBanners.form.preview')}</span>
    <AppBanner
      type={form.type}
      title={form.title.trim() || t('adminBanners.form.previewTitle')}
      description={form.description.trim() || null}
      imageUrl={imageUrl}
      linkUrl={form.linkUrl.trim() || null}
      ctaLabel={form.ctaLabel.trim() || null}
      onDismiss={form.dismissPolicy === 'never' ? undefined : () => {}}
      preview
    />
  </section>
);

BannerPreview.propTypes = {
  form: PropTypes.object.isRequired,
  imageUrl: PropTypes.string,
};

// Content fields: type, title, description, image, link and CTA text.
const ContentFields = ({ form, errors, setField, banner, onImageSelect, disabled }) => (
  <>
    <SegmentedField label={t('adminBanners.form.type')} items={TYPE_ITEMS} value={form.type} onChange={(value) => setField('type', value)} />
    <TextField id="banner-title" label={t('adminBanners.form.title')} value={form.title} onChange={(value) => setField('title', value)} error={errors.title} maxLength={BANNER_TITLE_MAX} disabled={disabled} />
    <TextField id="banner-description" label={t('adminBanners.form.description')} value={form.description} onChange={(value) => setField('description', value)} maxLength={BANNER_DESCRIPTION_MAX} rows={3} multiline disabled={disabled} />
    <div className="field">
      <span className="field-label type-caption-strong">{t('adminBanners.form.image')}</span>
      <ImageFileUpload currentUrl={banner?.imageUrl ?? null} onFileSelect={onImageSelect} disabled={disabled} />
    </div>
    <TextField id="banner-link" label={t('adminBanners.form.link')} value={form.linkUrl} onChange={(value) => setField('linkUrl', value)} error={errors.link} hint={t('adminBanners.form.linkHint')} inputMode="url" disabled={disabled} />
    <TextField id="banner-cta" label={t('adminBanners.form.ctaLabel')} value={form.ctaLabel} onChange={(value) => setField('ctaLabel', value)} error={errors.cta} maxLength={BANNER_CTA_MAX} disabled={disabled} />
  </>
);

ContentFields.propTypes = {
  form: PropTypes.object.isRequired,
  errors: PropTypes.object.isRequired,
  setField: PropTypes.func.isRequired,
  banner: PropTypes.object,
  onImageSelect: PropTypes.func.isRequired,
  disabled: PropTypes.bool.isRequired,
};

// Audience, dismiss policy, schedule and active fields.
const RulesFields = ({ form, errors, setField, disabled }) => (
  <>
    <CheckboxGroup legend={t('adminBanners.form.profiles')} options={PROFILE_OPTIONS} selected={form.profiles} onToggle={(id) => setField('profiles', toggleId(form.profiles, id))} error={errors.profiles} />
    <CheckboxGroup legend={t('adminBanners.form.plans')} options={PLAN_OPTIONS} selected={form.planTiers} onToggle={(id) => setField('planTiers', toggleId(form.planTiers, id))} hint={t('adminBanners.form.plansHint')} />
    <SegmentedField label={t('adminBanners.form.dismissPolicy')} items={DISMISS_ITEMS} value={form.dismissPolicy} onChange={(value) => setField('dismissPolicy', value)} />
    <div className="banner-form__dates">
      <TextField id="banner-start" type="date" label={t('adminBanners.form.startDate')} value={form.startDate} onChange={(value) => setField('startDate', value)} disabled={disabled} />
      <TextField id="banner-end" type="date" label={t('adminBanners.form.endDate')} value={form.endDate} onChange={(value) => setField('endDate', value)} error={errors.dates} disabled={disabled} />
    </div>
    <div className="banner-form__toggle">
      <span className="type-body-strong" aria-hidden="true">{t('adminBanners.form.active')}</span>
      <Toggle checked={form.isActive} onChange={(value) => setField('isActive', value)} label={t('adminBanners.form.active')} disabled={disabled} />
    </div>
  </>
);

RulesFields.propTypes = {
  form: PropTypes.object.isRequired,
  errors: PropTypes.object.isRequired,
  setField: PropTypes.func.isRequired,
  disabled: PropTypes.bool.isRequired,
};

// Form state, picked image and submit flow of the drawer.
const useBannerForm = (banner, onSubmit) => {
  const [form, setForm] = useState(() => toFormState(banner));
  const [errors, setErrors] = useState({});
  const [imageFile, setImageFile] = useState(null);
  const [localImageUrl, setLocalImage] = useFilePreviewUrl();
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const setField = (field, value) => setForm((previous) => ({ ...previous, [field]: value }));
  const handleImageSelect = (file) => {
    setImageFile(file);
    setLocalImage(file);
  };
  const handleSubmit = async (event) => {
    event.preventDefault();
    const found = validateForm(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    setSubmitError(null);
    try {
      await onSubmit(toSubmitValues(form, banner, imageFile));
    } catch (error) {
      setSubmitError(error.userMessage || translateError(error));
    } finally {
      setSaving(false);
    }
  };

  const previewImageUrl = localImageUrl || banner?.imageUrl || null;
  return { form, errors, setField, saving, submitError, previewImageUrl, handleImageSelect, handleSubmit };
};

// Manager drawer to create or edit a banner, with a live preview; the image upload is the caller's job.
const BannerFormDrawer = ({ banner = null, onClose, onSubmit }) => {
  const formId = useId();
  const state = useBannerForm(banner, onSubmit);
  const title = banner ? t('adminBanners.editBanner') : t('adminBanners.newBanner');

  const footer = (
    <>
      <button type="button" className="btn btn--secondary" onClick={onClose} disabled={state.saving}>{t('adminBanners.form.cancel')}</button>
      <button type="submit" form={formId} className="btn btn--primary" disabled={state.saving}>
        {state.saving ? t('adminBanners.form.saving') : t('adminBanners.form.save')}
      </button>
    </>
  );

  return (
    <Drawer title={title} onClose={onClose} busy={state.saving} footer={footer} width="wide">
      <form id={formId} className="banner-form" noValidate onSubmit={state.handleSubmit}>
        <BannerPreview form={state.form} imageUrl={state.previewImageUrl} />
        <ContentFields form={state.form} errors={state.errors} setField={state.setField} banner={banner} onImageSelect={state.handleImageSelect} disabled={state.saving} />
        <RulesFields form={state.form} errors={state.errors} setField={state.setField} disabled={state.saving} />
        {state.submitError && <Banner tone="error">{state.submitError}</Banner>}
      </form>
    </Drawer>
  );
};

BannerFormDrawer.propTypes = {
  banner: PropTypes.object,
  onClose: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
};

export default BannerFormDrawer;
