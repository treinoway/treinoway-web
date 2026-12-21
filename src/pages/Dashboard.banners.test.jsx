import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithRouter, screen, waitFor, within } from '../test/test-utils';
import Dashboard from './Dashboard';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import api from '../api/axios';

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../utils/getGreeting', () => ({ default: vi.fn(() => 'Bom dia') }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const banner = {
  id: 'b1',
  title: 'Nova área de avaliações',
  description: 'Acompanhe a evolução dos seus alunos.',
  type: 'feature',
  imageUrl: null,
  linkUrl: null,
  ctaLabel: null,
  dismissPolicy: 'never',
};

// Mocks a logged user with the given roles.
const setupUser = (roles) => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 1, firstName: 'João', status: 'active', roles, betaAccess: true },
    hasRole: (role) => roles.includes(role),
    refreshUser: vi.fn().mockResolvedValue(null),
    updateTokens: vi.fn(),
  });
};

// Answers GET /banners with `items`; every other GET resolves an empty list.
const mockBanners = (items) => {
  api.get.mockImplementation((url) =>
    url === '/banners' ? Promise.resolve({ data: { items } }) : Promise.resolve({ data: [] })
  );
};

// Whether `first` comes before `second` in document order.
const precedes = (first, second) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('Dashboard — app banners', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
  });

  it('renders the banner region right after the welcome hero for a nutritionist', async () => {
    setupUser(['NUTRITIONIST']);
    mockBanners([banner]);
    renderWithRouter(<Dashboard />);

    const region = await screen.findByRole('region', { name: 'Avisos' });
    const appBanner = within(region).getByText(banner.title).closest('.ds-app-banner');
    expect(appBanner).toHaveClass('ds-app-banner--feature');
    const hero = screen.getByRole('heading', { level: 1, name: 'Bom dia, João' });
    expect(precedes(hero, region)).toBe(true);
    expect(precedes(region, screen.getByRole('heading', { name: 'Nutrição' }))).toBe(true);
  });

  it('renders the banner region right after the welcome hero for a trainer', async () => {
    setupUser(['TRAINER']);
    mockBanners([banner]);
    renderWithRouter(<Dashboard />);

    const region = await screen.findByRole('region', { name: 'Avisos' });
    expect(within(region).getByText(banner.title)).toBeInTheDocument();
    const hero = screen.getByRole('heading', { level: 1, name: 'Bom dia, João' });
    expect(precedes(hero, region)).toBe(true);
    expect(hero.closest('.dashboard-hero').nextElementSibling).toBe(region);
  });

  it('renders no banner region when the API returns no banners', async () => {
    setupUser(['TRAINER']);
    mockBanners([]);
    renderWithRouter(<Dashboard />);

    await waitFor(() => expect(api.get.mock.calls.some(([url]) => url === '/banners')).toBe(true));
    expect(screen.getByRole('heading', { level: 1, name: 'Bom dia, João' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Avisos' })).not.toBeInTheDocument();
  });
});
