import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { renderWithRouter, screen, waitFor, within } from '../../test/test-utils';
import Students from './Students';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { makeApiError, makeCatalog, RAW_SERVER_MESSAGE } from '../../test/platformPlanFixtures';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));

vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ isAdmin: false }) }));

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

vi.mock('../../hooks/useOnboardingStatus', () => ({ markOnboardingStepOptimistic: vi.fn() }));

const CATALOG_URL = '/trainer/platform-plan/catalog';
const CAP_MESSAGE = 'Você atingiu o limite de alunos do seu plano. Faça upgrade para adicionar mais alunos.';

const ROSTER = [
  { id: 'student-1', firstName: 'Aluno', lastName: 'Exemplo', email: 'aluno@example.com', billingStatus: 'ok' },
];

// Shows the current pathname so navigation can be asserted through the router.
const LocationProbe = () => {
  const location = useLocation();
  return <output aria-label="location">{location.pathname}</output>;
};

// The 403 the service answers when the trainer is at the student cap of the plan.
const capError = (cap) => makeApiError({
  status: 403,
  error: 'STUDENT_CAP_EXCEEDED',
  messageCode: 'platformPlan.studentCapExceeded',
  userMessage: CAP_MESSAGE,
  details: { current: cap, cap },
});

// Answers the roster and the catalog; `catalog` may be a rejection.
const routeApi = ({ students = ROSTER, catalog = Promise.resolve({ data: makeCatalog() }) } = {}) => {
  api.get.mockImplementation((url) => {
    if (url === '/trainer/students') return Promise.resolve({ data: students });
    if (url === CATALOG_URL) return catalog;
    return Promise.resolve({ data: [] });
  });
};

// Renders the page next to the location probe and waits for the roster.
const renderStudents = async () => {
  renderWithRouter(
    <>
      <Students />
      <LocationProbe />
    </>,
    { route: '/trainer/students' },
  );
  await screen.findByText('Aluno Exemplo');
};

// Fills the link modal with an e-mail and submits it.
const submitLinkForm = async (user, email = 'camila@example.com') => {
  await user.click(screen.getByRole('button', { name: /^vincular aluno$/i }));
  const dialog = screen.getByRole('dialog', { name: /vincular aluno/i });
  await user.type(within(dialog).getByLabelText('E-mail do aluno'), email);
  await user.click(within(dialog).getByRole('button', { name: 'Vincular' }));
};

describe('Students: student cap reached', () => {
  let showToast;

  beforeEach(() => {
    vi.clearAllMocks();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    routeApi();
    api.post.mockRejectedValue(capError(10));
  });

  it('opens an upgrade modal that names the next plan and its price, instead of the error toast', async () => {
    const user = userEvent.setup();
    await renderStudents();

    await submitLinkForm(user);

    const dialog = await screen.findByRole('dialog', { name: 'Você chegou a 10 alunos ativos' });
    expect(dialog).toHaveClass('ds-modal');
    expect(dialog).toHaveTextContent('Pro');
    expect(dialog).toHaveTextContent(/R\$ 79,90\s*por mês/);
    expect(dialog).toHaveTextContent('Até 50 alunos ativos');
    expect(api.get).toHaveBeenCalledWith(CATALOG_URL, expect.anything());
    expect(showToast).not.toHaveBeenCalledWith(expect.anything(), 'error');
  });

  it('replaces the link modal: only the upgrade dialog stays open', async () => {
    const user = userEvent.setup();
    await renderStudents();

    await submitLinkForm(user);
    await screen.findByRole('dialog', { name: 'Você chegou a 10 alunos ativos' });

    expect(screen.queryByRole('dialog', { name: /vincular aluno/i })).not.toBeInTheDocument();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });

  it.each([
    [3, 'Starter', /R\$ 19,90\s*por mês/],
    [10, 'Pro', /R\$ 79,90\s*por mês/],
    [30, 'Pro', /R\$ 79,90\s*por mês/],
    [50, 'Diamond', /R\$ 149,90\s*por mês/],
  ])('offers the first plan above a cap of %i: %s', async (cap, planName, price) => {
    const user = userEvent.setup();
    api.post.mockRejectedValue(capError(cap));
    await renderStudents();

    await submitLinkForm(user);

    const dialog = await screen.findByRole('dialog', { name: `Você chegou a ${cap} alunos ativos` });
    expect(dialog).toHaveTextContent(planName);
    expect(dialog).toHaveTextContent(price);
    expect(within(dialog).getByRole('button', { name: `Mudar para ${planName}` })).toBeInTheDocument();
  });

  it('shows the founder price of the catalog when it applies', async () => {
    const user = userEvent.setup();
    routeApi({ catalog: Promise.resolve({ data: makeCatalog({ founder: true }) }) });
    await renderStudents();

    await submitLinkForm(user);

    const dialog = await screen.findByRole('dialog', { name: 'Você chegou a 10 alunos ativos' });
    expect(dialog).toHaveTextContent(/R\$ 47,90\s*por mês/);
  });

  it('goes to /assinatura from the upgrade button', async () => {
    const user = userEvent.setup();
    await renderStudents();
    await submitLinkForm(user);
    const dialog = await screen.findByRole('dialog', { name: 'Você chegou a 10 alunos ativos' });

    await user.click(within(dialog).getByRole('button', { name: 'Mudar para Pro' }));

    expect(screen.getByLabelText('location')).toHaveTextContent('/assinatura');
  });

  it('closes from "Agora não" and stays on the students page', async () => {
    const user = userEvent.setup();
    await renderStudents();
    await submitLinkForm(user);
    const dialog = await screen.findByRole('dialog', { name: 'Você chegou a 10 alunos ativos' });

    await user.click(within(dialog).getByRole('button', { name: 'Agora não' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('location')).toHaveTextContent('/trainer/students');
    expect(screen.getByText('Aluno Exemplo')).toBeInTheDocument();
  });

  it('falls back to the error toast with error.userMessage when the catalog cannot be read', async () => {
    const user = userEvent.setup();
    const catalogFailure = Promise.reject(makeApiError({ status: 500, userMessage: 'Erro interno.' }));
    catalogFailure.catch(() => {});
    routeApi({ catalog: catalogFailure });
    await renderStudents();

    await submitLinkForm(user);

    await waitFor(() => expect(showToast).toHaveBeenCalledWith(CAP_MESSAGE, 'error'));
    expect(showToast).not.toHaveBeenCalledWith(RAW_SERVER_MESSAGE, 'error');
    expect(showToast).not.toHaveBeenCalledWith('Erro interno.', 'error');
    expect(screen.queryByRole('dialog', { name: /Você chegou a/ })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: /vincular aluno/i })).toBeInTheDocument();
  });

  it.each([
    ['has no plans', { trialDays: 14, plans: [] }],
    ['is not a catalog', []],
    ['has no plan above the cap', { trialDays: 14, plans: makeCatalog().plans.slice(0, 1) }],
  ])('falls back to the error toast and keeps the link modal when the catalog %s', async (_label, body) => {
    const user = userEvent.setup();
    routeApi({ catalog: Promise.resolve({ data: body }) });
    await renderStudents();

    await submitLinkForm(user);

    await waitFor(() => expect(showToast).toHaveBeenCalledWith(CAP_MESSAGE, 'error'));
    expect(screen.queryByRole('dialog', { name: /Você chegou a/ })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: /vincular aluno/i })).toBeInTheDocument();
  });

  it('keeps the plain error toast for a refusal that is not the student cap', async () => {
    const user = userEvent.setup();
    api.post.mockRejectedValue(makeApiError({
      status: 403,
      error: 'FORBIDDEN',
      messageCode: 'auth.forbidden',
      userMessage: 'Você não tem permissão para fazer isso.',
    }));
    await renderStudents();

    await submitLinkForm(user);

    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Você não tem permissão para fazer isso.', 'error'));
    expect(screen.queryByRole('dialog', { name: /Você chegou a/ })).not.toBeInTheDocument();
    expect(api.get.mock.calls.map(([url]) => url)).not.toContain(CATALOG_URL);
    expect(screen.getByRole('dialog', { name: /vincular aluno/i })).toBeInTheDocument();
  });
});

describe('Students: paused students', () => {
  const blockedRoster = [
    { id: 'r4', firstName: 'Camila', lastName: 'Nunes', email: 'camila@example.com', billingStatus: 'ok', ready: false, blockers: ['blocked_on_plan'], blockersLabel: ['Bloqueado pela sua cota'] },
    { id: 'r5', firstName: 'Lucas', lastName: 'Pereira', email: 'lucas@example.com', billingStatus: 'ok', ready: false, blockers: ['blocked_on_plan'], blockersLabel: ['Bloqueado pela sua cota'] },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    routeApi({ students: blockedRoster });
  });

  it('keeps the chip on each paused student but renders no hand-rolled quota banner', async () => {
    const { container } = renderWithRouter(<Students />);

    await screen.findByRole('button', { name: 'Camila Nunes — Bloqueado pela sua cota. Ver perfil.' });
    expect(screen.getAllByText('Bloqueado pela sua cota')).toHaveLength(2);
    expect(screen.queryByText('Você atingiu o limite de alunos da sua cota')).not.toBeInTheDocument();
    expect(screen.queryByText(/bloqueados pela sua cota\. Faça upgrade/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Fazer upgrade' })).not.toBeInTheDocument();
    expect(container.querySelector('.ds-banner')).not.toBeInTheDocument();
  });

  it('keeps a single primary button on the page', async () => {
    const { container } = renderWithRouter(<Students />);

    await screen.findByRole('button', { name: 'Camila Nunes — Bloqueado pela sua cota. Ver perfil.' });
    expect(container.querySelectorAll('.btn--primary')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /^vincular aluno$/i })).toHaveClass('btn--primary');
  });
});
