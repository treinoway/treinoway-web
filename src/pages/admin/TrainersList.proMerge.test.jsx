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

const DOWNGRADE_WARNING = 'Alunos acima do limite do novo plano serão bloqueados.';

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

const trainerLeo = {
  trainerId: 'trainer-9',
  userId: 'user-9',
  firstName: 'Leo',
  lastName: 'Platina',
  email: 'leo@example.com',
  tier: 'PLATINUM',
  subscriptionStatus: 'ACTIVE',
  hasAsaasSubscription: false,
  activeStudents: 40,
  studentCap: 50,
};

// Finds a table row by the trainer name.
const getRow = (name) => screen.getByRole('row', { name: new RegExp(name, 'i') });

// Opens the change-plan dialog for a trainer and returns the dialog element.
const openChangeDialog = async (user, trainerName) => {
  await user.click(await screen.findByRole('button', { name: `Ações de ${trainerName}` }));
  await user.click(screen.getByRole('button', { name: 'Alterar plano' }));
  return screen.findByRole('dialog');
};

// Opens the "Novo plano" dropdown of the dialog and returns its options.
const openPlanOptions = async (user, dialog) => {
  await user.click(within(dialog).getByRole('combobox', { name: 'Novo plano' }));
  return within(screen.getByRole('listbox')).getAllByRole('option');
};

describe('TrainersList after the Pro and Platinum merge', () => {
  const showToast = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast });
    api.get.mockResolvedValue({ data: { items: [trainerAna, trainerLeo], total: 2, page: 1, pageSize: 20 } });
  });

  it('offers Grátis, Starter, Pro, Diamond and Beta in the change-plan modal, in that order, and no Platinum', async () => {
    const user = userEvent.setup();
    renderWithRouter(<TrainersList />);
    const dialog = await openChangeDialog(user, 'Ana Silva');

    const options = await openPlanOptions(user, dialog);

    expect(options.map((option) => option.textContent.trim())).toEqual(['Grátis', 'Starter', 'Pro', 'Diamond', 'Beta']);
    expect(within(screen.getByRole('listbox')).queryByRole('option', { name: 'Platinum' })).not.toBeInTheDocument();
    expect(document.querySelector('[data-value="PLATINUM"]')).not.toBeInTheDocument();
  });

  it('still shows a legacy PLATINUM trainer with a "Platinum" plan Badge, never the raw tier', async () => {
    renderWithRouter(<TrainersList />);

    await screen.findByText('Leo Platina');
    expect(within(getRow('Leo Platina')).getByText('Platinum')).toHaveClass('badge');
    expect(within(getRow('Leo Platina')).queryByText('PLATINUM')).not.toBeInTheDocument();
  });

  it('does not warn about blocked students when a legacy PLATINUM trainer is moved to Pro', async () => {
    const user = userEvent.setup();
    renderWithRouter(<TrainersList />);
    const dialog = await openChangeDialog(user, 'Leo Platina');

    await selectOption(user, within(dialog).getByRole('combobox', { name: 'Novo plano' }), 'PRO');

    expect(within(dialog).queryByText(DOWNGRADE_WARNING)).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Confirmar alteração' })).toBeEnabled();
  });

  it('warns about blocked students when a legacy PLATINUM trainer is moved to Starter', async () => {
    const user = userEvent.setup();
    renderWithRouter(<TrainersList />);
    const dialog = await openChangeDialog(user, 'Leo Platina');

    await selectOption(user, within(dialog).getByRole('combobox', { name: 'Novo plano' }), 'STARTER');

    expect(await within(dialog).findByText(DOWNGRADE_WARNING)).toBeInTheDocument();
  });

  it('moves a legacy PLATINUM trainer to Pro through the admin endpoint and shows the "Pro" Badge', async () => {
    const user = userEvent.setup();
    api.patch.mockResolvedValue({
      data: {
        trainerId: 'trainer-9',
        previousTier: 'PLATINUM',
        tier: 'PRO',
        changed: true,
        subscriptionStatus: 'ACTIVE',
        hasAsaasSubscription: false,
        activeStudents: 40,
        studentCap: 50,
      },
    });
    renderWithRouter(<TrainersList />);
    const dialog = await openChangeDialog(user, 'Leo Platina');

    await selectOption(user, within(dialog).getByRole('combobox', { name: 'Novo plano' }), 'PRO');
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar alteração' }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/admin/trainers/trainer-9/platform-plan', { tier: 'PRO' });
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(within(getRow('Leo Platina')).getByText('Pro')).toHaveClass('badge');
    expect(within(getRow('Leo Platina')).queryByText('Platinum')).not.toBeInTheDocument();
    expect(within(getRow('Leo Platina')).getByText('40 / 50')).toBeInTheDocument();
  });
});
