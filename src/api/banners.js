import api from './axios';

// GET /banners → { items } active banners for the logged user, in display order.
export const listBanners = async () => {
  const response = await api.get('/banners');
  return response.data;
};

// POST /banners/:id/dismiss — hides an "always" banner for good for this user.
export const dismissBanner = async (bannerId) => {
  await api.post(`/banners/${bannerId}/dismiss`);
};
