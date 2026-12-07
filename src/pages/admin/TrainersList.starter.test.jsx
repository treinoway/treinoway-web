import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, waitFor, within } from '../../test/test-utils';
import { selectOption } from '../../test-utils/selectOption';
import TrainersList from './TrainersList';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const trainerAna = {
  trainerId: 'trainer-1',
  userId: 'user-1',
  firstName: 'Ana',
  lastName: 'Silva',
  email: 'ana@example.com',
  tier: 'FREE',
  subscriptionStatus: null,
  hasAsaasSubscription: false,
  activeStudents: 2,
  studentCap: 3,
};

const trainerDavi = {
  trainerId: 'trainer-4',
  userId: 'user-4',
  firstName: 'Davi',
  lastName: 'Moraes',
  email: 'davi@example.com',
  tier: 'STARTER',
  subscriptionStatus: 'ACTIVE',
  hasAsaasSubscription: true,
  activeStudents: 7,
  studentCap: 10,
};

// Finds a table row by the trainer name.
const getRow = (name) => screen.getByRole('row', { name: new RegExp(name, 'i') });

// Opens the change-plan dialog for a trainer and returns the dialog element.
const openChangeDialog = async (user, trainerName) => {
  await user.click(await screen.findByRole('button', { name: `Ações de ${trainerName}` }));
  await user.click(screen.getByRole('button', { name: 'Alterar plano' }));
  return screen.findByRole('dialog');
};

describe('TrainersList with the STARTER tier', () => {
  const showToast = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast });
    api.get.mockResolvedValue({ data: { items: [trainerAna, trainerDavi], total: 2, page: 1, pageSize: 20 } });
  });

  it('shows the plan badge of a STARTER trainer as "Starter"', async () => {
    renderWithRouter(<TrainersList />);

    await screen.findByText('Davi Moraes');
    expect(within(getRow('Davi Moraes')).getByText('Starter')).toHaveClass('badge');
    expect(within(getRow('Davi Moraes')).queryByText('STARTER')).not.toBeInTheDocument();
  });

  it('offers "Starter" between "Grátis" and "Pro" in the change-plan modal', async () => {
    const user = userEvent.setup();
    renderWithRouter(<TrainersList />);
    const dialog = await openChangeDialog(user, 'Ana Silva');

    await user.click(within(dialog).getByRole('combobox', { name: 'Novo plano' }));

    const options = [...document.querySelectorAll('[data-value]')];
    expect(options.map((option) => option.getAttribute('data-value'))).toEqual(['FREE', 'STARTER', 'PRO', 'PLATINUM', 'DIAMOND', 'BETA']);
    expect(document.querySelector('[data-value="STARTER"]')).toHaveTextContent('Starter');
  });

  it('changes a trainer to STARTER through the admin endpoint', async () => {
    const user = userEvent.setup();
    api.patch.mockResolvedValue({
      data: {
        trainerId: 'trainer-1',
        previousTier: 'FREE',
        tier: 'STARTER',
        changed: true,
        subscriptionStatus: 'ACTIVE',
        hasAsaasSubscription: false,
        activeStudents: 2,
        studentCap: 10,
      },
    });
    renderWithRouter(<TrainersList />);
    const dialog = await openChangeDialog(user, 'Ana Silva');

    await selectOption(user, within(dialog).getByRole('combobox', { name: 'Novo plano' }), 'STARTER');
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar alteração' }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/admin/trainers/trainer-1/platform-plan', { tier: 'STARTER' });
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(within(getRow('Ana Silva')).getByText('Starter')).toBeInTheDocument();
  });

  it('warns about a downgrade when a PRO trainer is moved to STARTER', async () => {
    const user = userEvent.setup();
    const trainerBruno = { ...trainerDavi, trainerId: 'trainer-2', firstName: 'Bruno', lastName: 'Reis', email: 'bruno@example.com', tier: 'PRO', hasAsaasSubscription: false, studentCap: 30 };
    api.get.mockResolvedValue({ data: { items: [trainerBruno], total: 1, page: 1, pageSize: 20 } });
    renderWithRouter(<TrainersList />);
    const dialog = await openChangeDialog(user, 'Bruno Reis');
    const downgradeWarning = 'Alunos acima do limite do novo plano serão bloqueados.';
    expect(within(dialog).queryByText(downgradeWarning)).not.toBeInTheDocument();

    await selectOption(user, within(dialog).getByRole('combobox', { name: 'Novo plano' }), 'STARTER');

    expect(await within(dialog).findByText(downgradeWarning)).toBeInTheDocument();
  });
});
