import { act, renderHook } from '../test/test-utils';
import useStudentImport from './useStudentImport';
import api from '../api/axios';

vi.mock('../api/axios', () => ({
  default: { post: vi.fn() },
}));

const IMPORT_URL = '/trainer/imported-students';

// One preview row as the service returns it, with the given PrimeCoaching plan status.
const row = (email, status) => ({
  email,
  fullName: `Nome ${email}`,
  firstName: 'Nome',
  lastName: email,
  plan: 'Mensal',
  status,
  expirationDate: '2026-12-31',
  row: 2,
});

const PREVIEW = {
  students: [
    row('ativo@x.com', 'Ativo'),
    row('pausado@x.com', 'Pausado'),
    row('concluido@x.com', 'Concluído'),
    row('concluido-espacos@x.com', '  Concluído '),
    row('sem-status@x.com', null),
  ],
  summary: { total: 5 },
};

const FILE = new File(['xlsx'], 'alunos.xlsx');

// Renders the hook, picks the file and loads the preview above.
const renderWithPreview = async () => {
  const hook = renderHook(() => useStudentImport(vi.fn()));
  api.post.mockResolvedValueOnce({ data: PREVIEW });
  act(() => {
    hook.result.current.open();
    hook.result.current.selectStep('upload');
    hook.result.current.selectFile(FILE);
  });
  await act(async () => {
    await hook.result.current.submitPreview({ preventDefault: vi.fn() });
  });
  return hook;
};

// Sorted e-mails currently selected in the hook.
const selected = (result) => [...result.current.selectedEmails].sort();

describe('useStudentImport — finished (Concluído) plans', () => {
  beforeEach(() => {
    vi.mocked(api.post).mockReset();
  });

  it('pre-selects Ativo, Pausado and null-status rows but not Concluído ones (trimmed)', async () => {
    const { result } = await renderWithPreview();

    expect(selected(result)).toEqual(['ativo@x.com', 'pausado@x.com', 'sem-status@x.com']);
  });

  it('a Concluído student can be ticked and is then sent by importSelected', async () => {
    const { result } = await renderWithPreview();
    act(() => result.current.toggleStudent('concluido@x.com'));
    expect(result.current.selectedEmails.has('concluido@x.com')).toBe(true);
    api.post.mockResolvedValueOnce({ data: { imported: [], skipped: [] } });

    await act(async () => {
      await result.current.importSelected();
    });

    const body = api.post.mock.calls.at(-1)[1];
    expect(api.post.mock.calls.at(-1)[0]).toBe(IMPORT_URL);
    expect(body.students.map((s) => s.email).sort()).toEqual([
      'ativo@x.com', 'concluido@x.com', 'pausado@x.com', 'sem-status@x.com',
    ]);
  });

  it('select-all still selects finished students', async () => {
    const { result } = await renderWithPreview();

    act(() => result.current.toggleAll());
    expect(result.current.selectedEmails.size).toBe(0);

    act(() => result.current.toggleAll());
    expect(selected(result)).toEqual([
      'ativo@x.com', 'concluido-espacos@x.com', 'concluido@x.com', 'pausado@x.com', 'sem-status@x.com',
    ]);
  });
});
