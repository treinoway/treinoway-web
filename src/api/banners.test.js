import { describe, it, expect, vi, beforeEach } from 'vitest';
import api from './axios';
import { listBanners, dismissBanner } from './banners';

vi.mock('./axios', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

describe('banners api', () => {
  beforeEach(() => {
    api.get.mockReset();
    api.post.mockReset();
  });

  it('listBanners GETs /banners and returns the response data', async () => {
    const payload = { items: [{ id: 'b1' }] };
    api.get.mockResolvedValue({ data: payload });

    const result = await listBanners();

    expect(api.get).toHaveBeenCalledWith('/banners');
    expect(result).toBe(payload);
  });

  it('listBanners propagates request failures', async () => {
    api.get.mockRejectedValue(new Error('offline'));

    await expect(listBanners()).rejects.toThrow('offline');
  });

  it('dismissBanner POSTs /banners/:id/dismiss', async () => {
    api.post.mockResolvedValue({ data: null });

    await dismissBanner('b1');

    expect(api.post).toHaveBeenCalledWith('/banners/b1/dismiss');
  });
});
