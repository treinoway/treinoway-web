import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, waitFor } from '../../test/test-utils';
import DashboardBanners from './DashboardBanners';
import api from '../../api/axios';

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const REGION_NAME = 'Avisos';

const infoBanner = {
  id: 'b1',
  title: 'Nova área de avaliações',
  description: 'Acompanhe a evolução dos seus alunos.',
  type: 'info',
  imageUrl: null,
  linkUrl: null,
  ctaLabel: null,
  dismissPolicy: 'never',
};
const sessionBanner = {
  id: 'b2',
  title: 'Manutenção programada',
  description: 'O app ficará fora do ar no domingo.',
  type: 'warning',
  imageUrl: null,
  linkUrl: null,
  ctaLabel: null,
  dismissPolicy: 'session',
};
const alwaysBanner = {
  id: 'b3',
  title: 'Conheça o plano Pro',
  description: 'Mais alunos e relatórios.',
  type: 'promo',
  imageUrl: 'https://cdn.example/banners/pro.png',
  linkUrl: '/plans',
  ctaLabel: 'Ver planos',
  dismissPolicy: 'always',
};

// Answers GET /banners with `items`; any other URL resolves empty.
const mockBanners = (items) => {
  api.get.mockImplementation((url) =>
    url === '/banners' ? Promise.resolve({ data: { items } }) : Promise.resolve({ data: {} })
  );
};

// Whether GET /banners was requested.
const requestedBanners = () => api.get.mock.calls.some(([url]) => url === '/banners');

// URLs posted so far.
const postedUrls = () => api.post.mock.calls.map(([url]) => url);

// Renders the carousel and waits for the banners request to settle.
const renderBanners = async () => {
  const view = renderWithRouter(<DashboardBanners />);
  await waitFor(() => expect(requestedBanners()).toBe(true));
  return view;
};

describe('DashboardBanners', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    api.post.mockResolvedValue({ data: null });
  });

  describe('carousel', () => {
    it('shows the first banner only, in API order, with the "1 de N" counter', async () => {
      mockBanners([infoBanner, sessionBanner, alwaysBanner]);
      const { container } = await renderBanners();

      expect(await screen.findByText(infoBanner.title)).toBeInTheDocument();
      expect(screen.getByRole('region', { name: REGION_NAME })).toBeInTheDocument();
      expect(screen.queryByText(sessionBanner.title)).not.toBeInTheDocument();
      expect(screen.queryByText(alwaysBanner.title)).not.toBeInTheDocument();
      expect(screen.getByText('1 de 3')).toBeInTheDocument();
      const appBanner = container.querySelectorAll('.ds-app-banner');
      expect(appBanner).toHaveLength(1);
      expect(appBanner[0]).toHaveClass('ds-app-banner--info');
    });

    it('moves with the prev/next icon-buttons', async () => {
      const user = userEvent.setup();
      mockBanners([infoBanner, sessionBanner, alwaysBanner]);
      await renderBanners();
      await screen.findByText(infoBanner.title);

      const next = screen.getByRole('button', { name: 'Próximo aviso' });
      const prev = screen.getByRole('button', { name: 'Aviso anterior' });
      expect(next).toHaveClass('icon-button');
      expect(prev).toHaveClass('icon-button');

      await user.click(next);
      expect(screen.getByText(sessionBanner.title)).toBeInTheDocument();
      expect(screen.queryByText(infoBanner.title)).not.toBeInTheDocument();
      expect(screen.getByText('2 de 3')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Próximo aviso' }));
      expect(screen.getByText(alwaysBanner.title)).toBeInTheDocument();
      expect(screen.getByText('3 de 3')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Aviso anterior' }));
      expect(screen.getByText(sessionBanner.title)).toBeInTheDocument();
      expect(screen.getByText('2 de 3')).toBeInTheDocument();
    });

    it('hides the navigation and the counter when there is a single banner', async () => {
      mockBanners([infoBanner]);
      await renderBanners();

      expect(await screen.findByText(infoBanner.title)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Próximo aviso' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Aviso anterior' })).not.toBeInTheDocument();
      expect(screen.queryByText('1 de 1')).not.toBeInTheDocument();
    });

    it('renders nothing when there are no banners', async () => {
      mockBanners([]);
      const { container } = await renderBanners();

      await waitFor(() => expect(container).toBeEmptyDOMElement());
      expect(screen.queryByRole('region', { name: REGION_NAME })).not.toBeInTheDocument();
    });

    it('renders nothing and no error UI when the request fails', async () => {
      api.get.mockRejectedValue({ userMessage: 'Falha de rede' });
      const { container } = await renderBanners();

      await waitFor(() => expect(container).toBeEmptyDOMElement());
      expect(screen.queryByText('Falha de rede')).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  describe('dismiss', () => {
    it('offers no close button for the never policy', async () => {
      mockBanners([infoBanner]);
      await renderBanners();

      expect(await screen.findByText(infoBanner.title)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Fechar aviso' })).not.toBeInTheDocument();
    });

    it('hides a session banner on close without calling the API', async () => {
      const user = userEvent.setup();
      mockBanners([sessionBanner, infoBanner]);
      await renderBanners();
      await screen.findByText(sessionBanner.title);

      await user.click(screen.getByRole('button', { name: 'Fechar aviso' }));

      expect(screen.queryByText(sessionBanner.title)).not.toBeInTheDocument();
      expect(screen.getByText(infoBanner.title)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Próximo aviso' })).not.toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
    });

    it('keeps a session banner hidden after a remount in the same tab', async () => {
      const user = userEvent.setup();
      mockBanners([sessionBanner, infoBanner]);
      const first = await renderBanners();
      await screen.findByText(sessionBanner.title);
      await user.click(screen.getByRole('button', { name: 'Fechar aviso' }));
      first.unmount();

      await renderBanners();

      expect(await screen.findByText(infoBanner.title)).toBeInTheDocument();
      expect(screen.queryByText(sessionBanner.title)).not.toBeInTheDocument();
    });

    it('shows a session banner again in a new session (sessionStorage cleared)', async () => {
      const user = userEvent.setup();
      mockBanners([sessionBanner]);
      const first = await renderBanners();
      await screen.findByText(sessionBanner.title);
      await user.click(screen.getByRole('button', { name: 'Fechar aviso' }));
      first.unmount();
      window.sessionStorage.clear();

      await renderBanners();

      expect(await screen.findByText(sessionBanner.title)).toBeInTheDocument();
    });

    it('hides an always banner and POSTs /banners/:id/dismiss', async () => {
      const user = userEvent.setup();
      mockBanners([alwaysBanner]);
      const { container } = await renderBanners();
      await screen.findByText(alwaysBanner.title);

      await user.click(screen.getByRole('button', { name: 'Fechar aviso' }));

      await waitFor(() => expect(postedUrls()).toEqual(['/banners/b3/dismiss']));
      expect(screen.queryByText(alwaysBanner.title)).not.toBeInTheDocument();
      await waitFor(() => expect(container).toBeEmptyDOMElement());
    });
  });
});
