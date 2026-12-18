import { describe, it, expect, vi } from 'vitest';
import { Users } from 'lucide-react';
import { renderWithRouter, screen } from '../test/test-utils';
import ProfileMenuSheet from './ProfileMenuSheet';

const ENTRIES = [{ path: '/trainer/students', label: 'Alunos', Icon: Users }];

// Renders the sheet with `switcher` (or none).
const renderSheet = (switcher) => renderWithRouter(
  <ProfileMenuSheet title="Ana Souza" entries={ENTRIES} switcher={switcher} onNavigate={vi.fn()} onLogout={vi.fn()} onClose={vi.fn()} />,
);

describe('ProfileMenuSheet — profile switcher section', () => {
  it('shows the given switcher under a "Trocar perfil" heading, before "Sair"', () => {
    renderSheet(<button type="button">Meu perfil</button>);

    const section = screen.getByRole('region', { name: 'Trocar perfil' });
    expect(section).toContainElement(screen.getByRole('button', { name: 'Meu perfil' }));
    const logout = screen.getByRole('button', { name: 'Sair' });
    expect(section.compareDocumentPosition(logout) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('has no switcher section without a switcher', () => {
    renderSheet(undefined);

    expect(screen.queryByRole('heading', { name: 'Trocar perfil' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument();
  });
});
