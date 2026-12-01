import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import AppBanner from '../ds/AppBanner';
import useDashboardBanners from '../../hooks/useDashboardBanners';
import { t, tf } from '../../i18n';

// Prev/next icon buttons around the "1 de N" position of the carousel.
const CarouselNav = ({ position, total, onMove }) => (
  <div className="dashboard-banners__nav">
    <button type="button" className="icon-button" aria-label={t('dashboardBanners.previous')} title={t('dashboardBanners.previous')} onClick={() => onMove(-1)}>
      <ChevronLeft size={20} strokeWidth={2} aria-hidden="true" />
    </button>
    <span className="dashboard-banners__position type-caption" aria-live="polite">
      {tf('dashboardBanners.position', { current: position + 1, total })}
    </span>
    <button type="button" className="icon-button" aria-label={t('dashboardBanners.next')} title={t('dashboardBanners.next')} onClick={() => onMove(1)}>
      <ChevronRight size={20} strokeWidth={2} aria-hidden="true" />
    </button>
  </div>
);

CarouselNav.propTypes = {
  position: PropTypes.number.isRequired,
  total: PropTypes.number.isRequired,
  onMove: PropTypes.func.isRequired,
};

// After a dismiss, moves focus to the next banner's close button, or to the region when it has none.
const useFocusAfterDismiss = (currentId) => {
  const regionRef = useRef(null);
  const dismissButtonRef = useRef(null);
  const pendingFocusRef = useRef(false);

  useEffect(() => {
    if (!pendingFocusRef.current) return;
    pendingFocusRef.current = false;
    (dismissButtonRef.current ?? regionRef.current)?.focus();
  }, [currentId]);

  const markDismissed = () => {
    pendingFocusRef.current = true;
  };
  return { regionRef, dismissButtonRef, markDismissed };
};

// Dashboard carousel of manager banners: one at a time, wraps at the ends; renders nothing when there are none.
const DashboardBanners = () => {
  const { banners, dismiss } = useDashboardBanners();
  const [index, setIndex] = useState(0);
  const total = banners.length;
  const position = Math.min(index, Math.max(total - 1, 0));
  const current = banners[position];
  const { regionRef, dismissButtonRef, markDismissed } = useFocusAfterDismiss(current?.id);

  if (total === 0) return null;

  const handleMove = (offset) => setIndex((position + offset + total) % total);
  const handleDismiss = current.dismissPolicy === 'never' ? undefined : () => {
    markDismissed();
    dismiss(current);
  };

  return (
    <section ref={regionRef} className="dashboard-banners" aria-label={t('dashboardBanners.region')} tabIndex={-1}>
      <AppBanner
        key={current.id}
        type={current.type}
        title={current.title}
        description={current.description}
        imageUrl={current.imageUrl}
        linkUrl={current.linkUrl}
        ctaLabel={current.ctaLabel}
        onDismiss={handleDismiss}
        dismissRef={dismissButtonRef}
      />
      {total > 1 && <CarouselNav position={position} total={total} onMove={handleMove} />}
    </section>
  );
};

export default DashboardBanners;
