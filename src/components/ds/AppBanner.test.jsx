import { describe, it, expect, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { render, screen } from '../../test/test-utils';
import AppBanner from './AppBanner';

const TYPES = ['info', 'warning', 'danger', 'promo', 'feature'];

const ICON_CLASS_BY_TYPE = [
  ['feature', 'lucide-sparkles'],
  ['info', 'lucide-info'],
  ['warning', 'lucide-triangle-alert'],
  ['danger', 'lucide-circle-alert'],
  ['promo', 'lucide-gift'],
];

const CTA_VARIANT_BY_TYPE = [
  ['feature', 'btn--primary'],
  ['info', 'btn--secondary'],
  ['warning', 'btn--secondary'],
  ['danger', 'btn--danger'],
  ['promo', 'btn--secondary'],
];

const CTA_VARIANTS = ['btn--primary', 'btn--secondary', 'btn--danger', 'btn--ghost'];

const BASE = {
  type: 'info',
  title: 'Nova área de avaliações',
  description: 'Acompanhe a evolução dos seus alunos em um só lugar.',
};

// Renders the banner at "/" with a probe route to observe in-app navigation.
const renderBanner = (props = {}) =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<AppBanner {...BASE} {...props} />} />
        <Route path="/trainer/students" element={<p>Página de alunos</p>} />
      </Routes>
    </MemoryRouter>
  );

// Root element of the rendered banner (DS class required by the design-system gate).
const bannerRoot = (title = BASE.title) => screen.getByText(title).closest('.ds-app-banner');

// Decorative icon tile of the rendered banner (DS class required by the design-system gate).
const iconTile = () => bannerRoot().querySelector('.ds-app-banner__icon');

describe('AppBanner', () => {
  it('renders the title and the description', () => {
    renderBanner();

    expect(screen.getByText(BASE.title)).toBeInTheDocument();
    expect(screen.getByText(BASE.description)).toBeInTheDocument();
  });

  it.each(TYPES)('applies the ds-app-banner--%s modifier for the type', (type) => {
    renderBanner({ type });

    const appBanner = bannerRoot();
    expect(appBanner).not.toBeNull();
    expect(appBanner).toHaveClass('ds-app-banner', `ds-app-banner--${type}`);
  });

  it('shows a "Novo" Badge only for the feature type', () => {
    renderBanner({ type: 'feature' });

    const badge = screen.getByText('Novo');
    expect(badge).toHaveClass('badge');
    expect(bannerRoot()).toContainElement(badge);
  });

  it('places the "Novo" Badge in the same heading row as the title', () => {
    renderBanner({ type: 'feature' });

    const badge = screen.getByText('Novo');
    const title = screen.getByRole('heading', { name: BASE.title });
    expect(badge.parentElement).toBe(title.parentElement);
    expect(title.parentElement).toHaveClass('ds-app-banner__heading');
    expect(bannerRoot()).toContainElement(title.parentElement);
  });

  it.each(['info', 'warning', 'danger', 'promo'])('shows no "Novo" badge for the %s type', (type) => {
    renderBanner({ type });

    expect(screen.queryByText('Novo')).not.toBeInTheDocument();
  });

  it('renders the image when imageUrl is given', () => {
    const { container } = renderBanner({ imageUrl: 'https://cdn.example/banners/a.png' });

    const image = container.querySelector('img');
    expect(image).not.toBeNull();
    expect(image).toHaveAttribute('src', 'https://cdn.example/banners/a.png');
  });

  it('renders no image without imageUrl', () => {
    const { container } = renderBanner();

    expect(container.querySelector('img')).toBeNull();
  });

  it.each(TYPES)('renders a decorative icon tile with an aria-hidden svg on the %s type without imageUrl', (type) => {
    renderBanner({ type });

    const tile = iconTile();
    expect(tile).not.toBeNull();
    const svg = tile.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
  });

  it.each(ICON_CLASS_BY_TYPE)('uses a fixed icon per type: %s shows %s', (type, iconClass) => {
    renderBanner({ type });

    const tile = iconTile();
    expect(tile).not.toBeNull();
    const svg = tile.querySelector('svg');
    expect(svg).toHaveClass('lucide', iconClass);
    ICON_CLASS_BY_TYPE
      .filter(([, otherClass]) => otherClass !== iconClass)
      .forEach(([, otherClass]) => expect(svg).not.toHaveClass(otherClass));
  });

  it('keeps the icon tile out of the accessibility tree', () => {
    renderBanner({ type: 'feature' });

    const tile = iconTile();
    expect(tile).not.toBeNull();
    expect(tile).not.toHaveAttribute('role');
    expect(tile).not.toHaveAttribute('aria-label');
    expect(tile.textContent).toBe('');
    expect(screen.queryAllByRole('img')).toHaveLength(0);
  });

  it('renders the image instead of the icon tile when imageUrl is given', () => {
    renderBanner({ type: 'warning', imageUrl: 'https://cdn.example/banners/a.png' });

    const image = bannerRoot().querySelector('img');
    expect(image).toHaveAttribute('src', 'https://cdn.example/banners/a.png');
    expect(iconTile()).toBeNull();
    expect(bannerRoot().querySelector('svg.lucide-triangle-alert')).toBeNull();
  });

  it('renders no CTA when there is no link', () => {
    renderBanner({ ctaLabel: 'Ver agora' });

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it.each(CTA_VARIANT_BY_TYPE)('styles the in-app CTA of the %s type as btn %s', (type, variant) => {
    renderBanner({ type, linkUrl: '/trainer/students', ctaLabel: 'Ver alunos' });

    const cta = screen.getByRole('link', { name: 'Ver alunos' });
    expect(cta).toHaveClass('btn', variant);
    CTA_VARIANTS
      .filter((otherVariant) => otherVariant !== variant)
      .forEach((otherVariant) => expect(cta).not.toHaveClass(otherVariant));
  });

  it.each(CTA_VARIANT_BY_TYPE)('styles the external CTA of the %s type as btn %s', (type, variant) => {
    renderBanner({ type, linkUrl: 'https://teufit.com.br/novidades', ctaLabel: 'Saiba mais' });

    const cta = screen.getByRole('link', { name: 'Saiba mais' });
    expect(cta).toHaveClass('btn', variant);
    expect(cta).not.toHaveClass('btn--ghost');
  });

  it('navigates in-app for a link starting with "/"', async () => {
    const user = userEvent.setup();
    renderBanner({ linkUrl: '/trainer/students', ctaLabel: 'Ver alunos' });

    const cta = screen.getByRole('link', { name: 'Ver alunos' });
    expect(cta).toHaveAttribute('href', '/trainer/students');
    expect(cta).not.toHaveAttribute('target');

    await user.click(cta);

    expect(await screen.findByText('Página de alunos')).toBeInTheDocument();
  });

  it('opens an https:// link in a new tab with rel="noopener noreferrer"', () => {
    renderBanner({ linkUrl: 'https://teufit.com.br/novidades', ctaLabel: 'Saiba mais' });

    const cta = screen.getByRole('link', { name: 'Saiba mais' });
    expect(cta).toHaveAttribute('href', 'https://teufit.com.br/novidades');
    expect(cta).toHaveAttribute('target', '_blank');
    expect(cta).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('renders the close icon-button only when onDismiss is given and calls it on click', async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    renderBanner({ onDismiss });

    const close = screen.getByRole('button', { name: 'Fechar aviso' });
    expect(close).toHaveClass('icon-button');

    await user.click(close);

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('renders no close button without onDismiss', () => {
    renderBanner();

    expect(screen.queryByRole('button', { name: 'Fechar aviso' })).not.toBeInTheDocument();
  });
});
