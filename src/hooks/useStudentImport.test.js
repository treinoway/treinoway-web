import { act, renderHook } from '../test/test-utils';
import useStudentImport from './useStudentImport';
import api from '../api/axios';

vi.mock('../api/axios', () => ({
  default: { post: vi.fn() },
}));

const PREVIEW_URL = '/trainer/import/primecoaching/preview';
const IMPORT_URL = '/trainer/imported-students';

// One full preview row as the service returns it, with extra fields the import body must not carry.
const row = (email, extra = {}) => ({
  email,
  fullName: `Nome ${email}`,
  firstName: 'Nome',
  lastName: email,
  plan: 'Mensal',
  status: 'Ativo',
  expirationDate: '2026-12-31',
  phone: '11999999999',
  row: 2,
  ...extra,
});

const PREVIEW = {
  students: [
    row('ana@x.com'),
    row('dup@x.com', { duplicateEmail: true }),
    row('linked@x.com', { existing: 'linked' }),
    row(null),
    row('bia@x.com'),
  ],
  summary: { total: 5 },
};

const FILE = new File(['xlsx'], 'alunos.xlsx');

// Fake submit event whose preventDefault can be asserted.
const submitEvent = () => ({ preventDefault: vi.fn() });

// Renders the hook, opens it, picks the file and loads the preview.
const renderWithPreview = async (options) => {
  const showToast = vi.fn();
  const hook = renderHook(() => useStudentImport(showToast, options));
  api.post.mockResolvedValueOnce({ data: PREVIEW });
  act(() => {
    hook.result.current.open();
    hook.result.current.selectStep('upload');
    hook.result.current.selectFile(FILE);
  });
  await act(async () => {
    await hook.result.current.submitPreview(submitEvent());
  });
  return { ...hook, showToast };
};

describe('useStudentImport', () => {
  beforeEach(() => {
    vi.mocked(api.post).mockReset();
  });

  it('starts closed on the platform step with nothing loaded', () => {
    const { result } = renderHook(() => useStudentImport(vi.fn()));

    expect(result.current.isOpen).toBe(false);
    expect(result.current.step).toBe('platform');
    expect(result.current.loading).toBe(false);
    expect(result.current.data).toBeNull();
    expect(result.current.file).toBeNull();
    expect(result.current.selectedEmails.size).toBe(0);
  });

  it('open shows the modal and close resets every piece of state', async () => {
    const { result } = await renderWithPreview();
    expect(result.current.isOpen).toBe(true);
    expect(result.current.step).toBe('preview');

    act(() => result.current.close());

    expect(result.current.isOpen).toBe(false);
    expect(result.current.step).toBe('platform');
    expect(result.current.data).toBeNull();
    expect(result.current.file).toBeNull();
    expect(result.current.selectedEmails.size).toBe(0);
    expect(result.current.loading).toBe(false);
  });

  it('goBack goes from preview to upload and from upload to platform', async () => {
    const { result } = await renderWithPreview();

    act(() => result.current.goBack());
    expect(result.current.step).toBe('upload');

    act(() => result.current.goBack());
    expect(result.current.step).toBe('platform');
  });

  it('submitPreview does nothing without a file', async () => {
    const { result } = renderHook(() => useStudentImport(vi.fn()));
    const event = submitEvent();

    await act(async () => {
      await result.current.submitPreview(event);
    });

    expect(event.preventDefault).toHaveBeenCalled();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('submitPreview uploads the file and pre-selects only importable rows', async () => {
    const { result } = await renderWithPreview();

    expect(api.post).toHaveBeenCalledWith(PREVIEW_URL, expect.any(FormData), expect.anything());
    expect(result.current.data).toEqual(PREVIEW);
    expect(result.current.step).toBe('preview');
    expect(result.current.loading).toBe(false);
    expect([...result.current.selectedEmails].sort()).toEqual(['ana@x.com', 'bia@x.com']);
  });

  it('submitPreview error toasts the user message and stays on upload', async () => {
    const showToast = vi.fn();
    const { result } = renderHook(() => useStudentImport(showToast));
    api.post.mockRejectedValueOnce({ userMessage: 'Arquivo inválido.' });
    act(() => {
      result.current.open();
      result.current.selectStep('upload');
      result.current.selectFile(FILE);
    });

    await act(async () => {
      await result.current.submitPreview(submitEvent());
    });

    expect(showToast).toHaveBeenCalledWith('Arquivo inválido.', 'error');
    expect(result.current.step).toBe('upload');
    expect(result.current.data).toBeNull();
    expect(result.current.loading).toBe(false);
    expect(result.current.isOpen).toBe(true);
  });

  it('toggleStudent removes and re-adds one e-mail', async () => {
    const { result } = await renderWithPreview();

    act(() => result.current.toggleStudent('ana@x.com'));
    expect(result.current.selectedEmails.has('ana@x.com')).toBe(false);
    expect(result.current.selectedEmails.has('bia@x.com')).toBe(true);

    act(() => result.current.toggleStudent('ana@x.com'));
    expect(result.current.selectedEmails.has('ana@x.com')).toBe(true);
  });

  it('toggleAll clears when any is selected and selects only importable rows otherwise', async () => {
    const { result } = await renderWithPreview();
    act(() => result.current.toggleStudent('ana@x.com'));

    act(() => result.current.toggleAll());
    expect(result.current.selectedEmails.size).toBe(0);

    act(() => result.current.toggleAll());
    expect([...result.current.selectedEmails].sort()).toEqual(['ana@x.com', 'bia@x.com']);
  });

  it('importSelected posts only selected importable rows with the 7 fields, toasts, closes and calls onImported', async () => {
    const onImported = vi.fn();
    const { result, showToast } = await renderWithPreview({ onImported });
    act(() => result.current.toggleStudent('dup@x.com'));
    api.post.mockResolvedValueOnce({ data: { imported: [{ id: 's1' }, { id: 's2' }], skipped: [] } });

    await act(async () => {
      await result.current.importSelected();
    });

    expect(api.post).toHaveBeenLastCalledWith(IMPORT_URL, {
      source: 'primecoaching',
      students: [
        { email: 'ana@x.com', fullName: 'Nome ana@x.com', firstName: 'Nome', lastName: 'ana@x.com', plan: 'Mensal', status: 'Ativo', expirationDate: '2026-12-31' },
        { email: 'bia@x.com', fullName: 'Nome bia@x.com', firstName: 'Nome', lastName: 'bia@x.com', plan: 'Mensal', status: 'Ativo', expirationDate: '2026-12-31' },
      ],
    });
    expect(showToast).toHaveBeenCalledWith('2 alunos importados.', 'success');
    expect(result.current.isOpen).toBe(false);
    expect(result.current.step).toBe('platform');
    expect(onImported).toHaveBeenCalledTimes(1);
  });

  it('importSelected toast includes the skipped count when the service skipped any', async () => {
    const { result, showToast } = await renderWithPreview();
    api.post.mockResolvedValueOnce({ data: { imported: [{ id: 's1' }], skipped: [{ email: 'bia@x.com', reason: 'linked' }] } });

    await act(async () => {
      await result.current.importSelected();
    });

    expect(showToast).toHaveBeenCalledWith('1 aluno importado, 1 pulado (já cadastrado).', 'success');
  });

  it('importSelected does nothing when no row is selected', async () => {
    const { result, showToast } = await renderWithPreview();
    act(() => result.current.toggleAll());
    api.post.mockClear();

    await act(async () => {
      await result.current.importSelected();
    });

    expect(api.post).not.toHaveBeenCalled();
    expect(showToast).not.toHaveBeenCalled();
    expect(result.current.isOpen).toBe(true);
  });

  it('importSelected error toasts, keeps the modal open on preview and skips onImported', async () => {
    const onImported = vi.fn();
    const { result, showToast } = await renderWithPreview({ onImported });
    api.post.mockRejectedValueOnce({ userMessage: 'Falha ao importar.' });

    await act(async () => {
      await result.current.importSelected();
    });

    expect(showToast).toHaveBeenCalledWith('Falha ao importar.', 'error');
    expect(result.current.isOpen).toBe(true);
    expect(result.current.step).toBe('preview');
    expect(result.current.selectedEmails.size).toBe(2);
    expect(result.current.loading).toBe(false);
    expect(onImported).not.toHaveBeenCalled();
  });
});
