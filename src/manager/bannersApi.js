// deviation: plain axios (not the shared instance) — the presigned S3 PUT must not carry the API baseURL or Authorization header
// eslint-disable-next-line no-restricted-imports -- presigned upload goes to S3, outside the authenticated API instance
import axios from 'axios';
import api from '../api/axios';
import { t } from '../i18n';

const BASE = '/admin/banners';

// GET /admin/banners → { items } with status and signed imageUrl, ordered.
export const listAdminBanners = async () => {
  const response = await api.get(BASE);
  return response.data;
};

// POST /admin/banners → created banner.
export const createBanner = async (payload) => {
  const response = await api.post(BASE, payload);
  return response.data;
};

// PUT /admin/banners/:id (full replace) → updated banner.
export const updateBanner = async (bannerId, payload) => {
  const response = await api.put(`${BASE}/${bannerId}`, payload);
  return response.data;
};

// DELETE /admin/banners/:id (soft delete).
export const deleteBanner = async (bannerId) => {
  await api.delete(`${BASE}/${bannerId}`);
};

// PATCH /admin/banners/reorder with the full ordered id set → { items }.
export const reorderBanners = async (ids) => {
  const response = await api.patch(`${BASE}/reorder`, { ids });
  return response.data;
};

// Requests a presigned URL, PUTs the image to storage and returns its key.
export const uploadBannerImage = async (file) => {
  const response = await api.post(`${BASE}/upload-url`, { contentType: file.type, size: file.size });
  const { uploadUrl, key } = response.data;
  try {
    await axios.put(uploadUrl, file, { headers: { 'Content-Type': file.type } });
  } catch (uploadError) {
    // why: the presigned PUT uses plain axios, so its failures carry no userMessage and would read as offline errors
    throw Object.assign(new Error('banner upload failed'), { userMessage: uploadError.userMessage || t('adminBanners.errorUpload') });
  }
  return key;
};
