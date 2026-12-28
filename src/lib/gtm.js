const GTM_SCRIPT_URL = 'https://www.googletagmanager.com/gtm.js';

const containerId = import.meta.env.VITE_GTM_ID;

export const isGtmEnabled = Boolean(containerId);

// Loads the Google Tag Manager container once at startup; a no-op when VITE_GTM_ID is unset (local/dev, staging).
export function initGtm() {
  if (!isGtmEnabled) return;

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });

  const script = document.createElement('script');
  script.async = true;
  script.src = `${GTM_SCRIPT_URL}?id=${encodeURIComponent(containerId)}`;
  document.head.appendChild(script);
}

// Pushes a named event to the dataLayer, for GTM custom event triggers; it takes no payload so personal data never leaks in.
export function pushGtmEvent(event) {
  if (!isGtmEnabled) return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event });
}
