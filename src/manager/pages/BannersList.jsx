import { useCallback, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { ArrowDown, ArrowUp, Megaphone, Plus } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { t, tf, translateError } from '../../i18n';
import useConfirmDialog from '../../hooks/useConfirmDialog';
import LibraryPageHeader from '../../components/LibraryPageHeader';
import RowMenu from '../../components/RowMenu';
import Badge from '../../components/ds/Badge';
import Banner from '../../components/ds/Banner';
import ConfirmDialog from '../../components/ds/ConfirmDialog';
import EmptyBlock from '../../components/ds/EmptyBlock';
import SkeletonRows from '../../components/ds/SkeletonRows';
import BannerFormDrawer from '../components/BannerFormDrawer';
import {
  listAdminBanners,
  createBanner,
  updateBanner,
  deleteBanner,
  reorderBanners,
  uploadBannerImage,
} from '../bannersApi';

const TYPE_TONES = { info: 'neutral', warning: 'warning', danger: 'error', promo: 'brand', feature: 'brand' };
const STATUS_TONES = { active: 'success', scheduled: 'brand', expired: 'neutral', inactive: 'neutral' };

// "Treinador, Nutricionista · Pro" — profiles and plans of a banner ("Todos os planos" when unrestricted).
const formatAudience = (banner) => {
  const profiles = banner.profiles.map((id) => t(`adminBanners.profiles.${id}`)).join(', ');
  const plans = banner.planTiers.length > 0
    ? banner.planTiers.map((id) => t(`adminBanners.planTiers.${id}`)).join(', ')
    : t('adminBanners.allPlans');
  return `${profiles} · ${plans}`;
};

// Swaps the item at `index` with its neighbour `offset` positions away.
const swapItems = (items, index, offset) => {
  const next = [...items];
  [next[index], next[index + offset]] = [next[index + offset], next[index]];
  return next;
};

// Up/down icon buttons that move a row; disabled at the ends of the list and while a reorder is pending.
const MoveButtons = ({ title, index, total, onMove, locked }) => (
  <div className="banner-row__moves">
    <button type="button" className="icon-button" aria-label={tf('adminBanners.moveUp', { title })} title={tf('adminBanners.moveUp', { title })} disabled={locked || index === 0} onClick={() => onMove(index, -1)}>
      <ArrowUp size={20} strokeWidth={2} aria-hidden="true" />
    </button>
    <button type="button" className="icon-button" aria-label={tf('adminBanners.moveDown', { title })} title={tf('adminBanners.moveDown', { title })} disabled={locked || index === total - 1} onClick={() => onMove(index, 1)}>
      <ArrowDown size={20} strokeWidth={2} aria-hidden="true" />
    </button>
  </div>
);

MoveButtons.propTypes = {
  title: PropTypes.string.isRequired,
  index: PropTypes.number.isRequired,
  total: PropTypes.number.isRequired,
  onMove: PropTypes.func.isRequired,
  locked: PropTypes.bool.isRequired,
};

// One banner row: order controls, title with type and status badges, audience, dismiss policy and the row menu.
const BannerRow = ({ banner, index, total, reordering, onMove, onEdit, onDelete }) => {
  const audience = formatAudience(banner);
  const dismiss = t(`adminBanners.dismissPolicies.${banner.dismissPolicy}`);
  return (
    <tr>
      <td><MoveButtons title={banner.title} index={index} total={total} onMove={onMove} locked={reordering} /></td>
      <td>
        <span className="banner-row__title type-body-strong">{banner.title}</span>
        <span className="banner-row__badges">
          <Badge tone={TYPE_TONES[banner.type]} variant="tag">{t(`adminBanners.types.${banner.type}`)}</Badge>
          <Badge tone={STATUS_TONES[banner.status]}>{t(`adminBanners.statuses.${banner.status}`)}</Badge>
        </span>
        <span className="table-col-mobile-only admin-table__sub type-caption">{audience}</span>
        <span className="table-col-mobile-only admin-table__sub type-caption">{tf('adminBanners.dismissSummary', { policy: dismiss })}</span>
      </td>
      <td className="table-col-desktop-only">{audience}</td>
      <td className="table-col-desktop-only">{dismiss}</td>
      <td className="admin-table__actions">
        <RowMenu ariaLabel={tf('adminBanners.rowActions', { title: banner.title })} onEdit={() => onEdit(banner)} onDelete={() => onDelete(banner)} />
      </td>
    </tr>
  );
};

BannerRow.propTypes = {
  banner: PropTypes.object.isRequired,
  index: PropTypes.number.isRequired,
  total: PropTypes.number.isRequired,
  reordering: PropTypes.bool.isRequired,
  onMove: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
};

// Ordered banners table; audience and dismiss policy move under the title on mobile.
const BannersTable = ({ banners, ...handlers }) => (
  <div className="section-card admin-table-wrap">
    <table className="admin-table type-body">
      <thead>
        <tr>
          <th className="type-caption-strong">{t('adminBanners.colOrder')}</th>
          <th className="type-caption-strong">{t('adminBanners.colBanner')}</th>
          <th className="type-caption-strong table-col-desktop-only">{t('adminBanners.colAudience')}</th>
          <th className="type-caption-strong table-col-desktop-only">{t('adminBanners.colDismiss')}</th>
          <th aria-label={t('adminBanners.colActions')} />
        </tr>
      </thead>
      <tbody>
        {banners.map((banner, index) => (
          <BannerRow key={banner.id} banner={banner} index={index} total={banners.length} {...handlers} />
        ))}
      </tbody>
    </table>
  </div>
);

BannersTable.propTypes = { banners: PropTypes.array.isRequired };

// Admin banners with load state, reload and local reordering.
const useAdminBanners = () => {
  const [state, setState] = useState({ status: 'loading', items: [], message: null });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listAdminBanners()
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', items: data?.items ?? [], message: null });
      })
      .catch((error) => {
        if (!cancelled) setState({ status: 'error', items: [], message: error.userMessage || translateError(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  const setItems = useCallback((items) => setState((previous) => ({ ...previous, items })), []);
  return { ...state, reload, setItems };
};

// Payload of a banner write: uploads the picked image first and swaps it for its key.
const buildPayload = async ({ imageFile, imageKey, ...values }) => {
  const key = imageFile ? await uploadBannerImage(imageFile) : imageKey;
  return { ...values, imageKey: key };
};

// Manager page: create, edit, reorder and delete the dashboard banners.
const BannersList = () => {
  const { showToast } = useToast();
  const { dialogProps, requestConfirm } = useConfirmDialog();
  const { status, items, message, reload, setItems } = useAdminBanners();
  const [formState, setFormState] = useState(null);
  const [reordering, setReordering] = useState(false);
  const reorderPendingRef = useRef(false);

  const handleSubmit = async (values) => {
    const editing = formState.banner;
    const payload = await buildPayload(values);
    if (editing) await updateBanner(editing.id, payload);
    else await createBanner(payload);
    showToast(t(editing ? 'adminBanners.updateSuccess' : 'adminBanners.createSuccess'), 'success');
    setFormState(null);
    reload();
  };

  const handleMove = async (index, offset) => {
    // why: the ref blocks a second click before React re-renders the disabled buttons
    if (reorderPendingRef.current) return;
    reorderPendingRef.current = true;
    setReordering(true);
    const previous = items;
    const next = swapItems(items, index, offset);
    setItems(next);
    try {
      const result = await reorderBanners(next.map((banner) => banner.id));
      setItems(result?.items ?? next);
    } catch (error) {
      setItems(previous);
      showToast(error.userMessage || translateError(error), 'error');
    } finally {
      reorderPendingRef.current = false;
      setReordering(false);
    }
  };

  const handleDelete = (banner) =>
    requestConfirm({
      message: tf('adminBanners.deleteConfirm', { title: banner.title }),
      busyLabel: t('adminBanners.deleting'),
      onConfirm: async () => {
        await deleteBanner(banner.id);
        showToast(t('adminBanners.deleteSuccess'), 'success');
        reload();
      },
    });

  const hasRows = items.length > 0;
  const newButton = (
    <button type="button" className="btn btn--primary" onClick={() => setFormState({ banner: null })}>
      <Plus size={16} strokeWidth={2} aria-hidden="true" />
      {t('adminBanners.newBanner')}
    </button>
  );

  return (
    <div className="admin-page">
      <LibraryPageHeader icon={Megaphone} title={t('adminBanners.title')} actions={newButton} />
      {status === 'loading' && !hasRows && <SkeletonRows label={t('adminBanners.loading')} count={4} />}
      {status === 'error' && <Banner tone="error">{message}</Banner>}
      {status === 'ready' && !hasRows && (
        <EmptyBlock icon={Megaphone} title={t('adminBanners.emptyTitle')} description={t('adminBanners.emptyDescription')} />
      )}
      {hasRows && (
        <BannersTable banners={items} reordering={reordering} onMove={handleMove} onEdit={(banner) => setFormState({ banner })} onDelete={handleDelete} />
      )}
      {formState && (
        <BannerFormDrawer banner={formState.banner} onSubmit={handleSubmit} onClose={() => setFormState(null)} />
      )}
      {dialogProps && <ConfirmDialog {...dialogProps} />}
    </div>
  );
};

export default BannersList;
