import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { render, screen, waitFor, within } from '../../test/test-utils';
import { ToastProvider } from '../../contexts/ToastContext';
import { getPatientStatus, inviteByEmail, resendInvite } from '../../api/nutrition';
import { buildInvite } from '../../test/nutritionFixtures';
import StudentNutritionCard from './StudentNutritionCard';

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

vi.mock('../../api/nutrition', () => ({
  getPatientStatus: vi.fn(),
  inviteByEmail: vi.fn(),
  resendInvite: vi.fn(),
}));

const DS = { Badge: 'badge', SkeletonRows: 'skeleton-rows' };
const STUDENT_ID = 'student-1';
const STUDENT_EMAIL = 'aluno@example.com';
const CARD_PATH = '/trainer/students/student-1';
const PLAN_PATH = '/nutritionist/patients/student-1/plan';
const RESEND_ERROR = 'Aguarde para reenviar';

const PENDING_INVITE = buildInvite({ id: 'inv-7', email: STUDENT_EMAIL, status: 'pending', canResend: true });
const DECLINED_INVITE = buildInvite({ id: 'inv-8', email: STUDENT_EMAIL, status: 'declined', canResend: true });

// Status payload of GET /nutritionist/patients/:id/status; overrides replace any field
const buildStatus = (overrides = {}) => ({ status: 'none', invite: null, plan: null, ...overrides });

// Plan summary carried by a linked status
const buildPlan = (status) => ({
  id: 'plan-1',
  status,
  publishedAt: status === 'published' ? '2026-12-01T12:00:00.000Z' : null,
  hasUnpublishedChanges: false,
});

// Error as the Axios interceptor delivers it to the UI
const apiError = (userMessage, status = 429) => Object.assign(new Error(userMessage), { userMessage, response: { status } });

// Promise that never settles, to hold the card in a pending state
const never = () => new Promise(() => {});

// Renders the card inside the real toast provider and a router with a marker on the plan page
const renderCard = () => render(
  <ToastProvider>
    <MemoryRouter initialEntries={[CARD_PATH]}>
      <Routes>
        <Route path={CARD_PATH} element={<StudentNutritionCard studentId={STUDENT_ID} studentEmail={STUDENT_EMAIL} />} />
        <Route path={PLAN_PATH} element={<div>Plan page marker</div>} />
      </Routes>
    </MemoryRouter>
  </ToastProvider>,
);

// The "Plano alimentar" card, found by its accessible name
const card = () => screen.getByRole('region', { name: 'Plano alimentar' });

// Renders the card and waits until the status has been read and the given button shows up
const renderLoaded = async (buttonName) => {
  renderCard();
  return within(card()).findByRole('button', { name: buttonName });
};

describe('StudentNutritionCard: surface and loading', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('is a section-card cockpit-card region named by its level 3 heading "Plano alimentar"', () => {
    getPatientStatus.mockReturnValue(never());
    renderCard();

    expect(card()).toHaveClass('section-card', 'cockpit-card');
    expect(within(card()).getByRole('heading', { level: 3, name: 'Plano alimentar' })).toBeInTheDocument();
  });

  it('asks the status of the student once, by the student id', () => {
    getPatientStatus.mockReturnValue(never());
    renderCard();

    expect(getPatientStatus).toHaveBeenCalledTimes(1);
    expect(getPatientStatus).toHaveBeenCalledWith(STUDENT_ID);
  });

  it('shows SkeletonRows and no action while the status is loading', () => {
    getPatientStatus.mockReturnValue(never());
    renderCard();

    const skeleton = within(card()).getByRole('status');
    expect(skeleton).toHaveClass(DS.SkeletonRows);
    expect(skeleton.querySelectorAll('.row-skeleton').length).toBeGreaterThan(0);
    expect(within(card()).queryByRole('button')).not.toBeInTheDocument();
  });

  it('drops the skeleton once the status arrives', async () => {
    getPatientStatus.mockResolvedValue(buildStatus());
    await renderLoaded('Convidar');

    expect(within(card()).queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('StudentNutritionCard: student not invited (status none)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('offers "Convidar" as the primary action and nothing else', async () => {
    getPatientStatus.mockResolvedValue(buildStatus());
    const button = await renderLoaded('Convidar');

    expect(button).toHaveClass('btn', 'btn--primary');
    expect(button).toBeEnabled();
    expect(within(card()).getAllByRole('button')).toHaveLength(1);
    expect(within(card()).queryByRole('button', { name: 'Reenviar' })).not.toBeInTheDocument();
    expect(within(card()).queryByRole('button', { name: 'Abrir plano' })).not.toBeInTheDocument();
    expect(inviteByEmail).not.toHaveBeenCalled();
  });

  it('invites the student e-mail and then shows the "Convite enviado" Badge', async () => {
    const user = userEvent.setup();
    getPatientStatus.mockResolvedValueOnce(buildStatus()).mockResolvedValue(buildStatus({ status: 'invited', invite: PENDING_INVITE }));
    inviteByEmail.mockResolvedValue({ outcome: 'invited', invite: PENDING_INVITE });
    const button = await renderLoaded('Convidar');

    await user.click(button);

    expect(inviteByEmail).toHaveBeenCalledTimes(1);
    expect(inviteByEmail).toHaveBeenCalledWith(STUDENT_EMAIL);
    const badge = await within(card()).findByText('Convite enviado');
    expect(badge).toHaveClass(DS.Badge);
    expect(within(card()).queryByRole('button', { name: 'Convidar' })).not.toBeInTheDocument();
  });

  it('sends a single invite when "Convidar" is clicked twice while the request is pending', async () => {
    const user = userEvent.setup();
    getPatientStatus.mockResolvedValue(buildStatus());
    inviteByEmail.mockReturnValue(never());
    const button = await renderLoaded('Convidar');

    await user.click(button);
    await user.click(button);

    expect(inviteByEmail).toHaveBeenCalledTimes(1);
  });

  it('shows the error of a failed invite and keeps "Convidar" available', async () => {
    const user = userEvent.setup();
    getPatientStatus.mockResolvedValue(buildStatus());
    inviteByEmail.mockRejectedValue(apiError('Este e-mail já é seu paciente.', 409));
    const button = await renderLoaded('Convidar');

    await user.click(button);

    expect(await screen.findByText('Este e-mail já é seu paciente.')).toBeInTheDocument();
    expect(within(card()).queryByText('Convite enviado')).not.toBeInTheDocument();
    await waitFor(() => expect(within(card()).getByRole('button', { name: 'Convidar' })).toBeEnabled());
  });
});

describe('StudentNutritionCard: invite pending or declined', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows "Convite enviado" in a Badge and "Reenviar" as a secondary action for a pending invite', async () => {
    getPatientStatus.mockResolvedValue(buildStatus({ status: 'invited', invite: PENDING_INVITE }));
    const button = await renderLoaded('Reenviar');

    expect(button).toHaveClass('btn', 'btn--secondary');
    expect(within(card()).getByText('Convite enviado')).toHaveClass(DS.Badge);
    expect(within(card()).queryByRole('button', { name: 'Convidar' })).not.toBeInTheDocument();
    expect(within(card()).queryByRole('button', { name: 'Abrir plano' })).not.toBeInTheDocument();
  });

  it('shows "Convite recusado" in a Badge and "Reenviar" as a secondary action for a declined invite', async () => {
    getPatientStatus.mockResolvedValue(buildStatus({ status: 'declined', invite: DECLINED_INVITE }));
    const button = await renderLoaded('Reenviar');

    expect(button).toHaveClass('btn', 'btn--secondary');
    expect(within(card()).getByText('Convite recusado')).toHaveClass(DS.Badge);
    expect(within(card()).queryByText('Convite enviado')).not.toBeInTheDocument();
  });

  it('resends the pending invite by its id', async () => {
    const user = userEvent.setup();
    getPatientStatus.mockResolvedValue(buildStatus({ status: 'invited', invite: PENDING_INVITE }));
    resendInvite.mockResolvedValue({ ...PENDING_INVITE, sendCount: 2 });
    const button = await renderLoaded('Reenviar');

    await user.click(button);

    expect(resendInvite).toHaveBeenCalledTimes(1);
    expect(resendInvite).toHaveBeenCalledWith('inv-7');
    expect(inviteByEmail).not.toHaveBeenCalled();
    expect(screen.queryByText(RESEND_ERROR)).not.toBeInTheDocument();
  });

  it('resends the declined invite by its id', async () => {
    const user = userEvent.setup();
    getPatientStatus.mockResolvedValue(buildStatus({ status: 'declined', invite: DECLINED_INVITE }));
    resendInvite.mockResolvedValue({ ...DECLINED_INVITE, status: 'pending' });
    const button = await renderLoaded('Reenviar');

    await user.click(button);

    expect(resendInvite).toHaveBeenCalledWith('inv-8');
  });

  it('shows the userMessage of a refused resend (cooldown) and keeps the card on screen', async () => {
    const user = userEvent.setup();
    getPatientStatus.mockResolvedValue(buildStatus({ status: 'invited', invite: PENDING_INVITE }));
    resendInvite.mockRejectedValue(apiError(RESEND_ERROR));
    const button = await renderLoaded('Reenviar');

    await user.click(button);

    expect(await screen.findByText(RESEND_ERROR)).toBeInTheDocument();
    expect(within(card()).getByText('Convite enviado')).toHaveClass(DS.Badge);
  });
});

describe('StudentNutritionCard: student linked', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    ['no plan yet', null, 'Sem plano'],
    ['a draft plan', buildPlan('draft'), 'Rascunho'],
    ['a published plan', buildPlan('published'), 'Publicado'],
  ])('shows the plan state of %s in a Badge with "Abrir plano" as the primary action', async (_case, plan, label) => {
    getPatientStatus.mockResolvedValue(buildStatus({ status: 'linked', plan }));
    const button = await renderLoaded('Abrir plano');

    expect(button).toHaveClass('btn', 'btn--primary');
    expect(within(card()).getByText(label)).toHaveClass(DS.Badge);
    expect(within(card()).queryByRole('button', { name: 'Convidar' })).not.toBeInTheDocument();
    expect(within(card()).queryByRole('button', { name: 'Reenviar' })).not.toBeInTheDocument();
  });

  it('shows only the badge of the current plan state', async () => {
    getPatientStatus.mockResolvedValue(buildStatus({ status: 'linked', plan: buildPlan('draft') }));
    await renderLoaded('Abrir plano');

    expect(within(card()).queryByText('Publicado')).not.toBeInTheDocument();
    expect(within(card()).queryByText('Sem plano')).not.toBeInTheDocument();
  });

  it('opens the nutrition plan of the student when "Abrir plano" is clicked', async () => {
    const user = userEvent.setup();
    getPatientStatus.mockResolvedValue(buildStatus({ status: 'linked', plan: buildPlan('published') }));
    const button = await renderLoaded('Abrir plano');

    await user.click(button);

    expect(await screen.findByText('Plan page marker')).toBeInTheDocument();
  });

  it('stays on the student page until "Abrir plano" is clicked', async () => {
    getPatientStatus.mockResolvedValue(buildStatus({ status: 'linked', plan: null }));
    await renderLoaded('Abrir plano');

    expect(screen.queryByText('Plan page marker')).not.toBeInTheDocument();
  });
});

describe('StudentNutritionCard: status failed to load', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows a short error inside the card, with no skeleton and no action', async () => {
    getPatientStatus.mockRejectedValue(apiError('Erro interno do servidor.', 500));
    renderCard();

    expect(await within(card()).findByText(/Não foi possível carregar/)).toBeInTheDocument();
    expect(within(card()).getByRole('heading', { level: 3, name: 'Plano alimentar' })).toBeInTheDocument();
    expect(within(card()).queryByRole('status')).not.toBeInTheDocument();
    expect(within(card()).queryByRole('button', { name: 'Convidar' })).not.toBeInTheDocument();
    expect(within(card()).queryByRole('button', { name: 'Abrir plano' })).not.toBeInTheDocument();
  });
});
