import userEvent from '@testing-library/user-event';
import { render, screen, waitFor } from '../../test/test-utils';
import ImportedStudentsPanel from './ImportedStudentsPanel';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';

vi.mock('../../contexts/ToastContext', () => ({
  useToast: vi.fn(),
}));

// why: rendering hundreds of rows is slow in jsdom; a chunk of 2 exercises the same split and merge (the real 100 is asserted in constants/importedStudent.test.js).
vi.mock('../../constants/importedStudent', async (importOriginal) => ({
  ...(await importOriginal()),
  INVITE_CHUNK_SIZE: 2,
}));

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const LIST_URL = '/trainer/imported-students';
const INVITE_URL = '/trainer/imported-students/invite';

// Builds an ImportedStudent as the service returns it.
const buildImported = (i, overrides = {}) => ({
  id: `imp-${i}`,
  email: `aluno${i}@example.com`,
  fullName: `Aluno ${i}`,
  firstName: null,
  lastName: null,
  plan: 'Mensal',
  externalStatus: null,
  expirationDate: null,
  source: 'primecoaching',
  status: 'not_invited',
  inviteId: null,
  inviteError: null,
  invitedAt: null,
  createdAt: '2026-12-17T10:00:00.000Z',
  ...overrides,
});

// Mocks GET /trainer/imported-students with the given items.
const mockList = (items) => {
  api.get.mockImplementation((url) => Promise.resolve({ data: url === LIST_URL ? { items } : {} }));
};

// Service answer that invites every id of the request body.
const inviteAll = (url, body) => Promise.resolve({
  data: { results: url === INVITE_URL ? body.ids.map((id) => ({ id, outcome: 'invited' })) : [] },
});

describe('ImportedStudentsPanel — select all and chunked invites', () => {
  let showToast;

  beforeEach(() => {
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    api.get.mockReset();
    api.post.mockReset();
  });

  it('"Selecionar todos" selects only the rows that can be invited, and then clears the selection', async () => {
    const user = userEvent.setup();
    mockList([buildImported(1), buildImported(2), buildImported(3, { status: 'invited' }), buildImported(4, { status: 'failed' })]);
    render(<ImportedStudentsPanel />);
    await screen.findByText('Aluno 1');

    const toggle = screen.getByRole('button', { name: /^selecionar todos$/i });
    expect(toggle).toHaveClass('btn', 'btn--ghost');
    await user.click(toggle);

    expect(screen.getByRole('checkbox', { name: /selecionar aluno 1/i })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /selecionar aluno 2/i })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /selecionar aluno 4/i })).toBeChecked();
    expect(screen.queryByRole('checkbox', { name: /selecionar aluno 3/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^enviar convite \(3\)$/i })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: /^limpar seleção$/i }));

    expect(screen.getByRole('button', { name: /^enviar convite \(0\)$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^selecionar todos$/i })).toBeInTheDocument();
  });

  it('hides "Selecionar todos" when no row can be invited', async () => {
    mockList([buildImported(1, { status: 'invited' })]);
    render(<ImportedStudentsPanel />);
    await screen.findByText('Aluno 1');

    expect(screen.queryByRole('button', { name: /selecionar todos/i })).not.toBeInTheDocument();
  });

  it('sends the invites in sequential requests of at most INVITE_CHUNK_SIZE ids and toasts the merged summary', async () => {
    const user = userEvent.setup();
    mockList(Array.from({ length: 5 }, (_, i) => buildImported(i)));
    api.post.mockImplementation(inviteAll);
    render(<ImportedStudentsPanel />);
    await screen.findByText('Aluno 0');

    await user.click(screen.getByRole('button', { name: /^selecionar todos$/i }));
    await user.click(screen.getByRole('button', { name: /^enviar convite \(5\)$/i }));

    await waitFor(() => {
      expect(showToast).toHaveBeenCalledWith('5 convites enviados.', 'success');
    });
    const sizes = api.post.mock.calls.map(([url, body]) => {
      expect(url).toBe(INVITE_URL);
      return body.ids.length;
    });
    expect(sizes).toEqual([2, 2, 1]);
    expect(api.post.mock.calls[1][1].ids[0]).toBe('imp-2');
    expect(showToast).toHaveBeenCalledTimes(1);
  });

  it('a failed chunk toasts the error, keeps only the unsent ids selected and reloads the list', async () => {
    const user = userEvent.setup();
    mockList(Array.from({ length: 3 }, (_, i) => buildImported(i)));
    api.post
      .mockImplementationOnce(inviteAll)
      .mockRejectedValueOnce({ userMessage: 'Falha ao enviar convites.' });
    render(<ImportedStudentsPanel />);
    await screen.findByText('Aluno 0');
    const loadsBefore = api.get.mock.calls.length;

    await user.click(screen.getByRole('button', { name: /^selecionar todos$/i }));
    await user.click(screen.getByRole('button', { name: /^enviar convite \(3\)$/i }));

    await waitFor(() => {
      expect(showToast).toHaveBeenCalledWith('Falha ao enviar convites.', 'error');
    });
    expect(api.post).toHaveBeenCalledTimes(2);
    await waitFor(() => {
      expect(api.get.mock.calls.length).toBeGreaterThan(loadsBefore);
    });
    expect(await screen.findByRole('button', { name: /^enviar convite \(1\)$/i })).toBeEnabled();
  });
});
