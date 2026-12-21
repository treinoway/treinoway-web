import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '../test/test-utils';
import { useToast } from '../contexts/ToastContext';
import useExerciseReorder from './useExerciseReorder';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));

const mockShowToast = vi.fn();

// Two singles around a bi-set (ex-2 + ex-3) and a substitute of ex-4 at the end.
const EXERCISES = [
  { id: 'ex-1', name: 'Supino' },
  { id: 'ex-2', name: 'Rosca', supersetGroupId: 'g-1', supersetOrder: 0 },
  { id: 'ex-3', name: 'Tríceps', supersetGroupId: 'g-1', supersetOrder: 1 },
  { id: 'ex-4', name: 'Agachamento' },
  { id: 'sub-4', name: 'Leg press', isSubstitute: true },
];

// Renders the hook over EXERCISES with the given overrides.
const renderReorder = (overrides = {}) =>
  renderHook(() => useExerciseReorder({ trainingId: 'training-1', exercises: EXERCISES, readOnly: false, ...overrides }));

// Ids of the hook's current local exercises.
const localIds = (result) => result.current.localExercises.map((ex) => ex.id);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useToast).mockReturnValue({ showToast: mockShowToast });
});

describe('useExerciseReorder — moveEntry', () => {
  it('moves a single exercise one step down and persists the non-substitute order', async () => {
    const onReorder = vi.fn().mockResolvedValue(undefined);
    const { result } = renderReorder({ onReorder });

    await act(async () => { await result.current.moveEntry('ex-1', 1); });

    expect(localIds(result)).toEqual(['ex-2', 'ex-3', 'ex-1', 'ex-4', 'sub-4']);
    const [orderedIds, reordered] = onReorder.mock.calls[0];
    expect(orderedIds).toEqual(['ex-2', 'ex-3', 'ex-1', 'ex-4']);
    expect(reordered.map((ex) => ex.id)).toEqual(['ex-2', 'ex-3', 'ex-1', 'ex-4', 'sub-4']);
  });

  it('moves a single exercise one step up past a whole bi-set block', async () => {
    const onReorder = vi.fn().mockResolvedValue(undefined);
    const { result } = renderReorder({ onReorder });

    await act(async () => { await result.current.moveEntry('ex-4', -1); });

    expect(localIds(result)).toEqual(['ex-1', 'ex-4', 'ex-2', 'ex-3', 'sub-4']);
  });

  it('moves a bi-set as one block, keyed by its first member', async () => {
    const onReorder = vi.fn().mockResolvedValue(undefined);
    const { result } = renderReorder({ onReorder });

    await act(async () => { await result.current.moveEntry('ex-2', -1); });

    expect(localIds(result)).toEqual(['ex-2', 'ex-3', 'ex-1', 'ex-4', 'sub-4']);
    expect(onReorder).toHaveBeenCalledTimes(1);
  });

  it('calls onRefetchTraining after a successful move', async () => {
    const onReorder = vi.fn().mockResolvedValue(undefined);
    const onRefetchTraining = vi.fn().mockResolvedValue(undefined);
    const { result } = renderReorder({ onReorder, onRefetchTraining });

    await act(async () => { await result.current.moveEntry('ex-1', 1); });

    expect(onRefetchTraining).toHaveBeenCalledTimes(1);
  });

  it('is a no-op moving the first entry up', async () => {
    const onReorder = vi.fn().mockResolvedValue(undefined);
    const { result } = renderReorder({ onReorder });

    await act(async () => { await result.current.moveEntry('ex-1', -1); });

    expect(onReorder).not.toHaveBeenCalled();
    expect(localIds(result)).toEqual(['ex-1', 'ex-2', 'ex-3', 'ex-4', 'sub-4']);
  });

  it('is a no-op moving the last entry down', async () => {
    const onReorder = vi.fn().mockResolvedValue(undefined);
    const { result } = renderReorder({ onReorder });
    const lastEntryId = result.current.entryIds[result.current.entryIds.length - 1];

    await act(async () => { await result.current.moveEntry(lastEntryId, 1); });

    expect(onReorder).not.toHaveBeenCalled();
    expect(localIds(result)).toEqual(['ex-1', 'ex-2', 'ex-3', 'ex-4', 'sub-4']);
  });

  it('is a no-op for an id that is not an entry (second bi-set member)', async () => {
    const onReorder = vi.fn().mockResolvedValue(undefined);
    const { result } = renderReorder({ onReorder });

    await act(async () => { await result.current.moveEntry('ex-3', -1); });

    expect(onReorder).not.toHaveBeenCalled();
  });

  it('is a no-op when readOnly', async () => {
    const onReorder = vi.fn().mockResolvedValue(undefined);
    const { result } = renderReorder({ onReorder, readOnly: true });

    await act(async () => { await result.current.moveEntry('ex-1', 1); });

    expect(onReorder).not.toHaveBeenCalled();
    expect(localIds(result)).toEqual(['ex-1', 'ex-2', 'ex-3', 'ex-4', 'sub-4']);
  });

  it('shows the new order optimistically before onReorder settles', async () => {
    let resolveReorder;
    const onReorder = vi.fn(() => new Promise((resolve) => { resolveReorder = resolve; }));
    const { result } = renderReorder({ onReorder });

    act(() => { result.current.moveEntry('ex-1', 1); });

    expect(localIds(result)).toEqual(['ex-2', 'ex-3', 'ex-1', 'ex-4', 'sub-4']);
    await act(async () => { resolveReorder(); });
  });

  it('rolls back and shows the API message when onReorder rejects', async () => {
    const onReorder = vi.fn().mockRejectedValue(Object.assign(new Error('fail'), { userMessage: 'Treino não encontrado.' }));
    const { result } = renderReorder({ onReorder });

    await act(async () => { await result.current.moveEntry('ex-1', 1); });

    await waitFor(() => expect(mockShowToast).toHaveBeenCalledWith('Treino não encontrado.', 'error'));
    expect(localIds(result)).toEqual(['ex-1', 'ex-2', 'ex-3', 'ex-4', 'sub-4']);
  });

  it('rolls back with the default message when the error has no userMessage', async () => {
    const onReorder = vi.fn().mockRejectedValue(new Error('fail'));
    const { result } = renderReorder({ onReorder });

    await act(async () => { await result.current.moveEntry('ex-4', -1); });

    expect(mockShowToast).toHaveBeenCalledWith('Não foi possível reordenar os exercícios.', 'error');
    expect(localIds(result)).toEqual(['ex-1', 'ex-2', 'ex-3', 'ex-4', 'sub-4']);
  });
});
