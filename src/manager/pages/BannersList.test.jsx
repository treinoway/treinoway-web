import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, waitFor, within } from '../../test/test-utils';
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
const UPLOAD_URL = 'https://s3.example/banners/put-signed';
const mockShowToast = vi.fn();

const bannerA = {
  id: 'a',
  title: 'Desconto no plano anual',
  description: 'Só até o fim do mês.',
  type: 'promo',
  imageUrl: 'https://cdn.example/banners/pro.png',
  imageKey: 'banners/pro.png',
  linkUrl: '/plans',
  ctaLabel: 'Ver planos',
  dismissPolicy: 'always',
  profiles: ['trainer'],
  planTiers: ['PRO'],
  startDate: null,
  endDate: null,
  isActive: true,
  order: 0,
  status: 'active',
};
const bannerB = {
  id: 'b',
  title: 'Manutenção no domingo',
  description: null,
  type: 'warning',
  imageUrl: null,
  imageKey: null,
  linkUrl: null,
  ctaLabel: null,
  dismissPolicy: 'session',
  profiles: ['trainer', 'nutritionist'],
  planTiers: [],
  startDate: '2026-12-20',
  endDate: '2026-12-21',
  isActive: true,
  order: 1,
  status: 'scheduled',
};
const bannerC = {
  id: 'c',
  title: 'Novo relatório',
  description: 'Veja a evolução da turma.',
  type: 'feature',
  imageUrl: null,
  imageKey: null,
  linkUrl: null,
  ctaLabel: null,
  dismissPolicy: 'never',
  profiles: ['nutritionist'],
  planTiers: [],
  startDate: null,
  endDate: null,
  isActive: false,
  order: 2,
  status: 'inactive',
};
const banners = [bannerA, bannerB, bannerC];

// Answers GET /admin/banners with `items` (or a rejection when `items` is an Error-like object).
const mockList = (items = banners) => {
  api.get.mockImplementation((url) => {
    if (url !== LIST_URL) return Promise.resolve({ data: {} });
    return Array.isArray(items) ? Promise.resolve({ data: { items } }) : Promise.reject(items);
  });
};

// Number of GET /admin/banners requests so far.
const listRequests = () => api.get.mock.calls.filter(([url]) => url === LIST_URL).length;

// Titles of the table body rows in their rendered order.
const rowTitles = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => banners.find((item) => within(row).queryByText(item.title))?.title);

// The table row of a banner.
const rowOf = (title) => screen.getByRole('row', { name: new RegExp(title) });

// Every PUT made to the presigned URL, through the API instance or plain axios.
const presignedPuts = () => [...api.put.mock.calls, ...plainAxios.put.mock.calls].filter(([url]) => url === UPLOAD_URL);

// Renders the page and waits for the first row.
const renderLoaded = async () => {
  const view = renderWithRouter(<BannersList />, { route: '/manager/banners' });
  await screen.findByText(bannerA.title);
  return view;
};

describe('BannersList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: mockShowToast });
    mockList();
    api.post.mockResolvedValue({ data: {} });
    api.put.mockResolvedValue({ data: {} });
    api.patch.mockResolvedValue({ data: { items: banners } });
    api.delete.mockResolvedValue({ data: null });
    plainAxios.put.mockResolvedValue({ data: null });
    URL.createObjectURL = vi.fn(() => 'blob:local-preview');
    URL.revokeObjectURL = vi.fn();
  });

  describe('states', () => {
    it('shows SkeletonRows while loading', () => {
      api.get.mockImplementation(() => new Promise(() => {}));
      renderWithRouter(<BannersList />);

      const skeletonRows = screen.getByRole('status', { name: 'Carregando banners' });
      expect(skeletonRows).toHaveClass('skeleton-rows');
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });

    it('shows the EmptyBlock when there are no banners', async () => {
      mockList([]);
      renderWithRouter(<BannersList />);

      const emptyBlock = (await screen.findByRole('heading', { name: 'Nenhum banner cadastrado' })).closest('.empty-block');
      expect(emptyBlock).not.toBeNull();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });

    it('shows the error.userMessage when loading fails', async () => {
      mockList({ userMessage: 'Falha de rede' });
      renderWithRouter(<BannersList />);

      expect(await screen.findByText('Falha de rede')).toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });
  });

  describe('listing', () => {
    it('renders the heading and the btn--primary "Novo banner"', async () => {
      await renderLoaded();

      expect(screen.getByRole('heading', { level: 1, name: 'Banners' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Novo banner' })).toHaveClass('btn', 'btn--primary');
      expect(listRequests()).toBeGreaterThan(0);
    });

    it('lists the banners in an .admin-table in API order', async () => {
      await renderLoaded();

      expect(screen.getByRole('table')).toHaveClass('admin-table');
      expect(rowTitles()).toEqual([bannerA.title, bannerB.title, bannerC.title]);
    });

    it('shows the type and the status as Badge in each row', async () => {
      await renderLoaded();

      const rowA = rowOf(bannerA.title);
      expect(within(rowA).getByText('Promoção')).toHaveClass('badge');
      expect(within(rowA).getByText('Ativo')).toHaveClass('badge');
      const rowB = rowOf(bannerB.title);
      expect(within(rowB).getByText('Alerta')).toHaveClass('badge');
      expect(within(rowB).getByText('Agendado')).toHaveClass('badge');
      const rowC = rowOf(bannerC.title);
      expect(within(rowC).getByText('Novidade')).toHaveClass('badge');
      expect(within(rowC).getByText('Inativo')).toHaveClass('badge');
    });

    it('shows the audience and the dismiss policy in each row', async () => {
      await renderLoaded();

      const rowA = rowOf(bannerA.title);
      expect(within(rowA).getAllByText(/Treinador/).length).toBeGreaterThan(0);
      expect(within(rowA).getAllByText(/\bPro\b/).length).toBeGreaterThan(0);
      expect(within(rowA).getAllByText('Sempre').length).toBeGreaterThan(0);
      const rowB = rowOf(bannerB.title);
      expect(within(rowB).getAllByText(/Nutricionista/).length).toBeGreaterThan(0);
      expect(within(rowB).getAllByText(/Todos os planos/).length).toBeGreaterThan(0);
      expect(within(rowB).getAllByText('Na sessão').length).toBeGreaterThan(0);
      expect(within(rowOf(bannerC.title)).getAllByText('Nunca').length).toBeGreaterThan(0);
    });
  });

  describe('reorder', () => {
    it('renders up/down icon-buttons, disabled at the ends', async () => {
      await renderLoaded();

      const upA = screen.getByRole('button', { name: `Mover ${bannerA.title} para cima` });
      const downA = screen.getByRole('button', { name: `Mover ${bannerA.title} para baixo` });
      expect(upA).toHaveClass('icon-button');
      expect(downA).toHaveClass('icon-button');
      expect(upA).toBeDisabled();
      expect(downA).toBeEnabled();
      expect(screen.getByRole('button', { name: `Mover ${bannerC.title} para baixo` })).toBeDisabled();
      expect(screen.getByRole('button', { name: `Mover ${bannerC.title} para cima` })).toBeEnabled();
    });

    it('moves a row down locally at once and PATCHes the new id sequence', async () => {
      const user = userEvent.setup();
      let resolvePatch;
      api.patch.mockImplementation(() => new Promise((resolve) => { resolvePatch = resolve; }));
      await renderLoaded();

      await user.click(screen.getByRole('button', { name: `Mover ${bannerA.title} para baixo` }));

      expect(rowTitles()).toEqual([bannerB.title, bannerA.title, bannerC.title]);
      expect(api.patch).toHaveBeenCalledWith('/admin/banners/reorder', { ids: ['b', 'a', 'c'] });
      resolvePatch({ data: { items: [bannerB, bannerA, bannerC] } });
      await waitFor(() => expect(rowTitles()).toEqual([bannerB.title, bannerA.title, bannerC.title]));
    });

    it('moves a row up and PATCHes the new id sequence', async () => {
      const user = userEvent.setup();
      api.patch.mockResolvedValue({ data: { items: [bannerA, bannerC, bannerB] } });
      await renderLoaded();

      await user.click(screen.getByRole('button', { name: `Mover ${bannerC.title} para cima` }));

      expect(api.patch).toHaveBeenCalledWith('/admin/banners/reorder', { ids: ['a', 'c', 'b'] });
      await waitFor(() => expect(rowTitles()).toEqual([bannerA.title, bannerC.title, bannerB.title]));
    });

    it('restores the previous order and toasts error.userMessage when the PATCH fails', async () => {
      const user = userEvent.setup();
      api.patch.mockRejectedValue({ userMessage: 'Ordem desatualizada.', response: { status: 400 } });
      await renderLoaded();

      await user.click(screen.getByRole('button', { name: `Mover ${bannerA.title} para baixo` }));

      await waitFor(() => expect(mockShowToast).toHaveBeenCalledWith('Ordem desatualizada.', 'error'));
      await waitFor(() => expect(rowTitles()).toEqual([bannerA.title, bannerB.title, bannerC.title]));
    });
  });

  describe('row menu and delete', () => {
    it('opens a RowMenu with Editar and Excluir', async () => {
      const user = userEvent.setup();
      await renderLoaded();

      await user.click(screen.getByRole('button', { name: `Ações de ${bannerA.title}` }));

      expect(screen.getByRole('button', { name: 'Editar' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Excluir' })).toHaveClass('row-menu-item--danger');
    });

    it('asks a ConfirmDialog and DELETEs on confirm, then reloads', async () => {
      const user = userEvent.setup();
      await renderLoaded();
      const before = listRequests();

      await user.click(screen.getByRole('button', { name: `Ações de ${bannerB.title}` }));
      await user.click(screen.getByRole('button', { name: 'Excluir' }));

      const confirmDialog = screen.getByRole('alertdialog', { name: new RegExp(bannerB.title) });
      expect(api.delete).not.toHaveBeenCalled();
      await user.click(within(confirmDialog).getByRole('button', { name: 'Excluir' }));

      await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/admin/banners/b'));
      await waitFor(() => expect(listRequests()).toBeGreaterThan(before));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    });

    it('does not DELETE when the ConfirmDialog is cancelled', async () => {
      const user = userEvent.setup();
      await renderLoaded();

      await user.click(screen.getByRole('button', { name: `Ações de ${bannerB.title}` }));
      await user.click(screen.getByRole('button', { name: 'Excluir' }));
      const confirmDialog = screen.getByRole('alertdialog');
      await user.click(within(confirmDialog).getByRole('button', { name: 'Cancelar' }));

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(api.delete).not.toHaveBeenCalled();
      expect(rowOf(bannerB.title)).toBeInTheDocument();
    });

    it('toasts error.userMessage when the DELETE fails', async () => {
      const user = userEvent.setup();
      api.delete.mockRejectedValue({ userMessage: 'Banner não encontrado.' });
      await renderLoaded();

      await user.click(screen.getByRole('button', { name: `Ações de ${bannerB.title}` }));
      await user.click(screen.getByRole('button', { name: 'Excluir' }));
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Excluir' }));

      await waitFor(() => expect(mockShowToast).toHaveBeenCalledWith('Banner não encontrado.', 'error'));
    });
  });

  describe('create and edit', () => {
    it('opens the drawer form on "Novo banner"', async () => {
      const user = userEvent.setup();
      await renderLoaded();

      await user.click(screen.getByRole('button', { name: 'Novo banner' }));

      expect(screen.getByRole('dialog', { name: 'Novo banner' })).toBeInTheDocument();
    });

    it('uploads the image (upload-url + PUT) and POSTs the banner with its key', async () => {
      const user = userEvent.setup();
      api.post.mockImplementation((url) => {
        if (url === '/admin/banners/upload-url') return Promise.resolve({ data: { uploadUrl: UPLOAD_URL, key: 'banners/new.png' } });
        return Promise.resolve({ data: { ...bannerC, id: 'n', title: 'Conheça o Pro' } });
      });
      await renderLoaded();
      const before = listRequests();
      await user.click(screen.getByRole('button', { name: 'Novo banner' }));
      const drawer = screen.getByRole('dialog', { name: 'Novo banner' });
      const file = new File(['x'], 'new.png', { type: 'image/png' });
      Object.defineProperty(file, 'size', { value: 1024 });

      await user.type(within(drawer).getByLabelText('Título'), 'Conheça o Pro');
      await user.click(within(drawer).getByRole('tab', { name: 'Promoção' }));
      await user.click(within(drawer).getByRole('tab', { name: 'Sempre' }));
      const trainer = within(drawer).getByRole('checkbox', { name: 'Treinador' });
      if (!trainer.checked) await user.click(trainer);
      const nutritionist = within(drawer).getByRole('checkbox', { name: 'Nutricionista' });
      if (nutritionist.checked) await user.click(nutritionist);
      await user.type(within(drawer).getByLabelText('Link'), '/plans');
      await user.type(within(drawer).getByLabelText('Texto do botão'), 'Ver planos');
      await user.upload(within(drawer).getByLabelText('Selecionar imagem'), file);
      await user.click(within(drawer).getByRole('button', { name: 'Salvar' }));

      await waitFor(() =>
        expect(api.post).toHaveBeenCalledWith('/admin/banners/upload-url', { contentType: 'image/png', size: 1024 })
      );
      await waitFor(() => expect(presignedPuts()).toHaveLength(1));
      expect(presignedPuts()[0][1]).toBe(file);
      await waitFor(() =>
        expect(api.post).toHaveBeenCalledWith(
          '/admin/banners',
          expect.objectContaining({
            title: 'Conheça o Pro',
            type: 'promo',
            dismissPolicy: 'always',
            imageKey: 'banners/new.png',
            linkUrl: '/plans',
            ctaLabel: 'Ver planos',
            profiles: ['trainer'],
          })
        )
      );
      const uploadOrder = api.post.mock.calls.findIndex(([url]) => url === '/admin/banners/upload-url');
      const createOrder = api.post.mock.calls.findIndex(([url]) => url === '/admin/banners');
      expect(uploadOrder).toBeLessThan(createOrder);
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Novo banner' })).not.toBeInTheDocument());
      await waitFor(() => expect(listRequests()).toBeGreaterThan(before));
      expect(mockShowToast).toHaveBeenCalledWith(expect.any(String), 'success');
    });

    it('POSTs without uploading when no image is picked', async () => {
      const user = userEvent.setup();
      await renderLoaded();
      await user.click(screen.getByRole('button', { name: 'Novo banner' }));
      const drawer = screen.getByRole('dialog', { name: 'Novo banner' });

      await user.type(within(drawer).getByLabelText('Título'), 'Aviso simples');
      const trainer = within(drawer).getByRole('checkbox', { name: 'Treinador' });
      if (!trainer.checked) await user.click(trainer);
      await user.click(within(drawer).getByRole('button', { name: 'Salvar' }));

      await waitFor(() =>
        expect(api.post).toHaveBeenCalledWith('/admin/banners', expect.objectContaining({ title: 'Aviso simples' }))
      );
      expect(api.post.mock.calls.map(([url]) => url)).not.toContain('/admin/banners/upload-url');
      expect(presignedPuts()).toHaveLength(0);
    });

    it('keeps the drawer open with the error.userMessage when saving fails', async () => {
      const user = userEvent.setup();
      api.post.mockRejectedValue({ userMessage: 'Link inválido para o banner.' });
      await renderLoaded();
      await user.click(screen.getByRole('button', { name: 'Novo banner' }));
      const drawer = screen.getByRole('dialog', { name: 'Novo banner' });

      await user.type(within(drawer).getByLabelText('Título'), 'Aviso simples');
      const trainer = within(drawer).getByRole('checkbox', { name: 'Treinador' });
      if (!trainer.checked) await user.click(trainer);
      await user.click(within(drawer).getByRole('button', { name: 'Salvar' }));

      expect(await within(drawer).findByText('Link inválido para o banner.')).toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'Novo banner' })).toBeInTheDocument();
    });

    it('edits from the row menu and PUTs /admin/banners/:id', async () => {
      const user = userEvent.setup();
      await renderLoaded();
      const before = listRequests();

      await user.click(screen.getByRole('button', { name: `Ações de ${bannerA.title}` }));
      await user.click(screen.getByRole('button', { name: 'Editar' }));
      const drawer = screen.getByRole('dialog', { name: 'Editar banner' });
      const title = within(drawer).getByLabelText('Título');
      expect(title).toHaveValue(bannerA.title);
      await user.clear(title);
      await user.type(title, 'Pro pela metade do preço');
      await user.click(within(drawer).getByRole('button', { name: 'Salvar' }));

      await waitFor(() =>
        expect(api.put).toHaveBeenCalledWith(
          '/admin/banners/a',
          expect.objectContaining({
            title: 'Pro pela metade do preço',
            type: 'promo',
            dismissPolicy: 'always',
            linkUrl: '/plans',
            ctaLabel: 'Ver planos',
            profiles: ['trainer'],
            planTiers: ['PRO'],
            isActive: true,
          })
        )
      );
      expect(api.post).not.toHaveBeenCalled();
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar banner' })).not.toBeInTheDocument());
      await waitFor(() => expect(listRequests()).toBeGreaterThan(before));
    });
  });
});
