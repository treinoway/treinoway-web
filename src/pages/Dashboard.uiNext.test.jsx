import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { renderWithRouter, screen, waitFor, within } from '../test/test-utils';
import Dashboard from './Dashboard';
import { UiVersionProvider } from '../contexts/UiVersionContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { getOnboardingDismissKey } from '../hooks/useOnboardingStatus';
import api from '../api/axios';

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../utils/getGreeting', () => ({ default: vi.fn(() => 'Bom dia') }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const USER_ID = 7;
const HOUR_MS = 60 * 60 * 1000;
const NOW_GROUP = 'Para resolver agora';
const SOON_GROUP = 'Nos próximos 7 dias';
const HERO_NAME = /^Recebido no mês: R\$\s5\.460,00\. Abrir Financeiro$/;
const OVERDUE_NAME = '6 pagamentos em atraso, ver detalhes';
const CALM_MESSAGE = 'Nada exige ação agora';

const DONE_STEPS = { profileCompleted: true, firstStudentLinked: true, firstProtocolCreated: true, firstAnamnesisSent: true };
const PENDING_STEPS = { ...DONE_STEPS, firstAnamnesisSent: false };

// Builds a fresh /trainer/dashboard payload, overriding whole or partial blocks.
const buildData = ({ plans, routines, finance, engagement, generatedAt } = {}) => ({
  plans: { expiredCount: 5, renewingSoonCount: 4, ...plans },
  routines: { expiredCount: 3, expiringSoonCount: 2, ...routines },
  finance: { monthReceived: '5460.00', totalReceived: '48900.00', overdueCount: 6, overdueAmount: '1170.00', ...finance },
  engagement: { inactiveStudentsCount: 9, adherenceMonthPct: '50.00', adherenceDeltaPp: '5.90', weekPrCount: 8, ...engagement },
  generatedAt: generatedAt ?? new Date().toISOString(),
});

const NOTHING_NOW = {
  plans: { expiredCount: 0 },
  routines: { expiredCount: 0 },
  finance: { overdueCount: 0, overdueAmount: '0.00' },
  engagement: { inactiveStudentsCount: 0 },
};

const NOTHING_AT_ALL = {
  ...NOTHING_NOW,
  plans: { expiredCount: 0, renewingSoonCount: 0 },
  routines: { expiredCount: 0, expiringSoonCount: 0 },
};

// Signs in a user with `roles` and answers every GET the dashboard makes.
const setup = ({
  roles = ['TRAINER'],
  dashboard = () => Promise.resolve({ data: buildData() }),
  students = () => Promise.resolve({ data: [{ id: 's1', billingStatus: 'ok' }] }),
  steps = DONE_STEPS,
} = {}) => {
  const me = {
    id: USER_ID,
    firstName: 'José',
    lastName: 'Demo',
    avatarUrl: 'https://cdn.example.com/jose.png',
    phone: '+5511999998888',
    status: 'active',
    roles,
    trainerOnboarding: roles.includes('TRAINER') ? steps : null,
  };
  vi.mocked(useAuth).mockReturnValue({
    user: me,
    hasRole: (role) => roles.includes(role),
    refreshUser: vi.fn().mockResolvedValue(me),
    updateTokens: vi.fn(),
  });
  api.get.mockImplementation((url) => {
    if (url === '/trainer/dashboard') return dashboard();
    if (url === '/trainer/students') return students();
    if (url.startsWith('/me?')) return Promise.resolve({ data: me });
    if (url === '/banners') return Promise.resolve({ data: { items: [] } });
    return Promise.resolve({ data: [] });
  });
};

// Exposes the current URL to assertions.
const LocationProbe = () => {
  const { pathname, search } = useLocation();
  return <output aria-label="location">{`${pathname}${search}`}</output>;
};

// Renders the dashboard with the look stored in the browser, next to a location probe.
const renderDashboard = () => renderWithRouter(
  <UiVersionProvider>
    <Dashboard />
    <LocationProbe />
  </UiVersionProvider>,
);

// Number of requests made to the panel endpoint.
const panelCalls = () => api.get.mock.calls.filter(([url]) => url === '/trainer/dashboard').length;

// Finds the group (section named by its heading) with the given title.
const findGroup = async (name) => {
  const group = await screen.findByRole('region', { name });
  expect(within(group).getByRole('heading', { name })).toBeInTheDocument();
  return group;
};

// Asserts the panel left the page for the given URL.
const expectLocation = (url) => waitFor(() => expect(screen.getByLabelText('location')).toHaveTextContent(url));

describe('Dashboard in the next look', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('treinoway:uiVersion', 'next');
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
  });

  afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.ui;
  });

  it('shows the month received as the main number, linking to Financeiro, outside the groups', async () => {
    setup();
    renderDashboard();

    const nowGroup = await findGroup(NOW_GROUP);
    const hero = screen.getByRole('link', { name: HERO_NAME });
    expect(hero).toHaveAttribute('href', '/trainer/financeiro');
    expect(hero).toHaveTextContent(/R\$\s5\.460,00/);
    expect(nowGroup).not.toContainElement(hero);
    expect(screen.getByText('Recebido no mês')).toBeInTheDocument();
  });

  it('shows adherence with its delta and stroke meter, the total received and the week PRs', async () => {
    setup();
    const { container } = renderDashboard();

    expect(await screen.findByText('50,0%')).toBeInTheDocument();
    expect(screen.getByText('Adesão do mês')).toBeInTheDocument();
    expect(screen.getByText('+5,9 pp')).toBeInTheDocument();
    expect(screen.getByText('Acumulado total')).toBeInTheDocument();
    expect(screen.getByText(/^R\$\s48\.900,00$/)).toBeInTheDocument();
    expect(screen.getByText('PRs da semana')).toBeInTheDocument();
    expect(screen.getByText('8 PRs')).toBeInTheDocument();
    const meters = [...container.querySelectorAll('.stroke-meter')]
      .filter((meter) => meter.querySelectorAll('.stroke-meter__stroke').length === 20);
    expect(meters).toHaveLength(1);
    expect(meters[0].querySelectorAll('.stroke-meter__stroke--on')).toHaveLength(10);
  });

  it('groups what is overdue, expired or inactive under "Para resolver agora", with today\'s destinations', async () => {
    setup();
    renderDashboard();

    const group = within(await findGroup(NOW_GROUP));
    expect(group.getByRole('link', { name: OVERDUE_NAME })).toHaveAttribute('href', '/trainer/financeiro?status=overdue');
    expect(group.getByRole('link', { name: '5 planos expirados, ver detalhes' })).toHaveAttribute('href', '/trainer/students?status=vencido');
    expect(group.getByRole('link', { name: '9 alunos inativos há 7 dias ou mais, ver detalhes' })).toHaveAttribute('href', '/trainer/students');
    expect(group.getByText('Pagamentos em atraso')).toBeInTheDocument();
    expect(group.getByText(/^R\$\s1\.170,00 em atraso$/)).toBeInTheDocument();
    expect(group.getByText('Planos expirados')).toBeInTheDocument();
    expect(group.getByText('Alunos inativos 7d+')).toBeInTheDocument();
    expect(group.queryByText('Renovação em até 7 dias')).not.toBeInTheDocument();
    expect(group.queryByText(/^Rotinas vencendo/)).not.toBeInTheDocument();
  });

  it('groups renewals and expiring routines under "Nos próximos 7 dias"', async () => {
    setup();
    renderDashboard();

    const group = within(await findGroup(SOON_GROUP));
    expect(group.getByRole('link', { name: '4 planos com renovação em até 7 dias, ver detalhes' })).toHaveAttribute('href', '/trainer/students?status=pendente');
    expect(group.getByText('Renovação em até 7 dias')).toBeInTheDocument();
    expect(group.getByText(/^Rotinas vencendo/)).toBeInTheDocument();
    expect(group.getByText('2')).toBeInTheDocument();
    expect(group.queryByText('Planos expirados')).not.toBeInTheDocument();
    expect(group.queryByText('Rotinas vencidas')).not.toBeInTheDocument();
  });

  it('keeps the routine metrics without a link, as today', async () => {
    setup();
    renderDashboard();

    const nowGroup = within(await findGroup(NOW_GROUP));
    const soonGroup = within(await findGroup(SOON_GROUP));
    expect(nowGroup.getByText('3')).toBeInTheDocument();
    expect(nowGroup.getByText('Rotinas vencidas').closest('a, button')).toBeNull();
    expect(soonGroup.getByText(/^Rotinas vencendo/).closest('a, button')).toBeNull();
    expect(nowGroup.getAllByRole('link')).toHaveLength(3);
    expect(soonGroup.getAllByRole('link')).toHaveLength(1);
  });

  it('hides each metric that is zero and keeps the others of its group', async () => {
    setup({
      dashboard: () => Promise.resolve({
        data: buildData({ plans: { expiredCount: 0 }, routines: { expiringSoonCount: 0 }, engagement: { inactiveStudentsCount: 0 } }),
      }),
    });
    renderDashboard();

    const nowGroup = within(await findGroup(NOW_GROUP));
    const soonGroup = within(await findGroup(SOON_GROUP));
    expect(nowGroup.getByText('Pagamentos em atraso')).toBeInTheDocument();
    expect(nowGroup.getByText('Rotinas vencidas')).toBeInTheDocument();
    expect(soonGroup.getByText('Renovação em até 7 dias')).toBeInTheDocument();
    expect(screen.queryByText('Planos expirados')).not.toBeInTheDocument();
    expect(screen.queryByText('Alunos inativos 7d+')).not.toBeInTheDocument();
    expect(screen.queryByText(/^Rotinas vencendo/)).not.toBeInTheDocument();
  });

  it('drops a group with nothing to show and keeps the other one', async () => {
    setup({ dashboard: () => Promise.resolve({ data: buildData(NOTHING_NOW) }) });
    renderDashboard();

    await findGroup(SOON_GROUP);
    expect(screen.queryByRole('heading', { name: NOW_GROUP })).not.toBeInTheDocument();
    expect(screen.getByText(/^atualizado agora$/)).toBeInTheDocument();
  });

  it('shows only the calm message in place of the groups when every metric is zero', async () => {
    setup({ dashboard: () => Promise.resolve({ data: buildData(NOTHING_AT_ALL) }) });
    renderDashboard();

    expect(await screen.findByText(CALM_MESSAGE)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: HERO_NAME })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: NOW_GROUP })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: SOON_GROUP })).not.toBeInTheDocument();
    expect(screen.queryByText('Alunos inativos 7d+')).not.toBeInTheDocument();
  });

  it('turns the overdue metric into an update button while the finance data is stale', async () => {
    const user = userEvent.setup();
    const stale = buildData({ generatedAt: new Date(Date.now() - 2 * HOUR_MS).toISOString() });
    const dashboard = vi.fn()
      .mockResolvedValueOnce({ data: stale })
      .mockResolvedValue({ data: buildData() });
    setup({ dashboard });
    renderDashboard();

    const group = within(await findGroup(NOW_GROUP));
    expect(screen.getByText('atualizado há 2h')).toBeInTheDocument();
    expect(group.getByText('Toque para atualizar')).toBeInTheDocument();
    expect(group.queryByRole('link', { name: OVERDUE_NAME })).not.toBeInTheDocument();
    await user.click(group.getByRole('button', { name: OVERDUE_NAME }));

    expect(await screen.findByRole('link', { name: OVERDUE_NAME })).toBeInTheDocument();
    expect(panelCalls()).toBe(2);
    expect(screen.queryByText('Toque para atualizar')).not.toBeInTheDocument();
  });

  it('shows a busy panel without the old bands while loading', () => {
    setup({ dashboard: () => new Promise(() => {}) });
    renderDashboard();

    expect(screen.getByLabelText('Carregando sua semana em foco')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Radar')).not.toBeInTheDocument();
    expect(screen.queryByText('Pulso')).not.toBeInTheDocument();
    expect(screen.queryByText(CALM_MESSAGE)).not.toBeInTheDocument();
  });

  it('shows the error with "Atualizar", which loads the panel again', async () => {
    const user = userEvent.setup();
    const dashboard = vi.fn()
      .mockRejectedValueOnce({ userMessage: 'Sem conexão com o servidor.' })
      .mockResolvedValue({ data: buildData() });
    setup({ dashboard });
    renderDashboard();

    expect(await screen.findByText('Sem conexão com o servidor.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: NOW_GROUP })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Atualizar' }));

    await findGroup(NOW_GROUP);
    expect(screen.queryByText('Sem conexão com o servidor.')).not.toBeInTheDocument();
  });

  it('welcomes a trainer without students instead of showing numbers', async () => {
    setup({ students: () => Promise.resolve({ data: [] }), dashboard: () => Promise.resolve({ data: buildData(NOTHING_AT_ALL) }) });
    renderDashboard();

    expect(await screen.findByRole('heading', { name: 'Seu painel ganha vida com o primeiro aluno' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Convidar primeiro aluno' })).toHaveAttribute('href', '/trainer/students');
    expect(screen.getByRole('link', { name: 'Vincular primeiro aluno' })).toHaveAttribute('href', '/trainer/students');
    expect(screen.queryByRole('link', { name: HERO_NAME })).not.toBeInTheDocument();
    expect(screen.queryByText(CALM_MESSAGE)).not.toBeInTheDocument();
  });

  it('opens the page of a checklist step, pending or done', async () => {
    const user = userEvent.setup();
    setup({ steps: PENDING_STEPS });
    renderDashboard();

    expect(await screen.findByText('3 de 4')).toBeInTheDocument();
    const checklist = within(screen.getByRole('region', { name: 'Primeiros passos' }));
    expect(checklist.queryByRole('button', { name: 'Dispensar checklist' })).not.toBeInTheDocument();
    await user.click(checklist.getByRole('button', { name: /Envie sua primeira anamnese, pendente/ }));
    await expectLocation('/trainer/anamneses');

    await user.click(screen.getByRole('button', { name: /Vincule seu primeiro aluno, concluído/ }));
    await expectLocation('/trainer/students');
  });

  it('shows the panel without the checklist once it was dismissed', async () => {
    localStorage.setItem(getOnboardingDismissKey(USER_ID), '1');
    setup();
    renderDashboard();

    await findGroup(NOW_GROUP);
    expect(screen.getByRole('link', { name: HERO_NAME })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Primeiros passos' })).not.toBeInTheDocument();
  });

  it('opens the new routine page from "Criar rotina" when there are students', async () => {
    const user = userEvent.setup();
    setup();
    renderDashboard();

    await findGroup(NOW_GROUP);
    await user.click(screen.getByRole('button', { name: 'Criar rotina' }));

    await expectLocation('/trainer/protocols/new');
  });

  it('warns about the missing students from "Criar rotina" and stays when declined', async () => {
    const user = userEvent.setup();
    const students = vi.fn()
      .mockReturnValueOnce(new Promise(() => {}))
      .mockResolvedValue({ data: [] });
    setup({ students });
    renderDashboard();

    await user.click(screen.getByRole('button', { name: 'Criar rotina' }));
    expect(await screen.findByRole('heading', { name: 'Nenhum aluno cadastrado' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Agora não' }));

    expect(screen.queryByRole('heading', { name: 'Nenhum aluno cadastrado' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('location')).toHaveTextContent(/^\/$/);
  });

  it('shows a nutritionist only the nutrition and become-trainer sections', async () => {
    setup({ roles: ['NUTRITIONIST'] });
    renderDashboard();

    expect(screen.getByRole('heading', { level: 1, name: 'Bom dia, José' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Meus pacientes/ })).toHaveAttribute('href', '/nutritionist/patients');
    expect(screen.getByRole('button', { name: /Seja um Treinador/ })).toBeEnabled();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/banners'));
    expect(panelCalls()).toBe(0);
    expect(screen.queryByText('Recebido no mês')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Criar rotina' })).not.toBeInTheDocument();
  });

  it('keeps the classic panel when the new look was not chosen', async () => {
    localStorage.removeItem('treinoway:uiVersion');
    setup();
    const { container } = renderDashboard();

    const panel = within(screen.getByRole('region', { name: 'Sua semana em foco' }));
    expect(await panel.findByRole('link', { name: HERO_NAME })).toHaveClass('control-tile');
    expect(panel.getByText('Radar')).toBeInTheDocument();
    expect(panel.getByText('Financeiro')).toBeInTheDocument();
    expect(panel.getByText('Pulso')).toBeInTheDocument();
    expect(container.querySelector('.dashboard-hero')).toBeInTheDocument();
    expect(container.querySelector('.stroke-meter')).toBeNull();
    expect(screen.queryByRole('heading', { name: NOW_GROUP })).not.toBeInTheDocument();
  });
});
