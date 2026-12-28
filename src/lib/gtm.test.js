// Loads the module fresh so VITE_GTM_ID is re-read after stubbing.
const loadGtm = async (containerId) => {
  vi.resetModules();
  vi.stubEnv('VITE_GTM_ID', containerId);
  return import('./gtm');
};

// The GTM script tags currently in the page.
const gtmScripts = () => [...document.querySelectorAll('script[src*="googletagmanager.com"]')];

describe('gtm', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    gtmScripts().forEach((script) => script.remove());
    delete window.dataLayer;
  });

  it('loads nothing and pushes nothing without a container id', async () => {
    const { initGtm, pushGtmEvent, isGtmEnabled } = await loadGtm('');

    initGtm();
    pushGtmEvent('teufit_teste');

    expect(isGtmEnabled).toBe(false);
    expect(gtmScripts()).toHaveLength(0);
    expect(window.dataLayer).toBeUndefined();
  });

  it('loads the container script and starts the dataLayer', async () => {
    const { initGtm } = await loadGtm('GTM-TEST123');

    initGtm();

    expect(gtmScripts().map((script) => script.src)).toEqual(['https://www.googletagmanager.com/gtm.js?id=GTM-TEST123']);
    expect(window.dataLayer).toEqual([{ 'gtm.start': expect.any(Number), event: 'gtm.js' }]);
  });

  it('pushes only the event name, keeping what is already in the dataLayer', async () => {
    const { pushGtmEvent } = await loadGtm('GTM-TEST123');
    window.dataLayer = [{ event: 'gtm.js' }];

    pushGtmEvent('teufit_teste');

    expect(window.dataLayer).toEqual([{ event: 'gtm.js' }, { event: 'teufit_teste' }]);
  });
});
