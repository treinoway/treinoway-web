import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '../test/test-utils';
import useCollaboratorActivity from './useCollaboratorActivity';
import api from '../api/axios';
import { apiError, makeActivity } from '../test/collaborationFixtures';
import { callsTo, cursorOf } from '../test/collaboratorsServer';

vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const FIRST = makeActivity({ id: 'a-1', actionLabel: 'Alterou · Alunos' });
const SECOND = makeActivity({ id: 'a-2', actionLabel: 'Criou · Biblioteca', studentId: null, studentName: null });
const THIRD = makeActivity({ id: 'a-3', actionLabel: 'Excluiu · Anamneses' });

// Resolved axios answer of one activity page.
const page = (items, nextCursor = null) => Promise.resolve({ data: { items, nextCursor } });

// Pending promise plus the functions that settle it.
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

// Calls of GET /trainer/collaborators/:id/activity.
const activityCalls = () => callsTo(api.get, /^\/trainer\/collaborators\/[^/]+\/activity$/);

// Renders the hook for `id` and waits for the first page to settle.
const renderReady = async (id = 'c-1') => {
  const hook = renderHook(({ collaboratorId }) => useCollaboratorActivity(collaboratorId), { initialProps: { collaboratorId: id } });
  await waitFor(() => expect(hook.result.current.status).not.toBe('loading'));
  return hook;
};

describe('useCollaboratorActivity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('stays idle and requests nothing while no collaborator is open', () => {
    const { result } = renderHook(() => useCollaboratorActivity(null));

    expect(result.current.status).toBe('idle');
    expect(result.current.items).toEqual([]);
    expect(result.current.nextCursor).toBeNull();
    expect(api.get).not.toHaveBeenCalled();
  });

  it('loads the first page of the collaborator with no cursor', async () => {
    api.get.mockReturnValueOnce(page([FIRST, SECOND], 'cursor-2'));

    const hook = renderHook(() => useCollaboratorActivity('c-1'));
    expect(hook.result.current.status).toBe('loading');
    await waitFor(() => expect(hook.result.current.status).toBe('ready'));

    expect(activityCalls()).toHaveLength(1);
    const [url, config] = activityCalls()[0];
    expect(url).toMatch(/^\/trainer\/collaborators\/c-1\/activity/);
    expect(cursorOf(url, config)).toBeNull();
    expect(hook.result.current.items).toEqual([FIRST, SECOND]);
    expect(hook.result.current.nextCursor).toBe('cursor-2');
    expect(hook.result.current.error).toBeNull();
  });

  it('loads the next page by cursor and appends it after the current items', async () => {
    api.get.mockReturnValueOnce(page([FIRST, SECOND], 'cursor-2')).mockReturnValueOnce(page([THIRD], null));
    const { result } = await renderReady();

    await act(() => result.current.loadMore());

    const [url, config] = activityCalls()[1];
    expect(url).toMatch(/^\/trainer\/collaborators\/c-1\/activity/);
    expect(cursorOf(url, config)).toBe('cursor-2');
    expect(result.current.items).toEqual([FIRST, SECOND, THIRD]);
    expect(result.current.nextCursor).toBeNull();
    expect(result.current.loadingMore).toBe(false);
  });

  it('flags loadingMore while the next page is on its way', async () => {
    const next = deferred();
    api.get.mockReturnValueOnce(page([FIRST], 'cursor-2')).mockReturnValueOnce(next.promise);
    const { result } = await renderReady();

    act(() => {
      result.current.loadMore();
    });
    await waitFor(() => expect(result.current.loadingMore).toBe(true));

    await act(async () => {
      next.resolve({ data: { items: [SECOND], nextCursor: null } });
    });
    expect(result.current.loadingMore).toBe(false);
    expect(result.current.items).toEqual([FIRST, SECOND]);
  });

  it('does not request another page when there is no next cursor', async () => {
    api.get.mockReturnValueOnce(page([FIRST], null));
    const { result } = await renderReady();

    await act(() => result.current.loadMore());

    expect(activityCalls()).toHaveLength(1);
    expect(result.current.items).toEqual([FIRST]);
  });

  it('exposes error.userMessage when the first page fails', async () => {
    api.get.mockRejectedValueOnce(apiError(404, 'collaborator.notFound', 'Colaborador não encontrado.'));

    const { result } = await renderReady();

    expect(result.current.status).toBe('error');
    expect(result.current.error).toBe('Colaborador não encontrado.');
    expect(result.current.items).toEqual([]);
  });

  it('keeps the loaded items and exposes error.userMessage when a next page fails', async () => {
    api.get
      .mockReturnValueOnce(page([FIRST], 'cursor-2'))
      .mockRejectedValueOnce(apiError(500, 'server.error', 'Não foi possível carregar mais atividade.'));
    const { result } = await renderReady();

    await act(() => result.current.loadMore());

    expect(result.current.items).toEqual([FIRST]);
    expect(result.current.nextCursor).toBe('cursor-2');
    expect(result.current.loadingMore).toBe(false);
    expect(result.current.error).toBe('Não foi possível carregar mais atividade.');
  });

  it('resets to idle when the collaborator is closed', async () => {
    api.get.mockReturnValueOnce(page([FIRST], 'cursor-2'));
    const { result, rerender } = await renderReady();

    rerender({ collaboratorId: null });

    expect(result.current.status).toBe('idle');
    expect(result.current.items).toEqual([]);
    expect(result.current.nextCursor).toBeNull();
  });

  it("ignores a late answer for a collaborator that is no longer open", async () => {
    const stale = deferred();
    api.get.mockReturnValueOnce(stale.promise).mockReturnValueOnce(page([THIRD], null));
    const { result, rerender } = renderHook(({ collaboratorId }) => useCollaboratorActivity(collaboratorId), {
      initialProps: { collaboratorId: 'c-1' },
    });

    rerender({ collaboratorId: 'c-2' });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await act(async () => {
      stale.resolve({ data: { items: [FIRST, SECOND], nextCursor: 'cursor-2' } });
    });

    expect(activityCalls()[1][0]).toMatch(/^\/trainer\/collaborators\/c-2\/activity/);
    expect(result.current.items).toEqual([THIRD]);
    expect(result.current.nextCursor).toBeNull();
  });
});
