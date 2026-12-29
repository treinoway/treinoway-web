import api from './axios';
import * as nutrition from './nutrition';

vi.mock('./axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

describe('nutrition api: discard unpublished changes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.values(api).forEach((method) => method.mockResolvedValue({ data: { id: 'p1', status: 'published' } }));
  });

  it('POSTs /nutritionist/plans/:planId/discard without a body and unwraps the restored plan', async () => {
    expect(typeof nutrition.discardPlanChanges).toBe('function');

    const plan = await nutrition.discardPlanChanges('p1');

    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith('/nutritionist/plans/p1/discard');
    expect(plan).toEqual({ id: 'p1', status: 'published' });
  });

  it('propagates the API error so the screen can show error.userMessage', async () => {
    const error = Object.assign(new Error('x'), { userMessage: 'O plano ainda não foi publicado.' });
    api.post.mockRejectedValueOnce(error);

    await expect(nutrition.discardPlanChanges('p1')).rejects.toBe(error);
  });
});
