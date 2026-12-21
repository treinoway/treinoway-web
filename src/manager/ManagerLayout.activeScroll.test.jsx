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

let scrollCalls;

beforeEach(() => {
  scrollCalls = [];
  // why: jsdom has no scrollIntoView; record the element and options of each call.
  Element.prototype.scrollIntoView = vi.fn(function recordScroll(options) {
    scrollCalls.push({ element: this, options });
  });
  api.get.mockResolvedValue({ data: { pendingInvites: 0, newFeedbacks: 0 } });
  stubViewport(375);
});

afterEach(() => {
  delete Element.prototype.scrollIntoView;
  vi.unstubAllGlobals();
});

describe('ManagerLayout — mobile nav strip', () => {
  it('scrolls the active section into view without jumping the page vertically', async () => {
    renderLayout('/manager/banners');
    const active = within(screen.getByRole('navigation')).getByRole('link', { name: /^Banners/ });

    await waitFor(() => expect(scrollCalls.some(({ element }) => element === active || element.contains(active))).toBe(true));
    const call = scrollCalls.find(({ element }) => element === active || element.contains(active));
    expect(call.options).toEqual(expect.objectContaining({ block: 'nearest' }));
  });

  it('scrolls a nested route to its section (session detail lives under Usuários)', async () => {
    renderLayout('/manager/sessions/s-1');
    const active = within(screen.getByRole('navigation')).getByRole('link', { name: /^Usuários/ });

    await waitFor(() => expect(scrollCalls.some(({ element }) => element === active || element.contains(active))).toBe(true));
  });
});
