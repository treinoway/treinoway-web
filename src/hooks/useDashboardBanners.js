import { useCallback, useEffect, useState } from 'react';
import { listBanners, dismissBanner } from '../api/banners';

const SESSION_DISMISSED_KEY = 'teufit.dismissedBanners';

// Ids of the banners closed in this tab; empty when sessionStorage is unavailable or corrupt.
const readSessionDismissed = () => {
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(SESSION_DISMISSED_KEY) ?? '[]');
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
};

// Remembers a closed "session" banner for the rest of this tab; ignored when storage is unavailable.
const rememberSessionDismissed = (bannerId) => {
  try {
    const next = [...new Set([...readSessionDismissed(), bannerId])];
    window.sessionStorage.setItem(SESSION_DISMISSED_KEY, JSON.stringify(next));
  } catch {
    // why: private mode or a full quota only means the banner shows again on the next visit
  }
};

/**
 * Dashboard banners of the logged user, minus the ones closed in this tab; stays empty on any error.
 * @returns {{ banners: object[], dismiss: Function }} `dismiss(banner)` hides it and persists per its policy
 */
const useDashboardBanners = () => {
  const [banners, setBanners] = useState([]);

  useEffect(() => {
    let cancelled = false;
    listBanners()
      .then((data) => {
        if (cancelled) return;
        const dismissed = new Set(readSessionDismissed());
        setBanners((data?.items ?? []).filter((banner) => !dismissed.has(banner.id)));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const dismiss = useCallback((banner) => {
    if (banner.dismissPolicy === 'session') rememberSessionDismissed(banner.id);
    if (banner.dismissPolicy === 'always') dismissBanner(banner.id).catch(() => {});
    setBanners((previous) => previous.filter((item) => item.id !== banner.id));
  }, []);

  return { banners, dismiss };
};

export default useDashboardBanners;
