import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { render, screen, within } from '../../test/test-utils';
import BannerFormDrawer from './BannerFormDrawer';

const DRAWER_ROUTE = '/manager/banners';

// Shows the current pathname so a test can tell whether the router navigated.
const LocationProbe = () => {
  const location = useLocation();
  return <output aria-label="Rota atual">{location.pathname}</output>;
};

// Renders the drawer at /manager/banners, with a /students page to detect navigation.
const renderDrawer = () => {
  const handlers = { onClose: vi.fn(), onSubmit: vi.fn().mockResolvedValue(undefined) };
  render(
    <MemoryRouter initialEntries={[DRAWER_ROUTE]}>
      <LocationProbe />
      <Routes>
        <Route path={DRAWER_ROUTE} element={<BannerFormDrawer banner={null} {...handlers} />} />
        <Route path="/students" element={<h1>Página de alunos</h1>} />
      </Routes>
    </MemoryRouter>,
  );
  return handlers;
};

// The live preview region of the drawer.
const previewRegion = () => screen.getByRole('region', { name: 'Pré-visualização' });

// Fills the link and CTA fields so the preview renders its call to action.
const fillCta = async (user, link, label) => {
  await user.type(screen.getByLabelText('Link'), link);
  await user.type(screen.getByLabelText('Texto do botão'), label);
};

// Whether keyboard users cannot reach the element: tabindex="-1" or inside an `inert` subtree.
const isOutOfTabOrder = (element) =>
  element.getAttribute('tabindex') === '-1' || element.closest('[inert]') !== null;

const clickEvents = [];

// Records every click seen by the document (capture phase), to inspect defaultPrevented afterwards.
const recordClick = (event) => clickEvents.push(event);

describe('BannerFormDrawer — inert live preview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn(() => 'blob:local-preview');
    URL.revokeObjectURL = vi.fn();
    clickEvents.length = 0;
    document.addEventListener('click', recordClick, true);
  });

  afterEach(() => {
    document.removeEventListener('click', recordClick, true);
  });

  it('does not navigate when the in-app CTA of the preview is clicked', async () => {
    const user = userEvent.setup();
    renderDrawer();
    await fillCta(user, '/students', 'Ver alunos');

    await user.click(within(previewRegion()).getByRole('link', { name: 'Ver alunos' }));

    expect(screen.getByRole('status', { name: 'Rota atual' })).toHaveTextContent(DRAWER_ROUTE);
    expect(screen.queryByRole('heading', { name: 'Página de alunos' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Novo banner' })).toBeInTheDocument();
    expect(screen.getByLabelText('Link')).toHaveValue('/students');
    expect(screen.getByLabelText('Texto do botão')).toHaveValue('Ver alunos');
  });

  it('blocks the default action of the external CTA of the preview', async () => {
    const user = userEvent.setup();
    renderDrawer();
    await fillCta(user, 'https://teufit.com.br', 'Saiba mais');

    const cta = within(previewRegion()).getByRole('link', { name: 'Saiba mais' });
    await user.click(cta);

    const ctaClicks = clickEvents.filter((event) => cta.contains(event.target));
    expect(ctaClicks.length).toBeGreaterThan(0);
    expect(ctaClicks.every((event) => event.defaultPrevented)).toBe(true);
  });

  it('keeps the preview CTA and close button out of the keyboard tab order', async () => {
    const user = userEvent.setup();
    renderDrawer();
    await fillCta(user, '/students', 'Ver alunos');
    await user.click(screen.getByRole('tab', { name: 'Sempre' }));

    const preview = previewRegion();
    const cta = within(preview).getByRole('link', { name: 'Ver alunos' });
    const close = within(preview).getByRole('button', { name: 'Fechar aviso' });

    expect(isOutOfTabOrder(cta)).toBe(true);
    expect(isOutOfTabOrder(close)).toBe(true);
  });

  it('keeps the real form controls reachable by keyboard', async () => {
    renderDrawer();

    expect(isOutOfTabOrder(screen.getByLabelText('Título'))).toBe(false);
    expect(isOutOfTabOrder(screen.getByRole('button', { name: 'Salvar' }))).toBe(false);
    expect(isOutOfTabOrder(screen.getByRole('button', { name: 'Cancelar' }))).toBe(false);
  });
});
