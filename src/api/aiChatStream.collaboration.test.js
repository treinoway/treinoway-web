import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { openChatStream } from './aiChatStream';
import { refreshAccessToken } from './axios';
import { ACTIVE_COLLABORATION_KEY, COLLABORATION_HEADER } from '../test/collaborationFixtures';

vi.mock('./axios', async (importOriginal) => ({
  ...(await importOriginal()),
  refreshAccessToken: vi.fn(),
  clearAuthAndRedirect: vi.fn(),
}));

// Successful stream response with an empty body.
const okResponse = () => ({ ok: true, status: 200, body: { getReader: () => ({ read: () => Promise.resolve({ done: true }) }) } });

// Rejected HTTP response with a JSON body.
const failure = (status, body = {}) => ({ ok: false, status, json: () => Promise.resolve(body) });

// Headers of the `index`-th fetch call.
const fetchHeaders = (index = 0) => global.fetch.mock.calls[index][1].headers;

describe('aiChatStream — x-teufit-collaboration header (criterion 23)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = vi.fn();
    localStorage.clear();
    vi.mocked(refreshAccessToken).mockReset();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('sends the active collaboration id on the iArnold stream while acting', async () => {
    localStorage.setItem(ACTIVE_COLLABORATION_KEY, 'collab-1');
    global.fetch.mockResolvedValue(okResponse());

    await openChatStream({ payload: { message: 'oi' }, token: 'abc' });

    expect(fetchHeaders()[COLLABORATION_HEADER]).toBe('collab-1');
    expect(fetchHeaders().Authorization).toBe('Bearer abc');
  });

  it('keeps it on the retry after a 401', async () => {
    localStorage.setItem(ACTIVE_COLLABORATION_KEY, 'collab-1');
    vi.mocked(refreshAccessToken).mockResolvedValue('fresh');
    global.fetch.mockResolvedValueOnce(failure(401)).mockResolvedValueOnce(okResponse());

    await openChatStream({ payload: {}, token: 'old' });

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(fetchHeaders(1).Authorization).toBe('Bearer fresh');
    expect(fetchHeaders(1)[COLLABORATION_HEADER]).toBe('collab-1');
  });

  it('does not send it on the own profile', async () => {
    global.fetch.mockResolvedValue(okResponse());

    await openChatStream({ payload: {}, token: 'abc' });

    expect(fetchHeaders()).not.toHaveProperty(COLLABORATION_HEADER);
  });
});
