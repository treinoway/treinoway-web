import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '../test/test-utils';
import usePendingCollaborationInvites from './usePendingCollaborationInvites';
import { useToast } from '../contexts/ToastContext';
import api from '../api/axios';
import { apiError, makePendingInvite, notActing } from '../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const CARLA = makePendingInvite();
const DIEGO = makePendingInvite({ id: 'collab-10', owner: { name: 'Diego Prado', avatarUrl: null } });

describe('usePendingCollaborationInvites', () => {
  let showToast;
  let refresh;

  beforeEach(() => {
    vi.clearAllMocks();
    showToast = vi.fn();
    refresh = vi.fn().mockResolvedValue(undefined);
    vi.mocked(useToast).mockReturnValue({ showToast });
    mockUseCollaboration.mockReturnValue(notActing({ invites: [CARLA, DIEGO], refresh }));
    api.post.mockResolvedValue({ data: {} });
  });

  it('exposes the pending invites of the collaboration context, none busy', () => {
    const { result } = renderHook(() => usePendingCollaborationInvites());

    expect(result.current.invites).toEqual([CARLA, DIEGO]);
    expect(result.current.busyId).toBeNull();
  });

  it('accepts with POST /my/collaborations/:id/accept, refreshes and confirms with the owner name', async () => {
    const { result } = renderHook(() => usePendingCollaborationInvites());

    await act(() => result.current.accept(CARLA));

    expect(api.post).toHaveBeenCalledWith('/my/collaborations/collab-9/accept');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith('Convite aceito. Troque de perfil para entrar na conta de Carla Mendes.', 'success');
    expect(result.current.busyId).toBeNull();
  });

  it('declines with POST /my/collaborations/:id/decline and confirms', async () => {
    const { result } = renderHook(() => usePendingCollaborationInvites());

    await act(() => result.current.decline(DIEGO));

    expect(api.post).toHaveBeenCalledWith('/my/collaborations/collab-10/decline');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith('Convite recusado.', 'success');
  });

  it('marks the invite busy while it is answered', async () => {
    let finish;
    api.post.mockReturnValueOnce(new Promise((resolve) => {
      finish = resolve;
    }));
    const { result } = renderHook(() => usePendingCollaborationInvites());

    act(() => {
      result.current.accept(CARLA);
    });
    await waitFor(() => expect(result.current.busyId).toBe('collab-9'));

    await act(async () => {
      finish({ data: {} });
    });
    expect(result.current.busyId).toBeNull();
  });

  it('shows error.userMessage, does not refresh and frees the invite when answering fails', async () => {
    api.post.mockRejectedValueOnce(apiError(403, 'collaborator.invite.emailNotVerified', 'Confirme seu e-mail para aceitar.'));
    const { result } = renderHook(() => usePendingCollaborationInvites());

    await act(() => result.current.accept(CARLA));

    expect(showToast).toHaveBeenCalledWith('Confirme seu e-mail para aceitar.', 'error');
    expect(refresh).not.toHaveBeenCalled();
    expect(result.current.busyId).toBeNull();
  });

  it('hides a dismissed invite locally without any request', () => {
    const { result } = renderHook(() => usePendingCollaborationInvites());

    act(() => result.current.dismiss(CARLA));

    expect(result.current.invites).toEqual([DIEGO]);
    expect(api.post).not.toHaveBeenCalled();
  });
});
