import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '../test/test-utils';
import useCollaboratorTeam from './useCollaboratorTeam';
import api from '../api/axios';
import { apiError, makeCollaborator, makePendingCollaborator, makePermissions } from '../test/collaborationFixtures';

vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const BRUNO = makeCollaborator();
const CAROL = makePendingCollaborator();

// Answers GET /trainer/collaborators with `items`.
const serveTeam = (items) => api.get.mockResolvedValue({ data: { items } });

// Renders the hook enabled and waits for the first load to finish.
const renderLoaded = async () => {
  const hook = renderHook(() => useCollaboratorTeam(true));
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
};

describe('useCollaboratorTeam', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    serveTeam([BRUNO, CAROL]);
  });

  it('loads nothing and is not loading while disabled', () => {
    const { result } = renderHook(() => useCollaboratorTeam(false));

    expect(api.get).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);
    expect(result.current.team).toEqual([]);
    expect(result.current.loadError).toBeNull();
  });

  it('starts loading and reads GET /trainer/collaborators when enabled', async () => {
    const { result } = renderHook(() => useCollaboratorTeam(true));

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(api.get).toHaveBeenCalledWith('/trainer/collaborators');
    expect(result.current.team).toEqual([BRUNO, CAROL]);
    expect(result.current.loadError).toBeNull();
  });

  it('loads once it becomes enabled', async () => {
    const { result, rerender } = renderHook(({ enabled }) => useCollaboratorTeam(enabled), { initialProps: { enabled: false } });
    expect(api.get).not.toHaveBeenCalled();

    rerender({ enabled: true });

    await waitFor(() => expect(result.current.team).toEqual([BRUNO, CAROL]));
    expect(api.get).toHaveBeenCalledTimes(1);
  });

  it('exposes error.userMessage when the list fails to load', async () => {
    api.get.mockRejectedValueOnce(apiError(500, 'server.error', 'Falha ao carregar a equipe.'));

    const { result } = await renderLoaded();

    expect(result.current.loadError).toBe('Falha ao carregar a equipe.');
    expect(result.current.team).toEqual([]);
  });

  it('clears the error and shows the list when reloaded after a failure', async () => {
    api.get.mockRejectedValueOnce(apiError(500, 'server.error', 'Falha ao carregar a equipe.'));
    const { result } = await renderLoaded();

    await act(() => result.current.reload());

    expect(result.current.loadError).toBeNull();
    expect(result.current.team).toEqual([BRUNO, CAROL]);
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('invites with POST { email, permissions } and adds the new collaborator to the list', async () => {
    const permissions = makePermissions({ library: 'edit' });
    const created = makePendingCollaborator({ id: 'c-new', email: 'davi@exemplo.com', permissions });
    api.post.mockResolvedValueOnce({ status: 201, data: created });
    const { result } = await renderLoaded();

    let returned;
    await act(async () => {
      returned = await result.current.invite({ email: 'davi@exemplo.com', permissions });
    });

    expect(api.post).toHaveBeenCalledWith('/trainer/collaborators', { email: 'davi@exemplo.com', permissions });
    expect(returned).toEqual(created);
    expect(result.current.team.map((item) => item.id)).toEqual(expect.arrayContaining(['c-1', 'c-2', 'c-new']));
    expect(result.current.team).toHaveLength(3);
  });

  it('keeps the list and rethrows when the invite is refused', async () => {
    const refusal = apiError(409, 'collaborator.limitReached', 'Limite de colaboradores atingido.', { cap: 5 });
    api.post.mockRejectedValueOnce(refusal);
    const { result } = await renderLoaded();

    await act(async () => {
      await expect(result.current.invite({ email: 'davi@exemplo.com', permissions: makePermissions() })).rejects.toBe(refusal);
    });

    expect(result.current.team).toEqual([BRUNO, CAROL]);
  });

  it('updates access with PATCH { permissions } and replaces that collaborator in place', async () => {
    const permissions = makePermissions({ students: 'view' });
    api.patch.mockResolvedValueOnce({ data: { ...BRUNO, permissions } });
    const { result } = await renderLoaded();

    await act(() => result.current.updateAccess('c-1', permissions));

    expect(api.patch).toHaveBeenCalledWith('/trainer/collaborators/c-1', { permissions });
    expect(result.current.team.map((item) => item.id)).toEqual(['c-1', 'c-2']);
    expect(result.current.team[0].permissions).toEqual(permissions);
    expect(result.current.team[1]).toEqual(CAROL);
  });

  it('removes with DELETE and drops the collaborator from the list', async () => {
    api.delete.mockResolvedValueOnce({ status: 204, data: null });
    const { result } = await renderLoaded();

    await act(() => result.current.remove('c-2'));

    expect(api.delete).toHaveBeenCalledWith('/trainer/collaborators/c-2');
    expect(result.current.team).toEqual([BRUNO]);
  });

  it('keeps the collaborator and rethrows when removing fails', async () => {
    const failure = apiError(404, 'collaborator.notFound', 'Colaborador não encontrado.');
    api.delete.mockRejectedValueOnce(failure);
    const { result } = await renderLoaded();

    await act(async () => {
      await expect(result.current.remove('c-1')).rejects.toBe(failure);
    });

    expect(result.current.team).toEqual([BRUNO, CAROL]);
  });

  it('resends with POST /resend and keeps the refreshed invite in its place', async () => {
    const refreshed = { ...CAROL, expiresAt: '2026-12-20T12:00:00.000Z', sendCount: 2 };
    api.post.mockResolvedValueOnce({ data: refreshed });
    const { result } = await renderLoaded();

    await act(() => result.current.resend('c-2'));

    expect(api.post).toHaveBeenCalledWith('/trainer/collaborators/c-2/resend');
    expect(result.current.team.map((item) => item.id)).toEqual(['c-1', 'c-2']);
    expect(result.current.team[1].expiresAt).toBe('2026-12-20T12:00:00.000Z');
  });

  it('keeps the list unchanged when a resend answers without a body', async () => {
    api.post.mockResolvedValueOnce({ data: {} });
    const { result } = await renderLoaded();

    await act(() => result.current.resend('c-2'));

    expect(result.current.team).toEqual([BRUNO, CAROL]);
  });
});
