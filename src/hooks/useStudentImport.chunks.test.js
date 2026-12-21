import { act, renderHook } from '../test/test-utils';
import useStudentImport from './useStudentImport';
import api from '../api/axios';

vi.mock('../api/axios', () => ({
  default: { post: vi.fn() },
}));

const IMPORT_URL = '/trainer/imported-students';

// Preview with `count` importable rows (a0@x.com … a{count-1}@x.com).
const buildPreview = (count) => ({
  students: Array.from({ length: count }, (_, i) => ({ email: `a${i}@x.com`, fullName: `Aluno ${i}` })),
  summary: { total: count, duplicateEmails: 0 },
});

// Service answer that imports every student of the request body.
const importAll = (_url, body) => Promise.resolve({
  data: { imported: body.students.map((s) => ({ id: s.email })), skipped: [] },
});

// Renders the hook and loads the given preview.
const renderWithPreview = async (preview, options) => {
  const showToast = vi.fn();
  const hook = renderHook(() => useStudentImport(showToast, options));
  api.post.mockResolvedValueOnce({ data: preview });
  act(() => {
    hook.result.current.open();
    hook.result.current.selectFile(new File(['x'], 'a.xlsx'));
  });
  await act(async () => {
    await hook.result.current.submitPreview({ preventDefault: vi.fn() });
  });
  api.post.mockClear();
  return { ...hook, showToast };
};

describe('useStudentImport — chunked import', () => {
  beforeEach(() => {
    vi.mocked(api.post).mockReset();
  });

  it('sends the selection in sequential requests of at most 500 students and toasts the merged total', async () => {
    const onImported = vi.fn();
    const { result, showToast } = await renderWithPreview(buildPreview(1201), { onImported });
    api.post.mockImplementation(importAll);

    await act(async () => {
      await result.current.importSelected();
    });

    const sizes = api.post.mock.calls.map(([url, body]) => {
      expect(url).toBe(IMPORT_URL);
      expect(body.source).toBe('primecoaching');
      return body.students.length;
    });
    expect(sizes).toEqual([500, 500, 201]);
    expect(api.post.mock.calls[1][1].students[0].email).toBe('a500@x.com');
    expect(showToast).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith('1201 alunos importados.', 'success');
    expect(result.current.isOpen).toBe(false);
    expect(onImported).toHaveBeenCalledTimes(1);
  });

  it('merges the skipped students of every chunk, telling invalid e-mails apart', async () => {
    const { result, showToast } = await renderWithPreview(buildPreview(600));
    api.post
      .mockResolvedValueOnce({
        data: {
          imported: [{ id: '1' }],
          skipped: [{ email: 'a1@x.com', reason: 'linked' }, { email: 'a2@x.com', reason: 'invalid' }],
        },
      })
      .mockResolvedValueOnce({
        data: { imported: [{ id: '2' }], skipped: [{ email: 'a501@x.com', reason: 'imported' }] },
      });

    await act(async () => {
      await result.current.importSelected();
    });

    expect(api.post).toHaveBeenCalledTimes(2);
    expect(showToast).toHaveBeenCalledWith(
      '2 alunos importados, 2 pulados (já cadastrados), 1 com e-mail inválido.',
      'success',
    );
  });

  it('shows only the invalid e-mail count when every skipped student had a malformed e-mail', async () => {
    const { result, showToast } = await renderWithPreview(buildPreview(3));
    api.post.mockResolvedValueOnce({
      data: { imported: [{ id: '1' }], skipped: [{ email: 'a1', reason: 'invalid' }, { email: 'a2', reason: 'invalid' }] },
    });

    await act(async () => {
      await result.current.importSelected();
    });

    expect(showToast).toHaveBeenCalledWith('1 aluno importado, 2 com e-mail inválido.', 'success');
  });

  it('stops at a failed chunk, keeps the modal open and deselects the students already sent', async () => {
    const onImported = vi.fn();
    const { result, showToast } = await renderWithPreview(buildPreview(700), { onImported });
    api.post
      .mockImplementationOnce(importAll)
      .mockRejectedValueOnce({ userMessage: 'Falha ao importar.' });

    await act(async () => {
      await result.current.importSelected();
    });

    expect(api.post).toHaveBeenCalledTimes(2);
    expect(showToast).toHaveBeenCalledWith('Falha ao importar.', 'error');
    expect(result.current.isOpen).toBe(true);
    expect(result.current.step).toBe('preview');
    expect(result.current.selectedEmails.size).toBe(200);
    expect(result.current.selectedEmails.has('a0@x.com')).toBe(false);
    expect(result.current.selectedEmails.has('a500@x.com')).toBe(true);
    expect(result.current.loading).toBe(false);
    expect(onImported).not.toHaveBeenCalled();
  });
});
