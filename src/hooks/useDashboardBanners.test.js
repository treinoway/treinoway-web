import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '../test/test-utils';
import api from '../api/axios';
import useDashboardBanners from './useDashboardBanners';

vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

const SESSION_KEY = 'teufit.dismissedBanners';
const NEVER = { id: 'b-never', dismissPolicy: 'never' };
const SESSION = { id: 'b-session', dismissPolicy: 'session' };
const ALWAYS = { id: 'b-always', dismissPolicy: 'always' };

// Routes GET /banners to the given items payload.
const mockBannersResponse = (data) => {
  api.get.mockImplementation((url) => (url === '/banners' ? Promise.resolve({ data }) : Promise.reject(new Error(url))));
};

// Renders the hook and waits until the GET has settled.
const renderLoaded = async () => {
  const hook = renderHook(() => useDashboardBanners());
  await waitFor(() => expect(api.get).toHaveBeenCalledWith('/banners'));
  await act(async () => {});
  return hook;
};

describe('useDashboardBanners', () => {
  beforeEach(() => {
    api.get.mockReset();
    api.post.mockReset();
    api.post.mockResolvedValue({ data: null });
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads the banners from GET /banners in order', async () => {
    mockBannersResponse({ items: [NEVER, SESSION, ALWAYS] });

    const { result } = renderHook(() => useDashboardBanners());

    expect(result.current.banners).toEqual([]);
    await waitFor(() => expect(result.current.banners).toEqual([NEVER, SESSION, ALWAYS]));
  });

  it('stays empty when the response has no items', async () => {
    mockBannersResponse({});

    const { result } = await renderLoaded();

    expect(result.current.banners).toEqual([]);
  });

  it('stays empty when the response body is null', async () => {
    mockBannersResponse(null);

    const { result } = await renderLoaded();

    expect(result.current.banners).toEqual([]);
  });

  it('stays empty and silent when the request fails', async () => {
    api.get.mockRejectedValue(new Error('offline'));

    const { result } = await renderLoaded();

    expect(result.current.banners).toEqual([]);
  });

  it('hides banners already closed in this tab', async () => {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify([SESSION.id]));
    mockBannersResponse({ items: [NEVER, SESSION] });

    const { result } = await renderLoaded();

    expect(result.current.banners).toEqual([NEVER]);
  });

  it('ignores corrupt session storage content', async () => {
    window.sessionStorage.setItem(SESSION_KEY, '{not json');
    mockBannersResponse({ items: [SESSION] });

    const { result } = await renderLoaded();

    expect(result.current.banners).toEqual([SESSION]);
  });

  it('ignores a non-array session storage value', async () => {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({ id: SESSION.id }));
    mockBannersResponse({ items: [SESSION] });

    const { result } = await renderLoaded();

    expect(result.current.banners).toEqual([SESSION]);
  });

  it('shows all banners when reading session storage throws', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    mockBannersResponse({ items: [SESSION] });

    const { result } = await renderLoaded();

    expect(result.current.banners).toEqual([SESSION]);
  });

  it('dismissing a "session" banner hides it and remembers it for the tab without calling the API', async () => {
    mockBannersResponse({ items: [NEVER, SESSION] });
    const { result } = await renderLoaded();

    act(() => result.current.dismiss(SESSION));

    expect(result.current.banners).toEqual([NEVER]);
    expect(JSON.parse(window.sessionStorage.getItem(SESSION_KEY))).toEqual([SESSION.id]);
    expect(api.post).not.toHaveBeenCalled();
  });

  it('keeps previously remembered ids without duplicates', async () => {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(['other', SESSION.id]));
    mockBannersResponse({ items: [] });
    const { result } = await renderLoaded();

    act(() => result.current.dismiss(SESSION));

    expect(JSON.parse(window.sessionStorage.getItem(SESSION_KEY))).toEqual(['other', SESSION.id]);
  });

  it('still hides a "session" banner when writing session storage throws', async () => {
    mockBannersResponse({ items: [SESSION] });
    const { result } = await renderLoaded();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    act(() => result.current.dismiss(SESSION));

    expect(result.current.banners).toEqual([]);
  });

  it('dismissing an "always" banner hides it and POSTs /banners/:id/dismiss', async () => {
    mockBannersResponse({ items: [ALWAYS, NEVER] });
    const { result } = await renderLoaded();

    act(() => result.current.dismiss(ALWAYS));

    expect(result.current.banners).toEqual([NEVER]);
    expect(api.post).toHaveBeenCalledWith('/banners/b-always/dismiss');
    expect(window.sessionStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it('keeps an "always" banner hidden when the dismiss request fails', async () => {
    api.post.mockRejectedValue(new Error('offline'));
    mockBannersResponse({ items: [ALWAYS] });
    const { result } = await renderLoaded();

    await act(async () => result.current.dismiss(ALWAYS));

    expect(result.current.banners).toEqual([]);
    expect(api.post).toHaveBeenCalledWith('/banners/b-always/dismiss');
  });

  it('dismissing a "never" banner only hides it locally', async () => {
    mockBannersResponse({ items: [NEVER] });
    const { result } = await renderLoaded();

    act(() => result.current.dismiss(NEVER));

    expect(result.current.banners).toEqual([]);
    expect(api.post).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it('ignores a response that arrives after unmount', async () => {
    let resolve;
    api.get.mockReturnValue(new Promise((r) => { resolve = r; }));
    const { result, unmount } = renderHook(() => useDashboardBanners());

    unmount();
    await act(async () => resolve({ data: { items: [NEVER] } }));

    expect(result.current.banners).toEqual([]);
  });
});
