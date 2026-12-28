import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '../../test/test-utils';
import PlanCard from './PlanCard';
import { useAuth } from '../../contexts/AuthContext';
import { TRAINER_ONLY, authAs, makePlan } from '../../test/financeFixtures';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));

describe('PlanCard readOnly (view-only collaborator)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue(authAs(TRAINER_ONLY));
  });

  it('drops the row menu but keeps the name, subtitle and price', () => {
    render(<PlanCard plan={makePlan()} onEdit={vi.fn()} onArchiveToggle={vi.fn()} readOnly />);

    expect(screen.queryByRole('button', { name: 'Ações do plano Consultoria Mensal' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Consultoria Mensal' })).toBeInTheDocument();
    expect(screen.getByText('Mensal · 4 alunos')).toBeInTheDocument();
    expect(screen.getByText(/R\$\s?99,90/)).toBeInTheDocument();
  });

  it('keeps the archived badge on a read-only archived plan', () => {
    render(<PlanCard plan={makePlan({ isArchived: true })} onEdit={vi.fn()} onArchiveToggle={vi.fn()} readOnly />);

    expect(screen.queryByRole('button', { name: /^Ações do plano/ })).not.toBeInTheDocument();
    expect(screen.getByText('Mensal · Arquivado')).toBeInTheDocument();
  });

  it('shows the row menu when readOnly is false', () => {
    render(<PlanCard plan={makePlan()} onEdit={vi.fn()} onArchiveToggle={vi.fn()} readOnly={false} />);

    expect(screen.getByRole('button', { name: 'Ações do plano Consultoria Mensal' })).toBeInTheDocument();
  });
});
