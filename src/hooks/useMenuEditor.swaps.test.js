import { act, renderHook } from '../test/test-utils';
import useMenuEditor from './useMenuEditor';
import * as nutrition from '../api/nutrition';
import { useToast } from '../contexts/ToastContext';
import { buildFood, buildItem, buildOption, buildPlan, buildSubstitute, nutrients } from '../test/nutritionFixtures';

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

const showToast = vi.fn();

// Test helper: the tapioca item of breakfast option 2, with one swap.
const tapiocaItem = (overrides = {}) => buildItem({
  id: 'item-tapioca',
  foodId: 'food-tapioca',
  name: 'Tapioca (goma hidratada)',
  per100g: nutrients(200, 0, 50, 0, 0),
  nutrients: nutrients(200, 0, 50, 0, 0),
  substitutes: [buildSubstitute({ id: 'sub-pao', foodId: 'food-pao', name: 'Pão francês' })],
  ...overrides,
});

// Test helper: default plan plus breakfast option 2 holding the tapioca item.
const planWithOption2 = (item = tapiocaItem(), id = 'plan-1') => {
  const plan = buildPlan({ id });
  plan.meals[0].options.push(buildOption({ id: 'opt-1b', position: 2, items: [item], totals: item.nutrients }));
  return plan;
};

// Test helper: an API error as the axios interceptor leaves it.
const apiError = (userMessage, messageCode = 'nutrition.substitute.cannotEquate') =>
  Object.assign(new Error(userMessage), { userMessage, response: { status: 422, data: { messageCode } } });

// Test helper: renders the hook on a plan with breakfast option 2.
const renderEditor = (plan = planWithOption2()) => renderHook(() => useMenuEditor(plan));

describe('useMenuEditor swaps (nutrition-option-swaps, criterion 3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast });
  });

  describe('onAddSubstitute', () => {
    it('POSTs the picked food as a swap of the option 2 item, applies the returned plan and resolves true', async () => {
      const returned = planWithOption2(tapiocaItem({
        substitutes: [buildSubstitute({ id: 'sub-pao', name: 'Pão francês' }), buildSubstitute({ id: 'sub-ovo', foodId: 'food-ovo', name: 'Ovo cozido' })],
      }), 'with-swap');
      vi.mocked(nutrition.addSubstitute).mockResolvedValue(returned);
      const { result } = renderEditor();

      let added;
      await act(async () => { added = await result.current.handlers.onAddSubstitute(tapiocaItem(), buildFood({ id: 'food-ovo', name: 'Ovo cozido' })); });

      expect(nutrition.addSubstitute).toHaveBeenCalledTimes(1);
      expect(nutrition.addSubstitute).toHaveBeenCalledWith('item-tapioca', 'food-ovo');
      expect(added).toBe(true);
      expect(result.current.plan.id).toBe('with-swap');
      expect(result.current.plan.meals[0].options[1].items[0].substitutes).toHaveLength(2);
      expect(showToast).not.toHaveBeenCalled();
    });

    it('toasts the userMessage, keeps the plan and resolves false when the POST fails', async () => {
      vi.mocked(nutrition.addSubstitute).mockRejectedValue(apiError('Este alimento não pode ser uma troca.'));
      const { result } = renderEditor();

      let added;
      await act(async () => { added = await result.current.handlers.onAddSubstitute(tapiocaItem(), buildFood({ id: 'food-ovo' })); });

      expect(added).toBe(false);
      expect(showToast).toHaveBeenCalledWith('Este alimento não pode ser uma troca.', 'error');
      expect(result.current.plan.id).toBe('plan-1');
    });
  });

  describe('onRemoveSubstitute', () => {
    it('DELETEs the substitute by its id and applies the returned plan', async () => {
      vi.mocked(nutrition.deleteSubstitute).mockResolvedValue(planWithOption2(tapiocaItem({ substitutes: [] }), 'without-swap'));
      const { result } = renderEditor();

      await act(async () => { await result.current.handlers.onRemoveSubstitute(buildSubstitute({ id: 'sub-pao', name: 'Pão francês' })); });

      expect(nutrition.deleteSubstitute).toHaveBeenCalledWith('sub-pao');
      expect(result.current.plan.id).toBe('without-swap');
      expect(result.current.plan.meals[0].options[1].items[0].substitutes).toEqual([]);
    });

    it('toasts the userMessage and keeps the plan when the DELETE fails', async () => {
      vi.mocked(nutrition.deleteSubstitute).mockRejectedValue(apiError('Troca não encontrada.', 'resource.notFound'));
      const { result } = renderEditor();

      await act(async () => { await result.current.handlers.onRemoveSubstitute(buildSubstitute({ id: 'sub-pao' })); });

      expect(showToast).toHaveBeenCalledWith('Troca não encontrada.', 'error');
      expect(result.current.plan.id).toBe('plan-1');
    });
  });

  describe('onChangeBasis', () => {
    it('PATCHes only the swap basis of the option 2 item and applies the returned plan', async () => {
      vi.mocked(nutrition.patchItem).mockResolvedValue(planWithOption2(tapiocaItem({ swapBasis: 'kcal' }), 'by-kcal'));
      const { result } = renderEditor();

      await act(async () => { await result.current.handlers.onChangeBasis(tapiocaItem(), 'kcal'); });

      expect(nutrition.patchItem).toHaveBeenCalledTimes(1);
      expect(nutrition.patchItem).toHaveBeenCalledWith('item-tapioca', { swapBasis: 'kcal' });
      expect(result.current.plan.id).toBe('by-kcal');
      expect(result.current.plan.meals[0].options[1].items[0].swapBasis).toBe('kcal');
    });

    it('toasts the userMessage of nutrition.substitute.cannotEquate and keeps the previous basis', async () => {
      vi.mocked(nutrition.patchItem).mockRejectedValue(apiError('Este alimento não tem o nutriente usado na equivalência e não pode ser uma troca.'));
      const { result } = renderEditor();

      await act(async () => { await result.current.handlers.onChangeBasis(tapiocaItem(), 'kcal'); });

      expect(showToast).toHaveBeenCalledWith('Este alimento não tem o nutriente usado na equivalência e não pode ser uma troca.', 'error');
      expect(result.current.plan.id).toBe('plan-1');
      expect(result.current.plan.meals[0].options[1].items[0].swapBasis).toBe('protein');
    });
  });
});
