import { vi, describe, it, expect, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { Users, Wallet } from 'lucide-react';
import { renderWithRouter, screen, within } from '../test/test-utils';
import ProfileMenuSheet from './ProfileMenuSheet';

const ENTRIES = [
  { path: '/trainer/students', label: 'Alunos', Icon: Users, active: true },
  { path: '/trainer/finance', label: 'Financeiro', Icon: Wallet, ariaLabel: 'Financeiro, 3 cobranças pendentes', badge: '3' },
];

// Renders the sheet with spied handlers and returns them.
const renderSheet = (props = {}) => {
  const handlers = { onNavigate: vi.fn(), onLogout: vi.fn(), onClose: vi.fn() };
  const view = renderWithRouter(
    <ProfileMenuSheet title="Ana Souza" subtitle="ana@teufit.com" entries={ENTRIES} {...handlers} {...props} />,
  );
  return { ...view, ...handlers };
};

describe('ProfileMenuSheet', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders a DS Drawer dialog titled with the given title and subtitle', () => {
    const { container } = renderSheet();

    const dialog = screen.getByRole('dialog', { name: 'Ana Souza' });
    expect(dialog).toHaveClass('ds-drawer');
    expect(within(dialog).getByText('ana@teufit.com')).toBeInTheDocument();
    expect(container.querySelector('.ds-drawer-overlay')).toBeInTheDocument();
  });

  it('omits the subtitle when none is given', () => {
    renderSheet({ subtitle: undefined });

    expect(screen.queryByText('ana@teufit.com')).not.toBeInTheDocument();
  });

  it('renders each entry as a link to its path inside the profile navigation', () => {
    renderSheet();

    const nav = screen.getByRole('navigation', { name: 'Menu do perfil' });
    expect(within(nav).getByRole('link', { name: 'Alunos' })).toHaveAttribute('href', '/trainer/students');
    expect(within(nav).getByRole('link', { name: 'Financeiro, 3 cobranças pendentes' })).toHaveAttribute('href', '/trainer/finance');
  });

  it('marks the active entry as the current page', () => {
    renderSheet();

    expect(screen.getByRole('link', { name: 'Alunos' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Financeiro, 3 cobranças pendentes' })).not.toHaveAttribute('aria-current');
  });

  it('shows the count as a DS Badge only on entries that have one', () => {
    renderSheet();

    const financeLink = screen.getByRole('link', { name: 'Financeiro, 3 cobranças pendentes' });
    const badge = within(financeLink).getByText('3');
    expect(badge).toHaveClass('badge', 'badge--tag', 'badge--error');
    expect(screen.getByRole('link', { name: 'Alunos' }).querySelector('.badge')).toBeNull();
  });

  it('calls onNavigate when an entry is chosen', async () => {
    const user = userEvent.setup();
    const { onNavigate, onClose } = renderSheet();

    await user.click(screen.getByRole('link', { name: 'Alunos' }));

    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('calls onLogout when Sair is clicked', async () => {
    const user = userEvent.setup();
    const { onLogout } = renderSheet();

    await user.click(screen.getByRole('button', { name: 'Sair' }));

    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when Fechar is clicked', async () => {
    const user = userEvent.setup();
    const { onClose, onLogout } = renderSheet();

    await user.click(screen.getByRole('button', { name: 'Fechar' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onLogout).not.toHaveBeenCalled();
  });

  it('calls onClose when Escape is pressed', async () => {
    const user = userEvent.setup();
    const { onClose } = renderSheet();

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
