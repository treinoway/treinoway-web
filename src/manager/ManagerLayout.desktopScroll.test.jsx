import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, waitFor, within, renderWithRouter } from '../test/test-utils';
import api from '../api/axios';
import ManagerLayout from './ManagerLayout';

vi.mock('../api/axios', () => ({
  default: { get: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

// Stubs matchMedia so min-width queries at or below `width` match.
const stubViewport = (width) => {
  vi.stubGlobal('matchMedia', vi.fn((query) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1]);
    return {
      matches: Number.isFinite(min) ? width >= min : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    };
  }));
};

// Renders the manager shell at `route`.
const renderLayout = (route) =>
  renderWithRouter(
    <ManagerLayout>
      <span>Conteúdo</span>
    </ManagerLayout>,
    { route },
  );

// Returns the side-nav link whose accessible name starts with `label`.
const navLink = (label) =>
  within(screen.getByRole('navigation')).getByRole('link', { name: new RegExp(`^${label}`) });

let scrollIntoView;

beforeEach(() => {
  // why: jsdom has no scrollIntoView; a spy on the prototype records `this` per call.
  scrollIntoView = vi.fn();
  Element.prototype.scrollIntoView = scrollIntoView;
  api.get.mockReset();
  api.get.mockResolvedValue({ data: { pendingInvites: 0, newFeedbacks: 0 } });
});

afterEach(() => {
  delete Element.prototype.scrollIntoView;
  vi.unstubAllGlobals();
});

describe('ManagerLayout — desktop side nav', () => {
  it('does not scroll the active link into view at 1024px and above', async () => {
    stubViewport(1280);
    renderLayout('/manager/banners');

    expect(navLink('Banners')).toHaveAttribute('aria-current', 'page');
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('does not scroll at exactly 1024px', async () => {
    stubViewport(1024);
    renderLayout('/manager/sessions/s-1');

    expect(navLink('Usuários')).toHaveAttribute('aria-current', 'page');
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});

describe('ManagerLayout — mobile nav strip at 375px', () => {
  it('scrolls only the active link, once, centred horizontally without vertical jump', async () => {
    stubViewport(375);
    renderLayout('/manager/banners');
    const active = navLink('Banners');

    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'center' });
    expect(scrollIntoView.mock.contexts[0]).toBe(active);
  });

  it('does not scroll inactive links', async () => {
    stubViewport(375);
    renderLayout('/manager/invites');
    const inactive = within(screen.getByRole('navigation'))
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') !== 'page');

    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
    expect(inactive).toHaveLength(7);
    inactive.forEach((link) => expect(scrollIntoView.mock.contexts).not.toContain(link));
    expect(scrollIntoView.mock.contexts[0]).toBe(navLink('Convites'));
  });
});
