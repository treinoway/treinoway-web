import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '../../test/test-utils';
import PlansPanel from './PlansPanel';
import { useAuth } from '../../contexts/AuthContext';
import { TRAINER_ONLY, authAs, makePlan } from '../../test/financeFixtures';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));

const ACTIVE = makePlan({ id: 'plan-1', name: 'Consultoria Mensal' });
const ARCHIVED = makePlan({ id: 'plan-2', name: 'Plano Antigo', isArchived: true });

// Renders the Planos panel with `plans`, every callback mocked.
const renderPanel = ({ plans = [ACTIVE], readOnly } = {}) => {
  const handlers = { onRetry: vi.fn(), onCreate: vi.fn(), onEdit: vi.fn(), onArchiveToggle: vi.fn() };
  render(<PlansPanel plans={plans} loading={false} error={null} readOnly={readOnly} {...handlers} />);
  return handlers;
};

describe('PlansPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue(authAs(TRAINER_ONLY));
  });

  describe('readOnly (view-only collaborator)', () => {
    it('hides the menu of every active plan card, keeping the plans', () => {
      renderPanel({ readOnly: true });

      expect(screen.getByRole('heading', { level: 3, name: 'Consultoria Mensal' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Ações do plano/ })).not.toBeInTheDocument();
    });

    it('hides the menu of archived plan cards too', async () => {
      const user = userEvent.setup();
      renderPanel({ plans: [ACTIVE, ARCHIVED], readOnly: true });

      await user.click(screen.getByRole('button', { name: 'Ver arquivados (1)' }));

      expect(screen.getByRole('heading', { level: 3, name: 'Plano Antigo' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Ações do plano/ })).not.toBeInTheDocument();
    });

    it('shows the empty state without "Criar plano" when there is no plan', () => {
      renderPanel({ plans: [], readOnly: true });

      expect(screen.getByRole('heading', { name: 'Sem planos ainda' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Criar plano' })).not.toBeInTheDocument();
    });

    it('shows the empty state without "Criar plano" when every plan is archived', () => {
      renderPanel({ plans: [ARCHIVED], readOnly: true });

      expect(screen.getByRole('heading', { name: 'Sem planos ainda' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Criar plano' })).not.toBeInTheDocument();
    });
  });

  describe('editable (default)', () => {
    it('keeps the menu of each plan card with edit and archive', async () => {
      const user = userEvent.setup();
      const { onEdit, onArchiveToggle } = renderPanel();

      await user.click(screen.getByRole('button', { name: 'Ações do plano Consultoria Mensal' }));
      await user.click(screen.getByRole('button', { name: 'Editar plano' }));
      expect(onEdit).toHaveBeenCalledWith(ACTIVE);

      await user.click(screen.getByRole('button', { name: 'Ações do plano Consultoria Mensal' }));
      await user.click(screen.getByRole('button', { name: 'Arquivar plano' }));
      expect(onArchiveToggle).toHaveBeenCalledWith(ACTIVE);
    });

    it('offers "Criar plano" in the empty state', async () => {
      const user = userEvent.setup();
      const { onCreate } = renderPanel({ plans: [] });

      await user.click(screen.getByRole('button', { name: 'Criar plano' }));

      expect(onCreate).toHaveBeenCalledTimes(1);
    });
  });
});
