import { renderHook, act, waitFor } from '../test/test-utils';
import useActiveStudentsChooser from './useActiveStudentsChooser';
import api from '../api/axios';
import { useToast } from '../contexts/ToastContext';
import { makeApiError, RAW_SERVER_MESSAGE } from '../test/platformPlanFixtures';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const STUDENTS_URL = '/trainer/students';
const ACTIVE_STUDENTS_URL = '/trainer/platform-plan/active-students';

const ROSTER = [
  { id: 's1', firstName: 'Ana', lastName: 'Lima', email: 'ana@exemplo.com', blockers: [] },
  { id: 's2', firstName: 'Carlos', lastName: 'Menezes', email: 'carlos@exemplo.com', blockers: ['no_active_protocol'] },
  { id: 's3', firstName: 'João', lastName: 'Alves', email: 'joao@exemplo.com', blockers: ['blocked_on_plan'] },
  { id: 's4', firstName: null, lastName: null, email: 'semnome@exemplo.com', blockers: ['blocked_on_plan'] },
  { id: 's5', firstName: 'Luiza', lastName: 'Prado', email: 'luiza@exemplo.com' },
];

let showToast;
let onSaved;

// Renders the hook with the roster already open.
const renderOpened = async () => {
  const view = renderHook(() => useActiveStudentsChooser({ onSaved }));
  await act(async () => { await view.result.current.open(); });
  return view;
};

describe('useActiveStudentsChooser', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    showToast = vi.fn();
    onSaved = vi.fn().mockResolvedValue(undefined);
    vi.mocked(useToast).mockReturnValue({ showToast });
    api.get.mockResolvedValue({ data: ROSTER });
    api.put.mockResolvedValue({ data: { active: 2, blocked: 3, cap: 3 } });
  });

  it('starts closed and reads nothing', () => {
    const { result } = renderHook(() => useActiveStudentsChooser({ onSaved }));

    expect(result.current.students).toBeNull();
    expect(result.current.opening).toBe(false);
    expect(result.current.saving).toBe(false);
    expect(api.get).not.toHaveBeenCalled();
  });

  describe('open', () => {
    it('reads the roster and turns it into choices: id, display name and whether the plan keeps it active', async () => {
      const { result } = await renderOpened();

      expect(api.get).toHaveBeenCalledTimes(1);
      expect(api.get).toHaveBeenCalledWith(STUDENTS_URL);
      expect(result.current.students).toEqual([
        { id: 's1', name: 'Ana Lima', active: true },
        { id: 's2', name: 'Carlos Menezes', active: true },
        { id: 's3', name: 'João Alves', active: false },
        { id: 's4', name: 'semnome@exemplo.com', active: false },
        { id: 's5', name: 'Luiza Prado', active: true },
      ]);
      expect(showToast).not.toHaveBeenCalled();
    });

    it('is opening while the roster is being read, with no modal data yet', async () => {
      let release;
      api.get.mockReturnValue(new Promise((resolve) => { release = resolve; }));
      const { result } = renderHook(() => useActiveStudentsChooser({ onSaved }));

      let pending;
      act(() => { pending = result.current.open(); });
      await waitFor(() => expect(result.current.opening).toBe(true));
      expect(result.current.students).toBeNull();

      await act(async () => {
        release({ data: ROSTER });
        await pending;
      });
      expect(result.current.opening).toBe(false);
      expect(result.current.students).toHaveLength(5);
    });

    it('shows error.userMessage in an error toast and stays closed when the roster cannot be read', async () => {
      api.get.mockRejectedValue(makeApiError({ status: 500, userMessage: 'Não foi possível carregar os alunos.' }));
      const { result } = await renderOpened();

      expect(showToast).toHaveBeenCalledTimes(1);
      expect(showToast).toHaveBeenCalledWith('Não foi possível carregar os alunos.', 'error');
      expect(result.current.students).toBeNull();
      expect(result.current.opening).toBe(false);
    });

    it('never shows the raw server message when the error carries no userMessage', async () => {
      api.get.mockRejectedValue(makeApiError({ status: 500, error: 'INTERNAL', messageCode: 'server.internal' }));
      await renderOpened();

      const [message, tone] = showToast.mock.calls[0];
      expect(tone).toBe('error');
      expect(typeof message).toBe('string');
      expect(message).not.toBe('');
      expect(message).not.toContain(RAW_SERVER_MESSAGE);
    });

    it('can be opened again after a failed read', async () => {
      api.get.mockRejectedValueOnce(makeApiError({ status: 500, userMessage: 'Não foi possível carregar os alunos.' }));
      const { result } = await renderOpened();

      await act(async () => { await result.current.open(); });

      expect(api.get).toHaveBeenCalledTimes(2);
      expect(result.current.students).toHaveLength(5);
    });
  });

  describe('save', () => {
    it('sends the chosen ids, closes, confirms with a toast and tells the page', async () => {
      const { result } = await renderOpened();

      await act(async () => { await result.current.save(['s1', 's3']); });

      expect(api.put).toHaveBeenCalledTimes(1);
      expect(api.put).toHaveBeenCalledWith(ACTIVE_STUDENTS_URL, { studentIds: ['s1', 's3'] });
      expect(result.current.students).toBeNull();
      expect(showToast).toHaveBeenCalledWith('Alunos ativos atualizados.', 'success');
      expect(onSaved).toHaveBeenCalledTimes(1);
      expect(result.current.saving).toBe(false);
    });

    it('is saving while the request is in flight and keeps the modal data', async () => {
      let release;
      api.put.mockReturnValue(new Promise((resolve) => { release = resolve; }));
      const { result } = await renderOpened();

      let pending;
      act(() => { pending = result.current.save(['s1']); });
      await waitFor(() => expect(result.current.saving).toBe(true));
      expect(result.current.students).toHaveLength(5);
      expect(onSaved).not.toHaveBeenCalled();

      await act(async () => {
        release({ data: { active: 1, blocked: 4, cap: 3 } });
        await pending;
      });
      expect(result.current.saving).toBe(false);
    });

    it('shows error.userMessage, keeps the modal and does not tell the page when the save is refused', async () => {
      api.put.mockRejectedValue(makeApiError({
        status: 400,
        messageCode: 'platformPlan.activeStudentsOverCap',
        userMessage: 'Você escolheu mais alunos do que o plano permite.',
        details: { requested: 4, cap: 3 },
      }));
      const { result } = await renderOpened();

      await act(async () => { await result.current.save(['s1', 's2', 's3', 's5']); });

      expect(showToast).toHaveBeenCalledTimes(1);
      expect(showToast).toHaveBeenCalledWith('Você escolheu mais alunos do que o plano permite.', 'error');
      expect(result.current.students).toHaveLength(5);
      expect(result.current.saving).toBe(false);
      expect(onSaved).not.toHaveBeenCalled();
    });
  });

  it('closes without a request', async () => {
    const { result } = await renderOpened();

    act(() => result.current.close());

    expect(result.current.students).toBeNull();
    expect(api.put).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });
});
