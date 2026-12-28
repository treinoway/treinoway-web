import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen, waitFor, within } from '../../test/test-utils';
import Collaborators from './Collaborators';
import { CollaborationProvider } from '../../contexts/CollaborationContext';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { apiError, makeActivity, makeCollaborator } from '../../test/collaborationFixtures';
import { callsTo, cursorOf, mockCollaboratorsServer, signedInAs } from '../../test/collaboratorsServer';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const BRUNO = makeCollaborator();
const ACTIVITY_PATH = '/trainer/collaborators/c-1/activity';
const UPDATED = makeActivity({ id: 'a-1', actionLabel: 'Alterou · Alunos', studentName: 'Maria Souza', createdAt: '2026-12-08T13:30:00.000Z' });
const DENIED = makeActivity({
  id: 'a-2',
  area: 'finance',
  verb: 'update',
  statusCode: 403,
  actionLabel: 'Tentou alterar sem permissão · Financeiro',
  studentId: null,
  studentName: null,
  createdAt: '2026-12-08T12:10:00.000Z',
});
const ACCEPTED = makeActivity({
  id: 'a-3',
  kind: 'membership',
  event: 'accepted',
  area: null,
  verb: null,
  statusCode: null,
  actionLabel: 'Aceitou o convite',
  studentId: null,
  studentName: null,
  createdAt: '2026-12-02T12:00:00.000Z',
});

// Answers the activity log of Bruno page by page: the first page, then (cursor "cur-2") the last one.
const pagedActivity = (cursor) => Promise.resolve({
  data: cursor === 'cur-2'
    ? { items: [ACCEPTED], nextCursor: null }
    : { items: [UPDATED, DENIED], nextCursor: 'cur-2' },
});

// Renders /colaboradores inside the collaboration provider.
const renderPage = () => render(
  <MemoryRouter initialEntries={['/colaboradores']}>
    <CollaborationProvider>
      <Routes>
        <Route path="/colaboradores" element={<Collaborators />} />
      </Routes>
    </CollaborationProvider>
  </MemoryRouter>,
);

// Opens "Ver atividade" from Bruno's row menu and returns the Drawer.
const openActivity = async (user) => {
  const row = await screen.findByRole('row', { name: /Bruno Lima/ });
  await user.click(within(row).getByRole('button', { name: /^Ações/ }));
  await user.click(screen.getByRole('button', { name: 'Ver atividade' }));
  return screen.findByRole('dialog');
};

// Timeline steps of the drawer, in order.
const timelineItems = (drawer) => within(drawer.querySelector('.timeline')).getAllByRole('listitem');

describe('Collaborators — activity Drawer (criterion 21a)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(useAuth).mockReturnValue(signedInAs({ roles: ['TRAINER'], tier: 'DIAMOND' }));
    mockCollaboratorsServer(api, { team: [BRUNO], activity: { 'c-1': pagedActivity } });
  });

  it("opens a DS Drawer about the collaborator and reads the first page of the log", async () => {
    const user = userEvent.setup();
    renderPage();

    const drawer = await openActivity(user);

    expect(drawer).toHaveClass('ds-drawer');
    expect(drawer).toHaveTextContent('Bruno Lima');
    await waitFor(() => expect(callsTo(api.get, ACTIVITY_PATH)).toHaveLength(1));
    const [url, config] = callsTo(api.get, ACTIVITY_PATH)[0];
    expect(cursorOf(url, config)).toBeNull();
  });

  it('shows each entry in a DS Timeline with its action label, the student name and the date/time, newest first', async () => {
    const user = userEvent.setup();
    renderPage();

    const drawer = await openActivity(user);
    await within(drawer).findByText('Alterou · Alunos');

    const timeline = drawer.querySelector('.timeline');
    expect(timeline).not.toBeNull();
    const [updated, denied] = timelineItems(drawer);
    expect(updated).toHaveTextContent('Alterou · Alunos');
    expect(updated).toHaveTextContent('Maria Souza');
    expect(updated).toHaveTextContent(/\d{1,2}[:h]\d{2}/);
    expect(denied).toHaveTextContent('Tentou alterar sem permissão · Financeiro');
    expect(denied).toHaveTextContent(/\d{1,2}[:h]\d{2}/);
  });

  it('marks a denied attempt apart from the allowed actions', async () => {
    const user = userEvent.setup();
    renderPage();

    const drawer = await openActivity(user);
    await within(drawer).findByText('Alterou · Alunos');

    const [updated, denied] = timelineItems(drawer);
    expect(denied).toHaveClass('timeline__item--expired');
    expect(updated).not.toHaveClass('timeline__item--expired');
  });

  it('loads the next page by cursor with "Carregar mais" and appends it', async () => {
    const user = userEvent.setup();
    renderPage();

    const drawer = await openActivity(user);
    await user.click(await within(drawer).findByRole('button', { name: 'Carregar mais' }));

    expect(await within(drawer).findByText('Aceitou o convite')).toBeInTheDocument();
    const calls = callsTo(api.get, ACTIVITY_PATH);
    expect(calls).toHaveLength(2);
    expect(cursorOf(calls[1][0], calls[1][1])).toBe('cur-2');
    expect(timelineItems(drawer).map((item) => item.textContent)).toEqual([
      expect.stringContaining('Alterou · Alunos'),
      expect.stringContaining('Tentou alterar sem permissão · Financeiro'),
      expect.stringContaining('Aceitou o convite'),
    ]);
    expect(within(drawer).queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument();
  });

  it('shows a DS EmptyBlock, and no Timeline, when the collaborator has no activity', async () => {
    const user = userEvent.setup();
    mockCollaboratorsServer(api, {
      team: [BRUNO],
      activity: { 'c-1': () => Promise.resolve({ data: { items: [], nextCursor: null } }) },
    });
    renderPage();

    const drawer = await openActivity(user);

    await waitFor(() => expect(drawer.querySelector('.empty-block')).not.toBeNull());
    const emptyBlock = drawer.querySelector('.empty-block');
    expect(emptyBlock).toBeVisible();
    expect(drawer.querySelector('.timeline')).toBeNull();
    expect(within(drawer).queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument();
  });

  it('shows the API message when the log fails to load', async () => {
    const user = userEvent.setup();
    mockCollaboratorsServer(api, {
      team: [BRUNO],
      activity: { 'c-1': () => Promise.reject(apiError(404, 'collaborator.notFound', 'Colaborador não encontrado.')) },
    });
    renderPage();

    const drawer = await openActivity(user);

    expect(await within(drawer).findByText('Colaborador não encontrado.')).toBeInTheDocument();
  });

  it('closes with "Fechar"', async () => {
    const user = userEvent.setup();
    renderPage();

    const drawer = await openActivity(user);
    await user.click(within(drawer).getByRole('button', { name: 'Fechar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
