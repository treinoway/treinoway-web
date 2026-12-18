import api from './axios';
import {
  IMPORT_SOURCE_PRIMECOACHING,
  importStudents,
  inviteImportedStudents,
  listImportedStudents,
  previewPrimeCoaching,
  removeImportedStudent,
} from './importedStudents';

vi.mock('./axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('importedStudents api', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exposes the primecoaching source constant', () => {
    expect(IMPORT_SOURCE_PRIMECOACHING).toBe('primecoaching');
  });

  it('previewPrimeCoaching posts the file as multipart FormData and returns the body', async () => {
    const preview = { students: [{ email: 'a@b.com' }], summary: { total: 1 } };
    api.post.mockResolvedValue({ data: preview });
    const file = new File(['xlsx'], 'alunos.xlsx');

    const result = await previewPrimeCoaching(file);

    expect(api.post).toHaveBeenCalledTimes(1);
    const [url, body, config] = api.post.mock.calls[0];
    expect(url).toBe('/trainer/import/primecoaching/preview');
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('file')).toBeInstanceOf(File);
    expect(body.get('file').name).toBe('alunos.xlsx');
    expect(config).toEqual({ headers: { 'Content-Type': 'multipart/form-data' } });
    expect(result).toEqual(preview);
  });

  it('previewPrimeCoaching propagates request errors', async () => {
    const error = { userMessage: 'Arquivo inválido.' };
    api.post.mockRejectedValue(error);

    await expect(previewPrimeCoaching(new File(['x'], 'a.xlsx'))).rejects.toBe(error);
  });

  it('importStudents posts the payload and returns the body', async () => {
    const payload = {
      source: 'primecoaching',
      students: [{ email: 'a@b.com', fullName: 'Ana B', firstName: 'Ana', lastName: 'B', plan: 'Mensal', status: 'Ativo', expirationDate: '2026-12-31' }],
    };
    const body = { imported: [{ id: 's1' }], skipped: [] };
    api.post.mockResolvedValue({ data: body });

    const result = await importStudents(payload);

    expect(api.post).toHaveBeenCalledWith('/trainer/imported-students', payload);
    expect(result).toEqual(body);
  });

  it('listImportedStudents returns the items', async () => {
    api.get.mockResolvedValue({ data: { items: [{ id: 's1' }, { id: 's2' }] } });

    const result = await listImportedStudents();

    expect(api.get).toHaveBeenCalledWith('/trainer/imported-students');
    expect(result).toEqual([{ id: 's1' }, { id: 's2' }]);
  });

  it('listImportedStudents falls back to an empty list when items is missing', async () => {
    api.get.mockResolvedValue({ data: {} });

    await expect(listImportedStudents()).resolves.toEqual([]);
  });

  it('inviteImportedStudents posts the ids and returns the results', async () => {
    const results = [{ id: 's1', outcome: 'invited' }, { id: 's2', outcome: 'failed', messageCode: 'x.y' }];
    api.post.mockResolvedValue({ data: { results } });

    const result = await inviteImportedStudents(['s1', 's2']);

    expect(api.post).toHaveBeenCalledWith('/trainer/imported-students/invite', { ids: ['s1', 's2'] });
    expect(result).toEqual(results);
  });

  it('inviteImportedStudents falls back to an empty list when results is missing', async () => {
    api.post.mockResolvedValue({ data: {} });

    await expect(inviteImportedStudents(['s1'])).resolves.toEqual([]);
  });

  it('removeImportedStudent deletes by id and resolves to undefined', async () => {
    api.delete.mockResolvedValue({ status: 204 });

    const result = await removeImportedStudent('s1');

    expect(api.delete).toHaveBeenCalledWith('/trainer/imported-students/s1');
    expect(result).toBeUndefined();
  });
});
