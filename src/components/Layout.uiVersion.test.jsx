import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { renderWithRouter, screen, within } from '../test/test-utils';
import { cascadedStyle, viewportOf } from '../test/responsive/cascade';
import { UiVersionProvider } from '../contexts/UiVersionContext';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/axios';
import Layout from './Layout';

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../contexts/AiChatContext', () => ({ useAiChat: () => ({ loading: false, hasNewResponse: false }) }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

// why: matching index.css selectors is slow while the full suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

const USE_NEXT = 'Testar nova interface';
const USE_CLASSIC = 'Voltar à interface antiga';
const DESKTOP = viewportOf(1280);
// Logout spy of the mocked session.
const logout = vi.fn();

// Page content with form state and the current route.
const Page = () => (
  <>
    <input aria-label="Nome do treino" />
    <output aria-label="Rota">{useLocation().pathname}</output>
  </>
);

// Renders the shell with the provider, as App does.
const renderLayout = () => renderWithRouter(
  <UiVersionProvider><Layout><Page /></Layout></UiVersionProvider>,
  { route: '/trainer/students' },
);

// Queries of the desktop sidebar.
const sidebar = () => within(screen.getByRole('complementary'));

// Opens the mobile Perfil sheet and returns its queries.
const openProfileSheet = async (user) => {
  await user.click(screen.getByRole('button', { name: 'Perfil' }));
  return within(screen.getByRole('dialog'));
};

// Names of the links in a region, in order.
const linkNames = (region) => region.getAllByRole('link').map((link) => link.getAttribute('aria-label') ?? link.textContent);

// Asserts that `button` comes right before the logout button among the region's buttons.
const expectDirectlyAbove = (region, button, logoutButton) => {
  const buttons = region.getAllByRole('button');
  expect(buttons.indexOf(button)).toBe(buttons.indexOf(logoutButton) - 1);
};

// True when index.css hides the element or an ancestor up to `boundary` from sight.
const isVisuallyHidden = (element, boundary) => {
  for (let node = element; node && node !== boundary; node = node.parentElement) {
    const style = cascadedStyle(node, DESKTOP);
    if (style.display === 'none' || style.opacity === '0' || style.clip || style['clip-path']) return true;
  }
  return false;
};

describe('Layout: UI version switch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    document.documentElement.removeAttribute('data-ui');
    useAuth.mockReturnValue({
      user: { id: 1, firstName: 'Ana', lastName: 'Lima', email: 'ana@example.com' },
      logout,
      hasRole: (role) => role === 'TRAINER',
    });
    api.get.mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-ui');
  });

  it('shows the button in the sidebar directly above Sair, in classic by default', () => {
    renderLayout();

    const button = sidebar().getByRole('button', { name: USE_NEXT });
    expectDirectlyAbove(sidebar(), button, sidebar().getByRole('button', { name: 'Sair da conta' }));
    expect(document.documentElement).not.toHaveAttribute('data-ui');
  });

  it('switches from the sidebar keeping the menu, the route and the typed text', async () => {
    const user = userEvent.setup();
    renderLayout();
    const classicLinks = linkNames(sidebar());
    await user.type(screen.getByLabelText('Nome do treino'), 'Treino A');

    await user.click(sidebar().getByRole('button', { name: USE_NEXT }));

    expect(document.documentElement).toHaveAttribute('data-ui', 'next');
    expect(localStorage.getItem('treinoway:uiVersion')).toBe('next');
    expect(linkNames(sidebar())).toEqual(classicLinks);
    expect(screen.getByLabelText('Nome do treino')).toHaveValue('Treino A');
    expect(screen.getByLabelText('Rota')).toHaveTextContent('/trainer/students');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(sidebar().getByRole('button', { name: USE_CLASSIC }));

    expect(document.documentElement).not.toHaveAttribute('data-ui');
    expect(sidebar().getByRole('button', { name: USE_NEXT })).toBeInTheDocument();
  });

  it('collapses to the icon only, keeps the accessible name and still switches', async () => {
    const user = userEvent.setup();
    renderLayout();
    await user.click(sidebar().getAllByRole('button', { name: 'Recolher menu lateral' })[0]);
    expect(sidebar().getByRole('button', { name: 'Expandir menu lateral' })).toBeInTheDocument();

    const button = sidebar().getByRole('button', { name: USE_NEXT });
    const label = within(button).queryByText(USE_NEXT);
    const icon = button.querySelector('svg');
    if (label) {
      expect(isVisuallyHidden(label, button)).toBe(true);
      label.style.display = cascadedStyle(label, DESKTOP).display ?? '';
    }
    expect(button).toHaveAccessibleName(USE_NEXT);
    expect(isVisuallyHidden(icon, button.parentElement)).toBe(false);

    await user.click(button);

    expect(sidebar().getByRole('button', { name: USE_CLASSIC })).toBeInTheDocument();
    expect(sidebar().getByRole('button', { name: 'Expandir menu lateral' })).toBeInTheDocument();
  });

  it('switches from the mobile Perfil sheet, which stays open with the same entries', async () => {
    const user = userEvent.setup();
    renderLayout();
    const sheet = await openProfileSheet(user);
    const classicLinks = linkNames(sheet);
    const button = sheet.getByRole('button', { name: USE_NEXT });
    expect(button).toHaveClass('nav-item');
    expectDirectlyAbove(sheet, button, sheet.getByRole('button', { name: 'Sair' }));

    await user.click(button);

    expect(document.documentElement).toHaveAttribute('data-ui', 'next');
    expect(localStorage.getItem('treinoway:uiVersion')).toBe('next');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(linkNames(sheet)).toEqual(classicLinks);

    await user.click(sheet.getByRole('button', { name: USE_CLASSIC }));

    expect(document.documentElement).not.toHaveAttribute('data-ui');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(logout).not.toHaveBeenCalled();
  });

  it('keeps the choice after logging out', async () => {
    const user = userEvent.setup();
    renderLayout();
    await user.click(sidebar().getByRole('button', { name: USE_NEXT }));

    await user.click(sidebar().getByRole('button', { name: 'Sair da conta' }));

    expect(logout).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('treinoway:uiVersion')).toBe('next');
    expect(document.documentElement).toHaveAttribute('data-ui', 'next');
  });
});
