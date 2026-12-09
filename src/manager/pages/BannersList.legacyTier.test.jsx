import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithRouter, screen } from '../../test/test-utils';
import BannersList from './BannersList';
import api from '../../api/axios';
import { useToast } from '../../contexts/ToastContext';

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));
vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));

// why: the presigned S3 PUT may go through plain axios (precedent: src/api/tutorials.js); this test must not import axios directly
const plainAxios = vi.hoisted(() => ({ put: vi.fn() }));
vi.mock('axios', () => ({ default: plainAxios }));

const LIST_URL = '/admin/banners';

const legacyBanner = {
  id: 'legacy',
  title: 'Novidade para Platinum',
  description: null,
  type: 'promo',
  imageUrl: null,
  imageKey: null,
  linkUrl: null,
  ctaLabel: null,
  dismissPolicy: 'always',
  profiles: ['trainer'],
  planTiers: ['PRO', 'PLATINUM'],
  startDate: null,
  endDate: null,
  isActive: true,
  order: 0,
  status: 'active',
};

describe('BannersList with a banner saved for the legacy PLATINUM tier', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.get.mockImplementation((url) => Promise.resolve({ data: url === LIST_URL ? { items: [legacyBanner] } : {} }));
  });

  it('still names the PLATINUM audience "Platinum", never the raw tier', async () => {
    renderWithRouter(<BannersList />, { route: '/manager/banners' });

    await screen.findByText(legacyBanner.title);
    const row = screen.getByRole('row', { name: /Novidade para Platinum/ });
    expect(row).toHaveTextContent('Treinador · Pro, Platinum');
    expect(row).not.toHaveTextContent('PLATINUM');
  });
});
