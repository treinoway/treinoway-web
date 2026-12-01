import { describe, it, expect, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { render, screen } from '../../test/test-utils';
import AppBanner from './AppBanner';

const TYPES = ['info', 'warning', 'danger', 'promo', 'feature'];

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

  it('renders no CTA when there is no link', () => {
    renderBanner({ ctaLabel: 'Ver agora' });

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it.each(['info', 'warning', 'danger', 'feature'])('styles the CTA as btn--ghost on the %s type', (type) => {
    renderBanner({ type, linkUrl: '/trainer/students', ctaLabel: 'Ver alunos' });

    const cta = screen.getByRole('link', { name: 'Ver alunos' });
    expect(cta).toHaveClass('btn', 'btn--ghost');
    expect(cta).not.toHaveClass('btn--secondary');
  });

  it('styles the CTA as btn--secondary on the promo type', () => {
    renderBanner({ type: 'promo', linkUrl: '/trainer/students', ctaLabel: 'Ver planos' });

    const cta = screen.getByRole('link', { name: 'Ver planos' });
    expect(cta).toHaveClass('btn', 'btn--secondary');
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
