import { renderHook, waitFor, act } from '../test/test-utils';
import useStudentNutritionStatus from './useStudentNutritionStatus';
import { getPatientStatus, inviteByEmail, resendInvite } from '../api/nutrition';
import { useToast } from '../contexts/ToastContext';

vi.mock('../api/nutrition', () => ({
  getPatientStatus: vi.fn(),
  inviteByEmail: vi.fn(),
  resendInvite: vi.fn(),
}));

vi.mock('../contexts/ToastContext', () => ({
  useToast: vi.fn(),
}));

const STUDENT_ID = 'student-1';
const STUDENT_EMAIL = 'aluno@example.com';
const NONE = { status: 'none', invite: null, plan: null };
const INVITED = {
  status: 'invited',
  invite: { id: 'invite-1', email: STUDENT_EMAIL, status: 'pending', canResend: true },
  plan: null,
};
const showToast = vi.fn();

// Renders the hook for the default student and waits for the first status to settle.
const renderLoaded = async () => {
  const hook = renderHook(() => useStudentNutritionStatus(STUDENT_ID, STUDENT_EMAIL));
  await waitFor(() => expect(hook.result.current.loading).toBe(false), { timeout: 5000 });
  return hook;
};

// Builds a rejected API error carrying the message the Axios interceptor sets.
const apiError = (userMessage) => Object.assign(new Error('request failed'), { userMessage });

describe('useStudentNutritionStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useToast.mockReturnValue({ showToast });
    getPatientStatus.mockResolvedValue(NONE);
  });

  it('loads the status once for the student id', async () => {
    const { result } = await renderLoaded();

    expect(getPatientStatus).toHaveBeenCalledTimes(1);
    expect(getPatientStatus).toHaveBeenCalledWith(STUDENT_ID);
    expect(result.current.status).toEqual(NONE);
    expect(result.current.failed).toBe(false);
  });

  it('invites by email once while a send is pending, then re-reads the status', async () => {
    let finishInvite;
    inviteByEmail.mockImplementation(() => new Promise((resolve) => { finishInvite = resolve; }));
    const { result } = await renderLoaded();
    getPatientStatus.mockResolvedValue(INVITED);

    let firstCall;
    act(() => { firstCall = result.current.invite(); });
    await waitFor(() => expect(result.current.sending).toBe(true));
    await act(async () => { await result.current.invite(); });

    expect(inviteByEmail).toHaveBeenCalledTimes(1);
    expect(inviteByEmail).toHaveBeenCalledWith(STUDENT_EMAIL);

    await act(async () => {
      finishInvite({ outcome: 'invited', invite: INVITED.invite });
      await firstCall;
    });

    expect(getPatientStatus).toHaveBeenCalledTimes(2);
    expect(result.current.status).toEqual(INVITED);
    expect(result.current.sending).toBe(false);
  });

  it('resends the current invite, re-reads the status and confirms with a toast', async () => {
    getPatientStatus.mockResolvedValue(INVITED);
    resendInvite.mockResolvedValue({ ...INVITED.invite, sendCount: 2 });
    const { result } = await renderLoaded();

    await act(async () => { await result.current.resend(); });

    expect(resendInvite).toHaveBeenCalledTimes(1);
    expect(resendInvite).toHaveBeenCalledWith('invite-1');
    expect(getPatientStatus).toHaveBeenCalledTimes(2);
    expect(showToast).toHaveBeenCalledWith('Convite reenviado', 'success');
  });

  it('shows the error userMessage as a toast when an action fails', async () => {
    getPatientStatus.mockResolvedValue(INVITED);
    resendInvite.mockRejectedValue(apiError('Aguarde para reenviar o convite.'));
    const { result } = await renderLoaded();

    await act(async () => { await result.current.resend(); });

    expect(showToast).toHaveBeenCalledWith('Aguarde para reenviar o convite.', 'error');
    expect(showToast).not.toHaveBeenCalledWith(expect.anything(), 'success');
    expect(getPatientStatus).toHaveBeenCalledTimes(1);
    expect(result.current.status).toEqual(INVITED);
    expect(result.current.sending).toBe(false);
  });

  it('shows the error userMessage when the invite fails', async () => {
    inviteByEmail.mockRejectedValue(apiError('E-mail inválido.'));
    const { result } = await renderLoaded();

    await act(async () => { await result.current.invite(); });

    expect(showToast).toHaveBeenCalledWith('E-mail inválido.', 'error');
    expect(result.current.status).toEqual(NONE);
  });

  it('exposes the failed state when loading the status fails, and retries', async () => {
    getPatientStatus.mockRejectedValueOnce(apiError('Sem conexão'));
    const { result } = await renderLoaded();

    expect(result.current.failed).toBe(true);
    expect(result.current.status).toBeNull();
    expect(showToast).not.toHaveBeenCalled();

    await act(async () => { await result.current.retry(); });

    expect(getPatientStatus).toHaveBeenCalledTimes(2);
    expect(result.current.failed).toBe(false);
    expect(result.current.status).toEqual(NONE);
  });
});
