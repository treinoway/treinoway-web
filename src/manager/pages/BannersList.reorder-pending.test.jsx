import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, waitFor } from '../../test/test-utils';
import BannersList from './BannersList';
import api from '../../api/axios';
import { useToast } from '../../contexts/ToastContext';

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));
vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));

const LIST_URL = '/admin/banners';
const REORDER_URL = '/admin/banners/reorder';
const mockShowToast = vi.fn();

// Admin banner as GET /admin/banners serializes it.
const buildBanner = (id, title, order) => ({
  id,
  title,
  description: null,
  type: 'info',
  imageUrl: null,
  imageKey: null,
  linkUrl: null,
  ctaLabel: null,
  dismissPolicy: 'session',
  profiles: ['trainer'],
  planTiers: [],
  startDate: null,
  endDate: null,
  isActive: true,
  order,
  status: 'active',
});

const bannerA = buildBanner('a', 'Desconto no plano anual', 0);
const bannerB = buildBanner('b', 'Manutenção no domingo', 1);
const bannerC = buildBanner('c', 'Novo relatório', 2);
const banners = [bannerA, bannerB, bannerC];

// Every "Mover … para cima/baixo" button on the page.
const moveButtons = () => screen.getAllByRole('button', { name: /^Mover .+ para (cima|baixo)$/ });

// The move button of a banner in a direction ("cima" | "baixo").
const moveButton = (banner, direction) => screen.getByRole('button', { name: `Mover ${banner.title} para ${direction}` });

// Makes the next PATCH /admin/banners/reorder hang until the returned resolve/reject is called.
const deferReorder = () => {
  const control = {};
  api.patch.mockImplementation((url) => {
    if (url !== REORDER_URL) return Promise.resolve({ data: {} });
    return new Promise((resolve, reject) => {
      control.resolve = resolve;
      control.reject = reject;
    });
  });
  return control;
};

// Renders the page and waits for the first row.
const renderLoaded = async () => {
  renderWithRouter(<BannersList />, { route: '/manager/banners' });
  await screen.findByText(bannerA.title);
};

describe('BannersList — reorder while a PATCH is pending', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: mockShowToast });
    api.get.mockImplementation((url) =>
      url === LIST_URL ? Promise.resolve({ data: { items: banners } }) : Promise.resolve({ data: {} })
    );
  });

  it('disables every move button while the reorder PATCH is pending', async () => {
    const user = userEvent.setup();
    deferReorder();
    await renderLoaded();

    await user.click(moveButton(bannerA, 'baixo'));

    expect(api.patch).toHaveBeenCalledWith(REORDER_URL, { ids: ['b', 'a', 'c'] });
    const buttons = moveButtons();
    expect(buttons).toHaveLength(6);
    buttons.forEach((button) => expect(button).toBeDisabled());
  });

  it('sends no second PATCH when a move is clicked while one is pending', async () => {
    const user = userEvent.setup();
    deferReorder();
    await renderLoaded();

    await user.click(moveButton(bannerA, 'baixo'));
    await user.click(moveButton(bannerC, 'cima'));

    expect(api.patch).toHaveBeenCalledTimes(1);
  });

  it('re-enables the move buttons (except at the ends) once the PATCH resolves', async () => {
    const user = userEvent.setup();
    const reorder = deferReorder();
    await renderLoaded();

    await user.click(moveButton(bannerA, 'baixo'));
    await waitFor(() => expect(moveButton(bannerC, 'cima')).toBeDisabled());
    reorder.resolve({ data: { items: [bannerB, bannerA, bannerC] } });

    await waitFor(() => expect(moveButton(bannerA, 'cima')).toBeEnabled());
    expect(moveButton(bannerB, 'cima')).toBeDisabled();
    expect(moveButton(bannerB, 'baixo')).toBeEnabled();
    expect(moveButton(bannerA, 'baixo')).toBeEnabled();
    expect(moveButton(bannerC, 'cima')).toBeEnabled();
    expect(moveButton(bannerC, 'baixo')).toBeDisabled();
  });

  it('re-enables the move buttons once the PATCH rejects', async () => {
    const user = userEvent.setup();
    const reorder = deferReorder();
    await renderLoaded();

    await user.click(moveButton(bannerA, 'baixo'));
    await waitFor(() => expect(moveButton(bannerB, 'baixo')).toBeDisabled());
    reorder.reject({ userMessage: 'Ordem desatualizada.', response: { status: 400 } });

    await waitFor(() => expect(mockShowToast).toHaveBeenCalledWith('Ordem desatualizada.', 'error'));
    await waitFor(() => expect(moveButton(bannerA, 'baixo')).toBeEnabled());
    expect(moveButton(bannerA, 'cima')).toBeDisabled();
    expect(moveButton(bannerB, 'cima')).toBeEnabled();
    expect(moveButton(bannerB, 'baixo')).toBeEnabled();
    expect(moveButton(bannerC, 'cima')).toBeEnabled();
    expect(moveButton(bannerC, 'baixo')).toBeDisabled();
  });

  it('allows a second reorder after the first one settles', async () => {
    const user = userEvent.setup();
    const reorder = deferReorder();
    await renderLoaded();

    await user.click(moveButton(bannerA, 'baixo'));
    reorder.resolve({ data: { items: [bannerB, bannerA, bannerC] } });
    await waitFor(() => expect(moveButton(bannerC, 'cima')).toBeEnabled());

    api.patch.mockResolvedValue({ data: { items: [bannerB, bannerC, bannerA] } });
    await user.click(moveButton(bannerC, 'cima'));

    expect(api.patch).toHaveBeenCalledTimes(2);
    expect(api.patch).toHaveBeenLastCalledWith(REORDER_URL, { ids: ['b', 'c', 'a'] });
  });
});
