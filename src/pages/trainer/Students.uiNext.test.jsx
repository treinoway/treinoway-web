import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { render, screen, waitFor, within } from '../../test/test-utils';
import Students from './Students';
import api from '../../api/axios';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { UiVersionProvider } from '../../contexts/UiVersionContext';
import { UI_VERSIONS, UI_VERSION_STORAGE_KEY } from '../../utils/uiVersion';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../../hooks/useOnboardingStatus', () => ({ markOnboardingStepOptimistic: vi.fn() }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 20;
const FILTER_LABELS = ['Todos', 'Ativos', 'Pendentes', 'Atenção'];

const TRAINER_AUTH = {
  user: { id: 'trainer-1', roles: ['TRAINER'] },
  isAdmin: false,
  hasRole: (role) => role.toUpperCase() === 'TRAINER',
};

// Builds one student of the roster, active and with 9 of 13 workouts done unless overridden.
const makeStudent = (overrides = {}) => ({
  id: 's-ana',
  firstName: 'Ana',
  lastName: 'Silva',
  email: 'ana@example.com',
  billingStatus: 'ok',
  adherence: 69.2,
  adherenceCompleted: 9,
  adherenceExpected: 13,
  lastWorkoutAt: new Date(Date.now() - 3 * DAY_MS).toISOString(),
  blockers: [],
  blockersLabel: [],
  ...overrides,
});

const ANA = makeStudent();
const DIEGO = makeStudent({ id: 's-diego', firstName: 'Diego', lastName: 'Farias', email: 'diego@example.com' });
const BRUNO = makeStudent({
  id: 's-bruno', firstName: 'Bruno', lastName: 'Costa', email: 'bruno@example.com', billingStatus: 'due_soon',
});
const CARLA = makeStudent({
  id: 's-carla',
  firstName: 'Carla',
  lastName: 'Lima',
  email: 'carla@example.com',
  billingStatus: 'overdue',
  blockers: ['payment_overdue'],
  blockersLabel: ['Pagamento em atraso'],
});
const ROSTER = [DIEGO, CARLA, ANA, BRUNO];

const showToast = vi.fn();

// Answers the roster request with `students` and any other GET with an empty list.
const mockRoster = (students) => {
  api.get.mockImplementation((url) => Promise.resolve({ data: url === '/trainer/students' ? students : [] }));
};

// Shows the current path so navigation can be asserted through the router.
const LocationProbe = () => <output aria-label="location">{useLocation().pathname}</output>;

// Renders Meus alunos at `route`, in the look stored in this browser.
const renderPage = (route = '/trainer/students') => render(
  <UiVersionProvider>
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        <Route path="/trainer/students" element={<Students />} />
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>
  </UiVersionProvider>,
);

// Waits for the group of numbers that filters the list.
const findFilters = () => screen.findByRole('group', { name: /^Filtrar/ });

// Returns the number button of the status called `label`.
const filterButton = (label) => within(screen.getByRole('group', { name: /^Filtrar/ }))
  .getByRole('button', { name: new RegExp(label) });

// Reads the count shown in the number button of the status called `label`.
const filterCount = (label) => Number(filterButton(label).textContent.match(/\d+/)?.[0]);

// Lists the labels of the pressed number buttons.
const pressedFilters = () => FILTER_LABELS.filter(
  (label) => filterButton(label).getAttribute('aria-pressed') === 'true',
);

// Lists the first names on the list, in display order.
const listedNames = () => screen.queryAllByRole('button', { name: /Ver perfil/ })
  .map((button) => button.textContent.split(' ')[0]);

// Returns the row of the student whose full name is `name`.
const rowOf = (name) => screen.getByRole('button', { name: new RegExp(`${name}.*Ver perfil|Ver perfil de ${name}`) })
  .closest('[role="row"], tr');

// Returns the cell of the student `name` under the column header `column`.
const cellOf = (name, column) => {
  const headers = screen.getAllByRole('columnheader').map((header) => header.textContent.trim());
  expect(headers).toContain(column);
  return within(rowOf(name)).getAllByRole('cell')[headers.indexOf(column)];
};

describe('Meus alunos in the next look', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem(UI_VERSION_STORAGE_KEY, UI_VERSIONS.NEXT);
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(useAuth).mockReturnValue(TRAINER_AUTH);
    mockUseCollaboration.mockReturnValue(notActing());
    mockRoster(ROSTER);
  });

  afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.ui;
  });

  it('shows the four numbers as toggle buttons with their counts, "Todos" pressed', async () => {
    renderPage();
    const group = await findFilters();

    expect(within(group).getAllByRole('button')).toHaveLength(4);
    expect(FILTER_LABELS.map(filterCount)).toEqual([4, 2, 1, 1]);
    FILTER_LABELS.forEach((label) => expect(filterButton(label)).toHaveAttribute('aria-pressed'));
    expect(pressedFilters()).toEqual(['Todos']);
  });

  it('filters the list by the pressed number and keeps the counts of the whole roster', async () => {
    const user = userEvent.setup();
    renderPage();
    await findFilters();

    await user.click(filterButton('Ativos'));
    expect(pressedFilters()).toEqual(['Ativos']);
    expect(listedNames()).toEqual(['Ana', 'Diego']);

    await user.click(filterButton('Pendentes'));
    expect(pressedFilters()).toEqual(['Pendentes']);
    expect(listedNames()).toEqual(['Bruno']);
    expect(FILTER_LABELS.map(filterCount)).toEqual([4, 2, 1, 1]);

    await user.click(filterButton('Todos'));
    expect(listedNames()).toEqual(['Ana', 'Bruno', 'Carla', 'Diego']);
  });

  it('presses the number of ?status= and ignores an unknown status', async () => {
    const { unmount } = renderPage('/trainer/students?status=vencido');
    await findFilters();
    expect(pressedFilters()).toEqual(['Atenção']);
    expect(listedNames()).toEqual(['Carla']);
    unmount();

    renderPage('/trainer/students?status=qualquer');
    await findFilters();
    expect(pressedFilters()).toEqual(['Todos']);
  });

  it('has no second status filter and keeps the page tabs', async () => {
    renderPage();
    await findFilters();

    expect(screen.queryByRole('tablist', { name: 'Filtrar por status' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Alunos', 'Convites']);
    FILTER_LABELS.forEach((label) => {
      expect(screen.getAllByRole('button', { name: new RegExp(label) })).toHaveLength(1);
    });
  });

  it('combines the search with the pressed number and says when nothing matches', async () => {
    const user = userEvent.setup();
    renderPage();
    await findFilters();
    await user.click(filterButton('Ativos'));

    const search = screen.getByLabelText('Buscar alunos');
    await user.type(search, 'DIEGO@');
    expect(listedNames()).toEqual(['Diego']);

    await user.clear(search);
    await user.type(search, 'bruno');
    expect(listedNames()).toEqual([]);
    expect(screen.getByText('Sem resultados')).toBeInTheDocument();
    expect(pressedFilters()).toEqual(['Ativos']);
  });

  it('sorts by name and by status', async () => {
    const user = userEvent.setup();
    renderPage();
    await findFilters();
    expect(listedNames()).toEqual(['Ana', 'Bruno', 'Carla', 'Diego']);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Ordenar alunos' }), 'Status');
    const names = listedNames();
    expect(names.slice(0, 2).sort()).toEqual(['Ana', 'Diego']);
    expect(names.slice(2)).toEqual(['Bruno', 'Carla']);
  });

  it('shows "Ativo" as plain text and keeps the badge of "Pendente" and "Vencido"', async () => {
    renderPage();
    await screen.findByText('Ana Silva');

    expect(within(cellOf('Ana Silva', 'Status')).getByText('Ativo').closest('.badge')).toBeNull();
    expect(within(cellOf('Bruno Costa', 'Status')).getByText('Pendente').closest('.badge')).not.toBeNull();
    expect(within(cellOf('Carla Lima', 'Status')).getByText('Vencido').closest('.badge')).not.toBeNull();
  });

  it('shows the blocker as plain text under the status and in the name of the open button', async () => {
    renderPage();
    await screen.findByText('Carla Lima');

    const blocker = within(cellOf('Carla Lima', 'Status')).getByText('Pagamento em atraso');
    expect(blocker.closest('.badge')).toBeNull();
    expect(screen.getAllByText('Pagamento em atraso')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Carla Lima — Pagamento em atraso. Ver perfil.' })).toBeInTheDocument();
  });

  it('draws the adherence with one stroke per planned workout and a text label', async () => {
    renderPage();
    await screen.findByText('Ana Silva');

    const cell = cellOf('Ana Silva', 'Aderência');
    const meter = within(cell).getByRole('img', { name: /9 de 13/ });
    expect(meter.querySelectorAll('.stroke-meter__stroke')).toHaveLength(13);
    expect(meter.querySelectorAll('.stroke-meter__stroke--on')).toHaveLength(9);
    expect(within(cell).getByText('69%')).toBeInTheDocument();
    expect(within(cell).getByText('9/13 treinos')).toBeInTheDocument();
  });

  it('shows "Nunca" with an empty meter, and no meter without planned workouts', async () => {
    mockRoster([
      makeStudent({ adherence: 0, adherenceCompleted: 0, adherenceExpected: 8, lastWorkoutAt: null }),
      { ...DIEGO, adherence: 0, adherenceCompleted: 0, adherenceExpected: 0 },
    ]);
    renderPage();
    await screen.findByText('Ana Silva');

    expect(within(cellOf('Ana Silva', 'Último treino')).getByText('Nunca')).toBeInTheDocument();
    const meter = within(cellOf('Ana Silva', 'Aderência')).getByRole('img', { name: /0 de 8/ });
    expect(meter.querySelectorAll('.stroke-meter__stroke--on')).toHaveLength(0);
    expect(within(cellOf('Diego Farias', 'Aderência')).queryByRole('img')).not.toBeInTheDocument();
    expect(cellOf('Diego Farias', 'Aderência')).toHaveTextContent('–');
  });

  it('opens the student from the filtered list', async () => {
    const user = userEvent.setup();
    renderPage();
    await findFilters();
    await user.click(filterButton('Atenção'));

    await user.click(screen.getByRole('button', { name: /^Carla Lima/ }));
    expect(screen.getByLabelText('location')).toHaveTextContent('/trainer/students/s-carla');
  });

  it('unlinks from the row menu only after the confirmation and updates the numbers', async () => {
    const user = userEvent.setup();
    api.delete.mockResolvedValue({ data: {} });
    renderPage();
    await findFilters();

    await user.click(screen.getByRole('button', { name: 'Ações de Bruno Costa' }));
    await user.click(screen.getByRole('button', { name: 'Desvincular' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }));
    expect(api.delete).not.toHaveBeenCalled();
    expect(filterCount('Pendentes')).toBe(1);

    await user.click(screen.getByRole('button', { name: 'Ações de Bruno Costa' }));
    await user.click(screen.getByRole('button', { name: 'Desvincular' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Desvincular' }));
    expect(api.delete).toHaveBeenCalledWith('/trainer/students/s-bruno');
    await waitFor(() => expect(filterCount('Pendentes')).toBe(0));
    expect(filterCount('Todos')).toBe(3);
    expect(listedNames()).toEqual(['Ana', 'Carla', 'Diego']);
  });

  it('lets a view-only collaborator filter and open, but not link or unlink', async () => {
    const user = userEvent.setup();
    mockUseCollaboration.mockReturnValue(
      actingAs(makeCollaboration({ permissions: makePermissions({ students: 'view' }) })),
    );
    renderPage();
    await findFilters();
    await user.click(filterButton('Pendentes'));

    expect(listedNames()).toEqual(['Bruno']);
    expect(screen.queryByRole('button', { name: /Vincular/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Ações de/ })).not.toBeInTheDocument();
  });

  it('shows the load error without numbers and loads the list on retry', async () => {
    const user = userEvent.setup();
    api.get.mockRejectedValueOnce({ userMessage: 'Sem conexão com o servidor.' });
    renderPage();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Sem conexão com o servidor.');
    expect(screen.queryByRole('group', { name: /^Filtrar/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    await findFilters();
    expect(filterCount('Todos')).toBe(4);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('reveals more students with "Ver mais" and starts over when a number is pressed', async () => {
    const user = userEvent.setup();
    mockRoster(Array.from({ length: PAGE_SIZE + 5 }, (_, index) => makeStudent({
      id: `s-${index}`, firstName: `Aluno${index}`, email: `aluno${index}@example.com`,
    })));
    renderPage();
    await findFilters();
    expect(listedNames()).toHaveLength(PAGE_SIZE);
    expect(screen.getByRole('status')).toHaveTextContent(/Mostrando 20 de 25/);

    await user.click(screen.getByRole('button', { name: 'Ver mais' }));
    expect(listedNames()).toHaveLength(PAGE_SIZE + 5);
    expect(screen.queryByRole('button', { name: 'Ver mais' })).not.toBeInTheDocument();

    await user.click(filterButton('Ativos'));
    expect(listedNames()).toHaveLength(PAGE_SIZE);
  });

  it('keeps the segmented control, the summary and the "Ativo" badge in the classic look', async () => {
    localStorage.removeItem(UI_VERSION_STORAGE_KEY);
    renderPage();
    await screen.findByText('Ana Silva');

    const segmented = screen.getByRole('tablist', { name: 'Filtrar por status' });
    expect(within(segmented).getByRole('tab', { name: 'Ativos (2)' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Resumo de alunos' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /^Filtrar/ })).not.toBeInTheDocument();
    expect(within(cellOf('Ana Silva', 'Status')).getByText('Ativo').closest('.badge')).not.toBeNull();
    expect(screen.queryByRole('img', { name: /9 de 13/ })).not.toBeInTheDocument();
  });
});
