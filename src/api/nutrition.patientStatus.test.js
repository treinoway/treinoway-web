import api from './axios';
import * as nutrition from './nutrition';

vi.mock('./axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const STATUS = {
  status: 'linked',
  invite: null,
  plan: { id: 'plan-1', status: 'draft', publishedAt: null, hasUnpublishedChanges: false },
};

describe('nutrition api — patient status (trainer-diet)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: STATUS });
  });

  it('getPatientStatus GETs /nutritionist/patients/:id/status and unwraps the body', async () => {
    const result = await nutrition.getPatientStatus('p1');

    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledWith('/nutritionist/patients/p1/status');
    expect(result).toEqual(STATUS);
  });

  it('getPatientStatus does not write anything', async () => {
    await nutrition.getPatientStatus('p1');

    expect(api.post).not.toHaveBeenCalled();
    expect(api.put).not.toHaveBeenCalled();
    expect(api.patch).not.toHaveBeenCalled();
    expect(api.delete).not.toHaveBeenCalled();
  });

  it('getPatientStatus passes a rejection through untouched', async () => {
    const error = Object.assign(new Error('boom'), { userMessage: 'Erro interno do servidor.' });
    api.get.mockRejectedValue(error);

    await expect(nutrition.getPatientStatus('p1')).rejects.toBe(error);
  });
});
