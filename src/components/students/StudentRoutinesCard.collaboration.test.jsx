import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '../../test/test-utils';
import StudentRoutinesCard from './StudentRoutinesCard';

const PROTOCOL = { id: 'p1', name: 'Protocolo 03', status: 'active', startDate: '2026-08-06', expirationDate: '2026-10-13' };

// Renders the card with `protocols`, with or without `onCreate`.
const renderCard = ({ protocols = [PROTOCOL], onCreate } = {}) => render(
  <StudentRoutinesCard protocols={protocols} loading={false} onOpen={vi.fn()} onCreate={onCreate} onViewAll={vi.fn()} />,
);

describe('StudentRoutinesCard without onCreate (view-only collaborator)', () => {
  it('offers no "Nova rotina" in the header, keeping the routines and "Ver todas"', () => {
    renderCard();

    expect(screen.queryByRole('button', { name: 'Nova rotina' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abrir rotina Protocolo 03' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver todas as rotinas' })).toBeInTheDocument();
  });

  it('shows the empty state without "Nova rotina"', () => {
    renderCard({ protocols: [] });

    expect(screen.getByText('Sem rotinas ainda')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nova rotina' })).not.toBeInTheDocument();
  });

  it('keeps "Nova rotina" when onCreate is given', () => {
    renderCard({ onCreate: vi.fn() });

    expect(screen.getByRole('button', { name: 'Nova rotina' })).toBeInTheDocument();
  });
});
