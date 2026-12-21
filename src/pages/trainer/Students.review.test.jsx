import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { renderWithRouter, screen, waitFor, within } from '../../test/test-utils';
import Students from './Students';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { isNative } from '../../platform';
import { makeApiError, makeCatalog, RAW_SERVER_MESSAGE } from '../../test/platformPlanFixtures';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../platform', () => ({ isNative: vi.fn(() => false) }));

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

describe('Students: student cap reached (review fixes)', () => {
  let showToast;

  beforeEach(() => {
    vi.clearAllMocks();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(isNative).mockReturnValue(false);
    api.get.mockImplementation((url) => {
      if (url === '/trainer/students') return Promise.resolve({ data: ROSTER });
      if (url === CATALOG_URL) return Promise.resolve({ data: makeCatalog() });
      return Promise.resolve({ data: [] });
    });
    api.post.mockRejectedValue(capError(10));
  });

  describe('Teufit Coach build', () => {
    beforeEach(() => {
      vi.mocked(isNative).mockReturnValue(true);
    });

    it('shows the error toast with error.userMessage and never the upgrade modal', async () => {
      const user = userEvent.setup();
      await renderStudents();

      await submitLinkForm(user);

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(CAP_MESSAGE, 'error'));
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(showToast).not.toHaveBeenCalledWith(RAW_SERVER_MESSAGE, 'error');
      expect(screen.queryByRole('dialog', { name: /Você chegou a/ })).not.toBeInTheDocument();
    });

    it('shows no price and no "Mudar para" control, and keeps the link modal open', async () => {
      const user = userEvent.setup();
      await renderStudents();

      await submitLinkForm(user);

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(CAP_MESSAGE, 'error'));
      expect(screen.queryByRole('button', { name: /^Mudar para / })).not.toBeInTheDocument();
      expect(document.body).not.toHaveTextContent(/por mês/);
      expect(document.body).not.toHaveTextContent('Até 50 alunos ativos');
      expect(screen.getByRole('dialog', { name: /vincular aluno/i })).toBeInTheDocument();
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
      expect(screen.getByLabelText('location')).toHaveTextContent('/trainer/students');
    });

    it.each([3, 10, 50])('falls back to the toast for a cap of %i too', async (cap) => {
      const user = userEvent.setup();
      api.post.mockRejectedValue(capError(cap));
      await renderStudents();

      await submitLinkForm(user);

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(CAP_MESSAGE, 'error'));
      expect(screen.queryByRole('dialog', { name: /Você chegou a/ })).not.toBeInTheDocument();
    });
  });

  describe('web build', () => {
    it('still opens the upgrade modal with the next plan and its price, instead of the toast', async () => {
      const user = userEvent.setup();
      await renderStudents();

      await submitLinkForm(user);

      const dialog = await screen.findByRole('dialog', { name: 'Você chegou a 10 alunos ativos' });
      expect(dialog).toHaveClass('ds-modal');
      expect(dialog).toHaveTextContent(/R\$ 79,90\s*por mês/);
      expect(within(dialog).getByRole('button', { name: 'Mudar para Pro' })).toHaveClass('btn', 'btn--primary');
      expect(showToast).not.toHaveBeenCalledWith(expect.anything(), 'error');
    });
  });
});
