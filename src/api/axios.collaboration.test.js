import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ACTIVE_COLLABORATION_KEY, COLLABORATION_HEADER } from '../test/collaborationFixtures';

const mockAdapter = vi.fn();

// Loads a fresh axios module whose requests go to the mocked adapter.
const loadApi = async () => {
  vi.resetModules();
  const mod = await import('./axios');
  mod.default.defaults.adapter = mockAdapter;
  return mod.default;
};

// Successful adapter answer echoing the request config.
const ok = (config) => Promise.resolve({ data: {}, status: 200, statusText: 'OK', headers: {}, config });

// Adapter rejection shaped like an HTTP error response.
const httpError = (config, status, data) => {
  const error = new Error(`HTTP ${status}`);
  error.response = { status, data, headers: {}, config };
  error.config = config;
  return Promise.reject(error);
};

// Headers the adapter received on its `index`-th call.
const sentHeaders = (index = 0) => mockAdapter.mock.calls[index][0].headers;

// Signs in and acts inside the collaboration `id`.
const actIn = (id = 'collab-1') => {
  localStorage.setItem('accessToken', 'token-abc');
  localStorage.setItem(ACTIVE_COLLABORATION_KEY, id);
};

describe('axios — x-teufit-collaboration header (criterion 23)', () => {
  beforeEach(() => {
    mockAdapter.mockReset();
    mockAdapter.mockImplementation(ok);
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sends the active collaboration id on a trainer request while acting', async () => {
    actIn('collab-1');
    const api = await loadApi();

    await api.get('/trainer/students');

    expect(sentHeaders()[COLLABORATION_HEADER]).toBe('collab-1');
  });

  it('sends it on writes and on routes that only mention "invite" mid-path', async () => {
    actIn('collab-1');
    const api = await loadApi();

    await api.post('/trainer/students/s-1/protocols', { name: 'Rotina' });
    await api.get('/trainer/student-invites');
    await api.get('/professional/finance/overview');

    expect(sentHeaders(0)[COLLABORATION_HEADER]).toBe('collab-1');
    expect(sentHeaders(1)[COLLABORATION_HEADER]).toBe('collab-1');
    expect(sentHeaders(2)[COLLABORATION_HEADER]).toBe('collab-1');
  });

  it('reads the id per request, so a switch applies to the next request without a reload', async () => {
    actIn('collab-1');
    const api = await loadApi();

    await api.get('/trainer/students');
    localStorage.setItem(ACTIVE_COLLABORATION_KEY, 'collab-2');
    await api.get('/trainer/students');
    localStorage.removeItem(ACTIVE_COLLABORATION_KEY);
    await api.get('/trainer/students');

    expect(sentHeaders(0)[COLLABORATION_HEADER]).toBe('collab-1');
    expect(sentHeaders(1)[COLLABORATION_HEADER]).toBe('collab-2');
    expect(sentHeaders(2)[COLLABORATION_HEADER]).toBeUndefined();
  });

  it('does not send the header when the user is not acting', async () => {
    localStorage.setItem('accessToken', 'token-abc');
    const api = await loadApi();

    await api.get('/trainer/students');

    expect(sentHeaders()[COLLABORATION_HEADER]).toBeUndefined();
  });

  it.each([
    ['/me'],
    ['/me?include=address,socials'],
    ['/auth/refresh'],
    ['/auth/google/web'],
    ['/my/collaborations'],
    ['/my/protocols'],
    ['/invite/redeem'],
    ['/invite/preview?code=TF-1'],
    ['/collaborator-invites/preview?token=tok-123'],
  ])('keeps %s on the own identity (no header)', async (url) => {
    actIn('collab-1');
    const api = await loadApi();

    await api.get(url);

    expect(sentHeaders()[COLLABORATION_HEADER]).toBeUndefined();
  });

  it('keeps the header on the 401 retry', async () => {
    actIn('collab-1');
    localStorage.setItem('refreshToken', 'refresh-abc');
    const axiosModule = await import('axios');
    vi.spyOn(axiosModule.default, 'post').mockResolvedValue({ data: { accessToken: 'token-new', refreshToken: 'refresh-new' } });
    const api = await loadApi();
    let attempt = 0;
    mockAdapter.mockImplementation((config) => {
      attempt += 1;
      return attempt === 1 ? httpError(config, 401, {}) : ok(config);
    });

    await api.get('/trainer/students');

    expect(mockAdapter).toHaveBeenCalledTimes(2);
    expect(sentHeaders(1).Authorization).toBe('Bearer token-new');
    expect(sentHeaders(1)[COLLABORATION_HEADER]).toBe('collab-1');
  });
});

describe('axios — acting revoked by the service (criterion 26)', () => {
  beforeEach(() => {
    mockAdapter.mockReset();
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['collaborator.accessDenied'],
    ['collaborator.ownerPlanInactive'],
  ])('drops the acting state on a 403 %s, so the next request goes out on the own profile', async (messageCode) => {
    actIn('collab-1');
    const api = await loadApi();
    let attempt = 0;
    mockAdapter.mockImplementation((config) => {
      attempt += 1;
      return attempt === 1 ? httpError(config, 403, { messageCode, error: 'FORBIDDEN' }) : ok(config);
    });

    await expect(api.get('/trainer/students')).rejects.toMatchObject({ response: { status: 403 } });
    await api.get('/trainer/students');

    expect(localStorage.getItem(ACTIVE_COLLABORATION_KEY)).toBeNull();
    expect(sentHeaders(1)[COLLABORATION_HEADER]).toBeUndefined();
  });

  it('keeps acting on a 403 collaborator.permissionDenied (one area refused, membership still valid)', async () => {
    actIn('collab-1');
    const api = await loadApi();
    mockAdapter.mockImplementation((config) => httpError(config, 403, {
      messageCode: 'collaborator.permissionDenied',
      details: { area: 'students', required: 'edit' },
    }));

    await expect(api.post('/trainer/students/s-1/protocols', {})).rejects.toMatchObject({ response: { status: 403 } });

    expect(localStorage.getItem(ACTIVE_COLLABORATION_KEY)).toBe('collab-1');
  });

  it('keeps the acting state of another collaboration when the 403 came from a request sent without the header', async () => {
    localStorage.setItem('accessToken', 'token-abc');
    const api = await loadApi();
    mockAdapter.mockImplementation((config) => {
      localStorage.setItem(ACTIVE_COLLABORATION_KEY, 'collab-2');
      return httpError(config, 403, { messageCode: 'collaborator.accessDenied' });
    });

    await expect(api.get('/trainer/students')).rejects.toMatchObject({ response: { status: 403 } });

    expect(localStorage.getItem(ACTIVE_COLLABORATION_KEY)).toBe('collab-2');
  });
});
