import userEvent from '@testing-library/user-event';
import { render, screen } from '../../test/test-utils';
import PlanFormSheet from './PlanFormSheet';
import { useAuth } from '../../contexts/AuthContext';
import { DUAL_ROLE, NUTRITIONIST_ONLY, authAs, makePlan } from '../../test/financeFixtures';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));

const SERVICE_CHOICES = ['Treino', 'Nutrição', 'Ambos'];
const TRAINER_BILLING_DAY_BANNER = 'Alunos que já estão no plano mantêm o dia de vencimento atual.';
const PLAN = makePlan({ activeSubscriptionCount: 4, billingDay: 10 });

// Acts inside a collaboration that grants finance edit.
const actWithFinanceEdit = () => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ students: 'view', finance: 'edit' }) })));
};

// Opens the form (new plan when `plan` is null) and returns the submit spy and a user.
const setup = (plan = null) => {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  render(<PlanFormSheet plan={plan} onClose={vi.fn()} onSubmit={onSubmit} />);
  return { onSubmit, user: userEvent.setup() };
};

// Fills the required fields of a new plan.
const fillRequired = async (user) => {
  await user.type(screen.getByLabelText('Nome'), 'Consultoria Mensal');
  await user.type(screen.getByLabelText('Valor por cobrança (R$)'), '99,90');
};

// Changes the price of the plan being edited so the price banner shows, and returns the banner.
const changePrice = async (user) => {
  const price = screen.getByLabelText('Valor por cobrança (R$)');
  await user.clear(price);
  await user.type(price, '120');
  return screen.getByText(/O novo valor vale só para novas assinaturas/);
};

// Changes the billing day of the plan being edited so the billing-day banner shows.
const changeBillingDay = async (user) => {
  const field = screen.getByLabelText('Dia de vencimento');
  await user.clear(field);
  await user.type(field, '5');
};

describe('PlanFormSheet — while acting the finance audience is the owner\'s trainer account', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('trainer + nutritionist collaborator: "Novo plano" shows no service-type choice and sends no serviceType', async () => {
    vi.mocked(useAuth).mockReturnValue(authAs(DUAL_ROLE));
    actWithFinanceEdit();
    const { onSubmit, user } = setup();

    expect(screen.getByRole('dialog', { name: 'Novo plano' })).toBeInTheDocument();
    expect(screen.queryByText('Tipo de plano')).not.toBeInTheDocument();
    SERVICE_CHOICES.forEach((name) => expect(screen.queryByRole('button', { name })).not.toBeInTheDocument());

    await fillRequired(user);
    await user.click(screen.getByRole('button', { name: 'Criar plano' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('serviceType');
  });

  it('trainer + nutritionist collaborator: editing a plan names the subscribers "alunos", not "clientes"', async () => {
    vi.mocked(useAuth).mockReturnValue(authAs(DUAL_ROLE));
    actWithFinanceEdit();
    const { user } = setup(PLAN);

    const banner = await changePrice(user);
    expect(banner).toHaveTextContent(/4 alunos com este plano continuam pagando/);
    expect(banner).not.toHaveTextContent(/cliente/);
    await changeBillingDay(user);
    expect(screen.getByText(TRAINER_BILLING_DAY_BANNER)).toBeInTheDocument();
  });

  it('nutritionist-only collaborator: editing a plan names the subscribers "alunos", not "pacientes"', async () => {
    vi.mocked(useAuth).mockReturnValue(authAs(NUTRITIONIST_ONLY));
    actWithFinanceEdit();
    const { user } = setup(PLAN);

    const banner = await changePrice(user);
    expect(banner).toHaveTextContent(/4 alunos com este plano continuam pagando/);
    expect(banner).not.toHaveTextContent(/paciente/);
    await changeBillingDay(user);
    expect(screen.getByText(TRAINER_BILLING_DAY_BANNER)).toBeInTheDocument();
  });

  it('own profile, trainer + nutritionist: keeps the service-type choice and the "clientes" wording', async () => {
    vi.mocked(useAuth).mockReturnValue(authAs(DUAL_ROLE));
    mockUseCollaboration.mockReturnValue(notActing());
    const { user } = setup(PLAN);

    SERVICE_CHOICES.forEach((name) => expect(screen.getByRole('button', { name })).toBeInTheDocument());
    const banner = await changePrice(user);
    expect(banner).toHaveTextContent(/4 clientes com este plano continuam pagando/);
  });

  it('own profile, nutritionist only: keeps the "pacientes" wording', async () => {
    vi.mocked(useAuth).mockReturnValue(authAs(NUTRITIONIST_ONLY));
    mockUseCollaboration.mockReturnValue(notActing());
    const { user } = setup(PLAN);

    const banner = await changePrice(user);
    expect(banner).toHaveTextContent(/4 pacientes com este plano continuam pagando/);
  });
});
