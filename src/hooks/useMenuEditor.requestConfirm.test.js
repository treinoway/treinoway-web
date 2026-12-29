import { act, renderHook } from '../test/test-utils';
import useMenuEditor from './useMenuEditor';
import usePlanDiscard from './usePlanDiscard';
import * as nutrition from '../api/nutrition';
import { AUTOSAVE_DEBOUNCE_MS } from './usePlanAutosave';
import { useToast } from '../contexts/ToastContext';
import { PLAN_ID, buildPlan } from '../test/nutritionFixtures';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/nutrition', () => ({
  addItem: vi.fn(),
  addMeal: vi.fn(),
  addOption: vi.fn(),
  addSubstitute: vi.fn(),
  deleteItem: vi.fn(),
  deleteMeal: vi.fn(),
  deleteOption: vi.fn(),
  deleteSubstitute: vi.fn(),
  discardPlanChanges: vi.fn(),
  patchItem: vi.fn(),
  patchMeal: vi.fn(),
  reorderMeals: vi.fn(),
}));

const showToast = vi.fn();
const CONFIRM_MESSAGE = 'Descartar as alterações não publicadas? O plano volta para a versão publicada.';

// Test helper: menu editor plus the discard hook wired to its requestConfirm and autosave, as the menu step does.
const renderMenuWithDiscard = (onDiscarded = vi.fn()) => renderHook(() => {
  const editor = useMenuEditor(buildPlan());
  const requestDiscard = usePlanDiscard({ planId: PLAN_ID, autosaves: [editor.autosave], requestConfirm: editor.requestConfirm, onDiscarded });
  return { editor, requestDiscard };
});

describe('useMenuEditor — requestConfirm for the discard action', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('exposes requestConfirm, which opens the editor dialog', () => {
    const onConfirm = vi.fn();
    const { result } = renderHook(() => useMenuEditor(buildPlan()));
    expect(result.current.dialogProps).toBeNull();

    act(() => result.current.requestConfirm({ message: 'Confirmar?', confirmLabel: 'Sim', confirmTone: 'danger', onConfirm }));

    expect(result.current.dialogProps).toMatchObject({ message: 'Confirmar?', confirmLabel: 'Sim', confirmTone: 'danger' });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('cancelling the dialog opened through requestConfirm runs nothing', () => {
    const onConfirm = vi.fn();
    const { result } = renderHook(() => useMenuEditor(buildPlan()));
    act(() => result.current.requestConfirm({ message: 'Confirmar?', onConfirm }));

    act(() => result.current.dialogProps.onCancel());

    expect(result.current.dialogProps).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('the discard confirmation opens in the menu dialog with the danger tone', () => {
    const { result } = renderMenuWithDiscard();

    act(() => result.current.requestDiscard());

    expect(result.current.editor.dialogProps).toMatchObject({ message: CONFIRM_MESSAGE, confirmLabel: 'Descartar', confirmTone: 'danger' });
    expect(nutrition.discardPlanChanges).not.toHaveBeenCalled();
  });

  it('confirming the discard drops the typed quantity instead of PATCHing it', async () => {
    vi.useFakeTimers();
    const restored = buildPlan({ hasUnpublishedChanges: false });
    vi.mocked(nutrition.discardPlanChanges).mockResolvedValue(restored);
    const onDiscarded = vi.fn();
    const { result, unmount } = renderMenuWithDiscard(onDiscarded);

    act(() => result.current.editor.handlers.onQuantityChange('item-1', '250'));
    act(() => result.current.requestDiscard());
    await act(async () => { await result.current.editor.dialogProps.onConfirm(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS * 2); });
    unmount();
    await act(async () => { await vi.runAllTimersAsync(); });

    expect(nutrition.discardPlanChanges).toHaveBeenCalledWith(PLAN_ID);
    expect(onDiscarded).toHaveBeenCalledWith(restored);
    expect(nutrition.patchItem).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenCalledWith('Alterações descartadas.', 'success');
  });
});
