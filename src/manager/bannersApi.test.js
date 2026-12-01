import { describe, it, expect, vi, beforeEach } from 'vitest';
import api from '../api/axios';
import {
  listAdminBanners,
  createBanner,
  updateBanner,
  deleteBanner,
  reorderBanners,
  uploadBannerImage,
} from './bannersApi';

// Storage PUT double shared with the hoisted plain-axios mock.
const { storagePut } = vi.hoisted(() => ({ storagePut: vi.fn() }));

vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

vi.mock('axios', () => ({ default: { put: storagePut } }));

const UPLOAD_URL = 'https://bucket.example.com/banners/abc.png?X-Amz-Signature=sig';
const KEY = 'banners/abc.png';

// Builds an image File with a known type and size.
const makeImage = () => new File(['12345'], 'banner.png', { type: 'image/png' });

describe('manager banners api', () => {
  beforeEach(() => {
    Object.values(api).forEach((method) => method.mockReset());
    storagePut.mockReset();
  });

  it('listAdminBanners GETs /admin/banners and returns data', async () => {
    const payload = { items: [{ id: 'b1' }] };
    api.get.mockResolvedValue({ data: payload });

    expect(await listAdminBanners()).toBe(payload);
    expect(api.get).toHaveBeenCalledWith('/admin/banners');
  });

  it('createBanner POSTs the payload to /admin/banners and returns the created banner', async () => {
    const payload = { title: 'Novidade', type: 'info' };
    const created = { id: 'b1', ...payload };
    api.post.mockResolvedValue({ data: created });

    expect(await createBanner(payload)).toBe(created);
    expect(api.post).toHaveBeenCalledWith('/admin/banners', payload);
  });

  it('updateBanner PUTs the payload to /admin/banners/:id and returns the updated banner', async () => {
    const payload = { title: 'Editado' };
    const updated = { id: 'b1', ...payload };
    api.put.mockResolvedValue({ data: updated });

    expect(await updateBanner('b1', payload)).toBe(updated);
    expect(api.put).toHaveBeenCalledWith('/admin/banners/b1', payload);
  });

  it('deleteBanner DELETEs /admin/banners/:id', async () => {
    api.delete.mockResolvedValue({ data: null });

    await deleteBanner('b1');

    expect(api.delete).toHaveBeenCalledWith('/admin/banners/b1');
  });

  it('reorderBanners PATCHes /admin/banners/reorder with the ordered ids', async () => {
    const payload = { items: [{ id: 'b2' }, { id: 'b1' }] };
    api.patch.mockResolvedValue({ data: payload });

    expect(await reorderBanners(['b2', 'b1'])).toBe(payload);
    expect(api.patch).toHaveBeenCalledWith('/admin/banners/reorder', { ids: ['b2', 'b1'] });
  });

  it('uploadBannerImage requests an upload URL, PUTs the file to storage and returns the key', async () => {
    const file = makeImage();
    api.post.mockResolvedValue({ data: { uploadUrl: UPLOAD_URL, key: KEY } });
    storagePut.mockResolvedValue({ status: 200 });

    const key = await uploadBannerImage(file);

    expect(api.post).toHaveBeenCalledWith('/admin/banners/upload-url', { contentType: 'image/png', size: file.size });
    expect(storagePut).toHaveBeenCalledWith(UPLOAD_URL, file, { headers: { 'Content-Type': 'image/png' } });
    expect(api.put).not.toHaveBeenCalled();
    expect(key).toBe(KEY);
  });

  it('uploadBannerImage does not PUT when the upload URL request fails', async () => {
    api.post.mockRejectedValue(Object.assign(new Error('forbidden'), { userMessage: 'Sem permissão' }));

    await expect(uploadBannerImage(makeImage())).rejects.toMatchObject({ userMessage: 'Sem permissão' });
    expect(storagePut).not.toHaveBeenCalled();
  });

  it('uploadBannerImage rejects with the pt-BR upload message when the storage PUT fails', async () => {
    api.post.mockResolvedValue({ data: { uploadUrl: UPLOAD_URL, key: KEY } });
    storagePut.mockRejectedValue(new Error('Network Error'));

    await expect(uploadBannerImage(makeImage())).rejects.toMatchObject({
      userMessage: 'Não foi possível enviar a imagem. Tente novamente.',
    });
  });

  it('uploadBannerImage keeps an existing userMessage from the storage failure', async () => {
    api.post.mockResolvedValue({ data: { uploadUrl: UPLOAD_URL, key: KEY } });
    storagePut.mockRejectedValue(Object.assign(new Error('x'), { userMessage: 'Arquivo grande demais' }));

    await expect(uploadBannerImage(makeImage())).rejects.toMatchObject({ userMessage: 'Arquivo grande demais' });
  });
});
