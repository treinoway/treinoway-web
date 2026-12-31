import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { render, screen, waitFor, within } from '../../test/test-utils';
import Financeiro from './Financeiro';
import api from '../../api/axios';
import { useToast } from '../../contexts/ToastContext';
import { UiVersionProvider } from '../../contexts/UiVersionContext';
import { UI_VERSIONS, UI_VERSION_STORAGE_KEY } from '../../utils/uiVersion';
import {
  apiError, makeKpis, makePayment, makePlan, overduePayment, paidPayment, pinFinanceClock,
} from '../../test/financeFixtures';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1 }, isAuthenticated: true, hasRole: (role) => role === 'TRAINER' }),
}));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const BAR_NAME = /recebido.*1\.200.*a receber.*300.*em atraso.*199,80/i;
const ANY_BAR_NAME = /recebido/i;
const ZERO_KPIS = makeKpis({
  receivedAmount: '0.00',
  receivedCount: 0,
  pendingAmount: '0.00',
  pendingCount: 0,
  overdueAmount: '0.00',
  overdueCount: 0,
  overdueStudents: 0,
  billedStudents: 0,
  delinquencyRate: 0,
});

const MARIA = overduePayment();
const CAIO = overduePayment({
  id: 'pay-caio',
  amount: '1170.15',
  daysOverdue: 1,
  dueDate: '2026-10-05',
  student: { id: 'student-4', name: 'Caio Martins', avatarUrl: null },
});
const JOAO = makePayment({
  id: 'pay-pending',
  dueDate: '2026-10-10',
  amount: '300.00',
  student: { id: 'student-2', name: 'João Pereira', avatarUrl: null },
});
const ANA = paidPayment();

const showToast = vi.fn();
let overviewResponse;
let plansResponse;

// Resolves the overview request with the default month unless overridden.
const respondOverview = (overrides = {}) => Promise.resolve({
  data: { month: '2026-10', overdueGraceDays: 3, kpis: makeKpis(), payments: [MARIA, CAIO, JOAO, ANA], ...overrides },
});

// Shows the current path and query so the URL state can be asserted.
const LocationProbe = () => {
  const { pathname, search } = useLocation();
  return <output aria-label="location">{`${pathname}${search}`}</output>;
};

// Renders Financeiro at `route`, in the look stored in this browser.
const renderPage = (route = '/financeiro') => render(
  <UiVersionProvider>
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        <Route path="/financeiro" element={<><Financeiro /><LocationProbe /></>} />
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>
  </UiVersionProvider>,
);

// Waits for the group of charges whose title starts with `title`.
const findGroup = (title) => screen.findByRole('region', { name: new RegExp(`^${title}`) });

// Returns the row of the student `name`.
const rowOf = (name) => screen.getByRole('button', { name: `Ver histórico de ${name}` }).closest('[role="row"], tr');

// Returns the cell of the student `name` under the column header `column` of its own table.
const cellOf = (name, column) => {
  const row = rowOf(name);
  const headers = within(row.closest('table, [role="table"]')).getAllByRole('columnheader')
    .map((header) => header.textContent.trim());
  expect(headers).toContain(column);
  return within(row).getAllByRole('cell')[headers.indexOf(column)];
};

// Opens the row menu of the charge of the student `name`.
const openMenu = (user, name) => user.click(
  screen.getByRole('button', { name: new RegExp(`^Ações da cobrança de ${name}`) }),
);

describe('Financeiro in the next look', () => {
  beforeEach(() => {
    pinFinanceClock();
    vi.clearAllMocks();
    localStorage.setItem(UI_VERSION_STORAGE_KEY, UI_VERSIONS.NEXT);
    vi.mocked(useToast).mockReturnValue({ showToast });
    mockUseCollaboration.mockReturnValue(notActing());
    overviewResponse = () => respondOverview();
    plansResponse = () => Promise.resolve({ data: [makePlan()] });
    api.get.mockImplementation((url) => {
      if (url === '/professional/finance/overview') return overviewResponse();
      if (url === '/professional/subscription-plans') return plansResponse();
      return Promise.reject(new Error(`unexpected GET ${url}`));
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    delete document.documentElement.dataset.ui;
  });

  it('shows the received amount first, then the other numbers with their support text and the note', async () => {
    renderPage();
    const summary = await screen.findByRole('region', { name: 'Resumo de outubro de 2026' });

    const labels = ['Recebido no mês', 'A receber', 'Em atraso hoje', 'Inadimplência hoje']
      .map((label) => within(summary).getByText(label));
    labels.slice(1).forEach((label, index) => {
      expect(labels[index].compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
    [/^R\$\s?1\.200,00$/, /^R\$\s?300,00$/, /^R\$\s?199,80$/, '13,3%', '12 pagamentos', '3 cobranças', '2 alunos', '2 de 15 alunos']
      .forEach((text) => expect(within(summary).getByText(text)).toBeInTheDocument());
    expect(summary).toHaveTextContent('Uma cobrança entra em atraso 3 dias após o vencimento');
  });

  it('describes the proportional bar of the current month in text', async () => {
    renderPage();
    const summary = await screen.findByRole('region', { name: 'Resumo de outubro de 2026' });
    expect(within(summary).getByRole('img', { name: BAR_NAME })).toBeInTheDocument();
  });

  it('drops the bar in a past month and brings it back in the current one', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByRole('img', { name: BAR_NAME })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mês anterior' }));
    const past = await screen.findByRole('region', { name: 'Resumo de setembro de 2026' });
    expect(within(past).getByText('Recebido no mês')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: ANY_BAR_NAME })).not.toBeInTheDocument();
    expect(screen.getByLabelText('location')).toHaveTextContent('month=2026-09');

    await user.click(screen.getByRole('button', { name: 'Próximo mês' }));
    expect(await screen.findByRole('img', { name: BAR_NAME })).toBeInTheDocument();
  });

  it('drops the bar when every amount is zero, keeping the numbers and the empty month', async () => {
    const { unmount } = renderPage();
    expect(await screen.findByRole('img', { name: BAR_NAME })).toBeInTheDocument();
    unmount();

    overviewResponse = () => respondOverview({ kpis: ZERO_KPIS, payments: [] });
    renderPage();
    expect(await screen.findByText('Sem cobranças em outubro')).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: 'Resumo de outubro de 2026' });
    expect(within(summary).getAllByText(/^R\$\s?0,00$/)).toHaveLength(3);
    expect(within(summary).getByText('sem cobranças no mês')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: ANY_BAR_NAME })).not.toBeInTheDocument();
  });

  it('shows how many charges each group has and their total', async () => {
    renderPage();
    expect(await findGroup('Em atraso')).toHaveTextContent(/2 cobranças · R\$\s?1\.270,05/);
    expect(await findGroup('Pendentes')).toHaveTextContent(/1 cobrança · R\$\s?300,00/);
    expect(await findGroup('Pagas')).toHaveTextContent(/1 cobrança · R\$\s?99,90/);
    expect(screen.getByText('Ana Costa')).toBeInTheDocument();
  });

  it('writes the overdue days under the due date instead of a status column', async () => {
    renderPage();
    await screen.findByText('Maria Silva');

    const due = cellOf('Maria Silva', 'Vencimento');
    expect(within(due).getByText('Venceu 01/10')).toBeInTheDocument();
    expect(within(due).getByText('5 dias de atraso').closest('.badge')).toBeNull();
    expect(within(cellOf('Caio Martins', 'Vencimento')).getByText('1 dia de atraso')).toBeInTheDocument();
    expect(cellOf('João Pereira', 'Vencimento')).not.toHaveTextContent(/atraso/);
    expect(screen.queryByRole('columnheader', { name: 'Status' })).not.toBeInTheDocument();
    expect(cellOf('Maria Silva', 'Valor')).toHaveTextContent(/^R\$\s?99,90$/);
    expect(cellOf('Maria Silva', 'Plano')).toHaveTextContent('Consultoria Mensal');
  });

  it('marks a charge paid with one tap and refreshes the group totals', async () => {
    const user = userEvent.setup();
    api.post.mockResolvedValue({ data: {} });
    renderPage();
    expect(await findGroup('Em atraso')).toHaveTextContent(/2 cobranças · R\$\s?1\.270,05/);

    overviewResponse = () => respondOverview({ payments: [CAIO, JOAO, ANA] });
    await user.click(screen.getByRole('button', { name: /^Marcar pago: Maria Silva, R\$\s?99,90$/ }));
    expect(api.post).toHaveBeenCalledWith('/professional/payments/pay-overdue/mark-paid', {});
    await waitFor(() => expect(showToast).toHaveBeenCalledWith(
      'Pagamento registrado.', 'success', expect.objectContaining({ actionLabel: 'Desfazer' }),
    ));
    await waitFor(() => expect(screen.getByRole('region', { name: /^Em atraso/ }))
      .toHaveTextContent(/1 cobrança · R\$\s?1\.170,15/));
  });

  it('opens the same payment sheet from the row menu, cancelled and then submitted', async () => {
    const user = userEvent.setup();
    api.post.mockResolvedValue({ data: {} });
    renderPage();
    await screen.findByText('Maria Silva');

    await openMenu(user, 'Maria Silva');
    await user.click(screen.getByRole('button', { name: 'Marcar pago em outra data…' }));
    const sheet = screen.getByRole('dialog', { name: 'Registrar pagamento' });
    expect(within(sheet).getByLabelText('Data do pagamento')).toHaveValue('2026-10-06');
    await user.click(within(sheet).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();

    await openMenu(user, 'Maria Silva');
    await user.click(screen.getByRole('button', { name: 'Marcar pago em outra data…' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Registrar pagamento' }));
    expect(api.post).toHaveBeenCalledWith('/professional/payments/pay-overdue/mark-paid', { paidAt: '2026-10-06' });
  });

  it('filters by status, keeps it in the URL and shows only the total of that group', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Maria Silva');

    await user.click(screen.getByRole('tab', { name: 'Pendentes (1)' }));
    expect(screen.getByRole('tab', { name: 'Pendentes (1)' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('location')).toHaveTextContent('/financeiro?status=pending');
    expect(screen.queryByText('Maria Silva')).not.toBeInTheDocument();
    expect(await findGroup('Pendentes')).toHaveTextContent(/1 cobrança · R\$\s?300,00/);
    expect(screen.queryByRole('region', { name: /^Em atraso/ })).not.toBeInTheDocument();
  });

  it('opens filtered from ?status=overdue and searches by student', async () => {
    const user = userEvent.setup();
    renderPage('/financeiro?status=overdue');
    expect(await findGroup('Em atraso')).toHaveTextContent(/2 cobranças · R\$\s?1\.270,05/);
    expect(screen.getByRole('tab', { name: 'Em atraso (2)' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText('João Pereira')).not.toBeInTheDocument();

    const search = screen.getByLabelText('Buscar cobranças por aluno');
    await user.type(search, 'caio');
    await waitFor(() => expect(screen.queryByText('Maria Silva')).not.toBeInTheDocument());
    expect(screen.getByText('Caio Martins')).toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'zzz');
    expect(await screen.findByText('Nenhum aluno encontrado para "zzz".')).toBeInTheDocument();
  });

  it('shows a view-only collaborator the totals without any payment action', async () => {
    mockUseCollaboration.mockReturnValue(
      actingAs(makeCollaboration({ permissions: makePermissions({ finance: 'view' }) })),
    );
    renderPage();
    expect(await findGroup('Em atraso')).toHaveTextContent(/2 cobranças · R\$\s?1\.270,05/);

    expect(screen.queryByRole('button', { name: /^Marcar pago/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Ações da cobrança/ })).not.toBeInTheDocument();
  });

  it('shows the load error and brings the month with its bar on retry', async () => {
    const user = userEvent.setup();
    overviewResponse = () => Promise.reject(apiError(500, 'INTERNAL', 'internal', 'Erro no servidor.'));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar o financeiro.');
    expect(screen.queryByRole('region', { name: /^Resumo de/ })).not.toBeInTheDocument();

    overviewResponse = () => respondOverview();
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('img', { name: BAR_NAME })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('offers "Criar plano" when there are no charges and no plans', async () => {
    overviewResponse = () => respondOverview({ kpis: ZERO_KPIS, payments: [] });
    plansResponse = () => Promise.resolve({ data: [] });
    renderPage();

    expect(await screen.findByText('Sem cobranças ainda')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Criar plano' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: ANY_BAR_NAME })).not.toBeInTheDocument();
  });

  it('lists the plans in the Planos tab with "Novo plano" and without the month', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Maria Silva');
    await user.click(screen.getByRole('tab', { name: 'Planos' }));

    expect(await screen.findByText('Consultoria Mensal')).toBeInTheDocument();
    expect(screen.getByLabelText('location')).toHaveTextContent('/financeiro?tab=plans');
    expect(screen.queryByRole('group', { name: 'Selecionar mês' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Novo plano' }));
    expect(screen.getByRole('dialog', { name: 'Novo plano' })).toBeInTheDocument();
  });

  it('keeps the status column, the group counts and no bar in the classic look', async () => {
    localStorage.removeItem(UI_VERSION_STORAGE_KEY);
    renderPage();
    await screen.findByText('Maria Silva');

    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent))
      .toEqual(['Em atraso · 2', 'Pendentes · 1', 'Pagas · 1']);
    expect(within(cellOf('Maria Silva', 'Status')).getByText('Atrasada · 5 dias').closest('.badge')).not.toBeNull();
    expect(screen.queryByText('5 dias de atraso')).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: ANY_BAR_NAME })).not.toBeInTheDocument();
  });
});
