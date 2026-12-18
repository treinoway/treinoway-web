import userEvent from '@testing-library/user-event';
import { render, screen, waitFor, within } from '../../test/test-utils';
import ImportedStudentsPanel from './ImportedStudentsPanel';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';

vi.mock('../../contexts/ToastContext', () => ({
  useToast: vi.fn(),
}));

vi.mock('../../api/axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const LIST_URL = '/trainer/imported-students';
const INVITE_URL = '/trainer/imported-students/invite';
const CAP_EXCEEDED_TEXT =
  'Você atingiu o limite de alunos do seu plano. Faça upgrade para adicionar mais alunos.';

// Builds an ImportedStudent as the service returns it.
const buildImported = (overrides = {}) => ({
  id: 'imp-1',
  email: 'ana@example.com',
  fullName: 'Ana Souza',
  firstName: 'Ana',
  lastName: 'Souza',
  plan: 'Trimestral',
  externalStatus: 'Entregue',
  expirationDate: '2027-03-01',
  source: 'primecoaching',
  status: 'not_invited',
  inviteId: null,
  inviteError: null,
  invitedAt: null,
  createdAt: '2026-12-17T10:00:00.000Z',
  ...overrides,
});

const ana = buildImported();
const bruno = buildImported({ id: 'imp-2', email: 'bruno@example.com', fullName: 'Bruno Lima', firstName: 'Bruno', lastName: 'Lima' });
const carla = buildImported({
  id: 'imp-3',
  email: 'carla@example.com',
  fullName: 'Carla Dias',
  firstName: 'Carla',
  lastName: 'Dias',
  status: 'invited',
  inviteId: 'inv-9',
  invitedAt: '2026-12-17T11:00:00.000Z',
});
const diego = buildImported({
  id: 'imp-4',
  email: 'diego@example.com',
  fullName: 'Diego Rocha',
  firstName: 'Diego',
  lastName: 'Rocha',
  status: 'failed',
  inviteError: 'platformPlan.studentCapExceeded',
});

// Mocks GET /trainer/imported-students with the given lists, one per call (the last one repeats).
const mockList = (...lists) => {
  let call = 0;
  api.get.mockImplementation((url) => {
    if (url !== LIST_URL) return Promise.resolve({ data: {} });
    const items = lists[Math.min(call, lists.length - 1)];
    call += 1;
    return Promise.resolve({ data: { items } });
  });
};

// Returns the table row that shows the given text.
const rowOf = (text) => screen.getAllByRole('row').find((row) => within(row).queryByText(text));

// Opens the row menu of an imported student and picks "Remover".
const chooseRemove = async (user, name) => {
  await user.click(screen.getByRole('button', { name: new RegExp(`ações de ${name}`, 'i') }));
  await user.click(screen.getByRole('button', { name: /^remover$/i }));
};

describe('ImportedStudentsPanel', () => {
  let showToast;

  beforeEach(() => {
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    api.get.mockReset();
    api.post.mockReset();
    api.delete.mockReset();
    mockList([ana, bruno, carla, diego]);
  });

  it('C13 shows the loading state while the imported students are fetched', () => {
    api.get.mockImplementation(() => new Promise(() => {}));
    render(<ImportedStudentsPanel />);
    expect(screen.getByText('Carregando...')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('C13 fetches GET /trainer/imported-students on mount', async () => {
    render(<ImportedStudentsPanel />);
    await screen.findByText('Ana Souza');
    expect(api.get.mock.calls.some(([url]) => url === LIST_URL)).toBe(true);
  });

  it('C13 shows the design-system empty block when nothing was imported', async () => {
    mockList([]);
    const { container } = render(<ImportedStudentsPanel />);

    const title = await screen.findByRole('heading', { name: /nenhum aluno importado/i });
    expect(container.querySelector('.empty-block')).toContainElement(title);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /enviar convite/i })).not.toBeInTheDocument();
  });

  it('C13 shows the load error as an alert', async () => {
    const err = new Error('boom');
    err.userMessage = 'Não foi possível carregar.';
    api.get.mockRejectedValue(err);
    render(<ImportedStudentsPanel />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar.');
  });

  it('C13 renders the imported students in a design-system ListTable inside a table card', async () => {
    const { container } = render(<ImportedStudentsPanel />);
    await screen.findByText('Ana Souza');

    const table = screen.getByRole('table');
    expect(table).toHaveClass('library-table');
    expect(container.querySelector('.table-card')).toContainElement(table);
    expect(rowOf('Ana Souza')).toHaveClass('library-table__row');
    expect(within(rowOf('Ana Souza')).getByText('ana@example.com')).toBeInTheDocument();
  });

  it('C13 shows a status Badge per row: Não convidado, Convidado, Não enviado', async () => {
    render(<ImportedStudentsPanel />);
    await screen.findByText('Ana Souza');

    expect(within(rowOf('Ana Souza')).getByText('Não convidado')).toHaveClass('badge');
    expect(within(rowOf('Carla Dias')).getByText('Convidado')).toHaveClass('badge');
    expect(within(rowOf('Diego Rocha')).getByText('Não enviado')).toHaveClass('badge');
  });

  it('C13 shows the translated reason of a failed invite on its row', async () => {
    render(<ImportedStudentsPanel />);
    await screen.findByText('Diego Rocha');

    expect(within(rowOf('Diego Rocha')).getByText(CAP_EXCEEDED_TEXT)).toBeInTheDocument();
    expect(within(rowOf('Ana Souza')).queryByText(CAP_EXCEEDED_TEXT)).not.toBeInTheDocument();
  });

  it('C13 rows are selectable with a checkbox named after the student', async () => {
    const user = userEvent.setup();
    render(<ImportedStudentsPanel />);
    await screen.findByText('Ana Souza');

    const checkbox = within(rowOf('Ana Souza')).getByRole('checkbox', { name: /selecionar ana souza/i });
    expect(checkbox).not.toBeChecked();
    await user.click(checkbox);
    expect(checkbox).toBeChecked();
  });

  it('C13 "Enviar convite (0)" is the primary button and is disabled with nothing selected', async () => {
    render(<ImportedStudentsPanel />);
    await screen.findByText('Ana Souza');

    const button = screen.getByRole('button', { name: /^enviar convite \(0\)$/i });
    expect(button).toHaveClass('btn--primary');
    expect(button).toBeDisabled();
  });

  it('C13 the invite button counts the selected rows and enables', async () => {
    const user = userEvent.setup();
    render(<ImportedStudentsPanel />);
    await screen.findByText('Ana Souza');

    await user.click(screen.getByRole('checkbox', { name: /selecionar ana souza/i }));
    await user.click(screen.getByRole('checkbox', { name: /selecionar bruno lima/i }));

    const button = screen.getByRole('button', { name: /^enviar convite \(2\)$/i });
    expect(button).toHaveClass('btn--primary');
    expect(button).toBeEnabled();
  });

  it('C13 sends the selected ids, shows the summary toast and updates the row statuses', async () => {
    const user = userEvent.setup();
    mockList(
      [ana, bruno, carla, diego],
      [
        { ...ana, status: 'invited', inviteId: 'inv-1', invitedAt: '2026-12-17T12:00:00.000Z' },
        { ...bruno, status: 'failed', inviteError: 'platformPlan.studentCapExceeded' },
        carla,
        diego,
      ],
    );
    api.post.mockImplementation((url) => {
      if (url === INVITE_URL) {
        return Promise.resolve({
          data: {
            results: [
              { id: 'imp-1', outcome: 'invited' },
              { id: 'imp-2', outcome: 'failed', messageCode: 'platformPlan.studentCapExceeded' },
            ],
          },
        });
      }
      return Promise.resolve({ data: {} });
    });
    render(<ImportedStudentsPanel />);
    await screen.findByText('Ana Souza');

    await user.click(screen.getByRole('checkbox', { name: /selecionar ana souza/i }));
    await user.click(screen.getByRole('checkbox', { name: /selecionar bruno lima/i }));
    await user.click(screen.getByRole('button', { name: /^enviar convite \(2\)$/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(INVITE_URL, { ids: ['imp-1', 'imp-2'] });
    });
    await waitFor(() => {
      expect(showToast).toHaveBeenCalledWith(
        expect.stringMatching(/1 convite enviado.*1 não enviado/i),
        expect.any(String),
      );
    });
    await waitFor(() => {
      expect(within(rowOf('Ana Souza')).getByText('Convidado')).toHaveClass('badge');
    });
    expect(within(rowOf('Bruno Lima')).getByText('Não enviado')).toHaveClass('badge');
    expect(within(rowOf('Bruno Lima')).getByText(CAP_EXCEEDED_TEXT)).toBeInTheDocument();
  });

  it('C13 pluralizes the summary toast when every invite goes out', async () => {
    const user = userEvent.setup();
    api.post.mockResolvedValue({
      data: { results: [{ id: 'imp-1', outcome: 'invited' }, { id: 'imp-2', outcome: 'invited' }] },
    });
    render(<ImportedStudentsPanel />);
    await screen.findByText('Ana Souza');

    await user.click(screen.getByRole('checkbox', { name: /selecionar ana souza/i }));
    await user.click(screen.getByRole('checkbox', { name: /selecionar bruno lima/i }));
    await user.click(screen.getByRole('button', { name: /^enviar convite \(2\)$/i }));

    await waitFor(() => {
      expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/2 convites enviados/i), 'success');
    });
  });

  it('C13 shows an error toast when sending the invites fails', async () => {
    const user = userEvent.setup();
    const err = new Error('boom');
    err.userMessage = 'Falha ao enviar convites.';
    api.post.mockRejectedValue(err);
    render(<ImportedStudentsPanel />);
    await screen.findByText('Ana Souza');

    await user.click(screen.getByRole('checkbox', { name: /selecionar ana souza/i }));
    await user.click(screen.getByRole('button', { name: /^enviar convite \(1\)$/i }));

    await waitFor(() => {
      expect(showToast).toHaveBeenCalledWith('Falha ao enviar convites.', 'error');
    });
    expect(within(rowOf('Ana Souza')).getByText('Não convidado')).toBeInTheDocument();
  });

  it('C14 the row menu offers "Remover", which opens the design-system confirm dialog', async () => {
    const user = userEvent.setup();
    render(<ImportedStudentsPanel />);
    await screen.findByText('Ana Souza');

    await chooseRemove(user, 'Ana Souza');

    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveClass('ds-dialog');
    expect(dialog).toHaveTextContent(/ana souza/i);
    expect(api.delete).not.toHaveBeenCalled();
  });

  it('C14 confirming removes the imported student via DELETE and the row disappears', async () => {
    const user = userEvent.setup();
    api.delete.mockResolvedValue({ data: null });
    render(<ImportedStudentsPanel />);
    await screen.findByText('Ana Souza');

    await chooseRemove(user, 'Ana Souza');
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: /^remover$/i }));

    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith('/trainer/imported-students/imp-1');
    });
    await waitFor(() => expect(screen.queryByText('Ana Souza')).not.toBeInTheDocument());
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByText('Bruno Lima')).toBeInTheDocument();
  });

  it('C14 cancelling the confirm dialog keeps the row and calls nothing', async () => {
    const user = userEvent.setup();
    render(<ImportedStudentsPanel />);
    await screen.findByText('Ana Souza');

    await chooseRemove(user, 'Ana Souza');
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: /^cancelar$/i }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(api.delete).not.toHaveBeenCalled();
    expect(screen.getByText('Ana Souza')).toBeInTheDocument();
  });

  it('C14 keeps the row and shows an error toast when the removal fails', async () => {
    const user = userEvent.setup();
    const err = new Error('boom');
    err.userMessage = 'Não foi possível remover.';
    api.delete.mockRejectedValue(err);
    render(<ImportedStudentsPanel />);
    await screen.findByText('Ana Souza');

    await chooseRemove(user, 'Ana Souza');
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: /^remover$/i }));

    await waitFor(() => {
      expect(showToast).toHaveBeenCalledWith('Não foi possível remover.', 'error');
    });
    expect(screen.getByText('Ana Souza')).toBeInTheDocument();
  });
});
