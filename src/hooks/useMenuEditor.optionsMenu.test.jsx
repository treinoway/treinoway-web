import userEvent from '@testing-library/user-event';
import { act, render, renderHook, screen, waitFor, within } from '../test/test-utils';
import useMenuEditor from './useMenuEditor';
import ConfirmDialog from '../components/ds/ConfirmDialog';
import * as nutrition from '../api/nutrition';
import { useToast } from '../contexts/ToastContext';
import { buildOption, buildPlan } from '../test/nutritionFixtures';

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
  patchItem: vi.fn(),
  patchMeal: vi.fn(),
  reorderMeals: vi.fn(),
}));

const REMOVE_OPTION_2_MESSAGE = 'Excluir a opção 2? Os alimentos dela saem do plano.';

// Test helper: default plan plus breakfast option 2.
const planWithOption2 = (id = 'plan-1') => {
  const plan = buildPlan({ id });
  plan.meals[0].options.push(buildOption({ id: 'opt-1b', position: 2, items: [] }));
  return plan;
};

// Test helper: renders the hook on a plan with breakfast option 2 and asks to remove that option.
const requestRemoveOption2 = () => {
  const view = renderHook(() => useMenuEditor(planWithOption2()));
  act(() => view.result.current.handlers.onRemoveOption({ id: 'opt-1b', position: 2 }));
  return view;
};

describe('useMenuEditor option removal confirmation (nutrition-menu-header, criterion 11)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
  });

  it('asks "Excluir a opção 2? Os alimentos dela saem do plano." with the "Excluir opção" button in the ConfirmDialog', () => {
    const { result } = requestRemoveOption2();

    expect(result.current.dialogProps).toEqual(expect.objectContaining({ message: REMOVE_OPTION_2_MESSAGE, confirmLabel: 'Excluir opção' }));
    render(<ConfirmDialog {...result.current.dialogProps} />);
    const dialog = screen.getByRole('alertdialog', { name: REMOVE_OPTION_2_MESSAGE });
    expect(within(dialog).getByText(REMOVE_OPTION_2_MESSAGE)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Excluir opção' })).toBeInTheDocument();
    expect(nutrition.deleteOption).not.toHaveBeenCalled();
  });

  it('deletes the option and applies the returned plan when "Excluir opção" is clicked', async () => {
    const user = userEvent.setup();
    vi.mocked(nutrition.deleteOption).mockResolvedValue(buildPlan({ id: 'after-option' }));
    const { result } = requestRemoveOption2();
    render(<ConfirmDialog {...result.current.dialogProps} />);

    await user.click(screen.getByRole('button', { name: 'Excluir opção' }));

    await waitFor(() => expect(nutrition.deleteOption).toHaveBeenCalledWith('opt-1b'));
    await waitFor(() => expect(result.current.plan.id).toBe('after-option'));
    expect(result.current.dialogProps).toBeNull();
  });

  it('keeps the option and closes the dialog when cancelled', () => {
    const { result } = requestRemoveOption2();
    expect(result.current.dialogProps.message).toBe(REMOVE_OPTION_2_MESSAGE);

    act(() => result.current.dialogProps.onCancel());

    expect(result.current.dialogProps).toBeNull();
    expect(nutrition.deleteOption).not.toHaveBeenCalled();
    expect(result.current.plan.meals[0].options).toHaveLength(2);
  });
});
