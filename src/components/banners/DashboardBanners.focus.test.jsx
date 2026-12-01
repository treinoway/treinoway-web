import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, waitFor, within } from '../../test/test-utils';
import DashboardBanners from './DashboardBanners';
import api from '../../api/axios';

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const REGION_NAME = 'Avisos';

const sessionBanner = {
  id: 'b1',
  title: 'Manutenção programada',
  description: 'O app ficará fora do ar no domingo.',
  type: 'warning',
  imageUrl: null,
  linkUrl: null,
  ctaLabel: null,
  dismissPolicy: 'session',
};
const alwaysBanner = {
  id: 'b2',
  title: 'Conheça o plano Pro',
  description: 'Mais alunos e relatórios.',
  type: 'promo',
  imageUrl: null,
  linkUrl: '/plans',
  ctaLabel: 'Ver planos',
  dismissPolicy: 'always',
};
const neverBanner = {
  id: 'b3',
  title: 'Nova área de avaliações',
  description: 'Acompanhe a evolução dos seus alunos.',
  type: 'info',
  imageUrl: null,
  linkUrl: null,
  ctaLabel: null,
  dismissPolicy: 'never',
};

// Answers GET /banners with `items`; any other URL resolves empty.
const mockBanners = (items) => {
  api.get.mockImplementation((url) =>
    url === '/banners' ? Promise.resolve({ data: { items } }) : Promise.resolve({ data: {} })
  );
};

// Renders the carousel and waits for the first banner title.
const renderBanners = async (firstTitle) => {
  renderWithRouter(<DashboardBanners />);
  await screen.findByText(firstTitle);
};

// Focuses the visible "Fechar aviso" button and activates it with the keyboard.
const dismissWithKeyboard = async (user, key) => {
  const close = screen.getByRole('button', { name: 'Fechar aviso' });
  close.focus();
  expect(close).toHaveFocus();
  await user.keyboard(key);
};

describe('DashboardBanners — focus after dismiss', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    api.post.mockResolvedValue({ data: null });
  });

  it('moves focus to the close button of the next banner after Enter', async () => {
    const user = userEvent.setup();
    mockBanners([sessionBanner, alwaysBanner]);
    await renderBanners(sessionBanner.title);

    await dismissWithKeyboard(user, '{Enter}');

    await screen.findByText(alwaysBanner.title);
    expect(screen.queryByText(sessionBanner.title)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Fechar aviso' })).toHaveFocus());
    expect(document.activeElement).not.toBe(document.body);
  });

  it('moves focus to the close button of the next banner after Space', async () => {
    const user = userEvent.setup();
    mockBanners([sessionBanner, alwaysBanner]);
    await renderBanners(sessionBanner.title);

    await dismissWithKeyboard(user, ' ');

    await screen.findByText(alwaysBanner.title);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Fechar aviso' })).toHaveFocus());
  });

  it('moves focus to the "Avisos" region when the next banner cannot be closed', async () => {
    const user = userEvent.setup();
    mockBanners([sessionBanner, neverBanner]);
    await renderBanners(sessionBanner.title);

    await dismissWithKeyboard(user, '{Enter}');

    await screen.findByText(neverBanner.title);
    expect(screen.queryByRole('button', { name: 'Fechar aviso' })).not.toBeInTheDocument();
    const region = screen.getByRole('region', { name: REGION_NAME });
    await waitFor(() => expect(region).toHaveFocus());
    expect(document.activeElement).not.toBe(document.body);
  });

  it('focuses the close button of the banner that takes the place of a closed middle one', async () => {
    const user = userEvent.setup();
    mockBanners([neverBanner, sessionBanner, alwaysBanner]);
    await renderBanners(neverBanner.title);
    await user.click(screen.getByRole('button', { name: 'Próximo aviso' }));
    await screen.findByText(sessionBanner.title);

    await dismissWithKeyboard(user, '{Enter}');

    await waitFor(() => expect(screen.queryByText(sessionBanner.title)).not.toBeInTheDocument());
    const region = screen.getByRole('region', { name: REGION_NAME });
    await waitFor(() => expect(region.contains(document.activeElement)).toBe(true));
    expect(document.activeElement).not.toBe(document.body);
    expect(within(region).getByText(alwaysBanner.title)).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Fechar aviso' })).toHaveFocus();
  });
});
