import { act, renderHook } from '../test/test-utils';
import usePlanActions from './usePlanActions';
import { useToast } from '../contexts/ToastContext';
import { changePlan, getChangePreview, reactivatePlan } from '../api/platformPlan';
import { makeApiError, makePlan } from '../test/platformPlanFixtures';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/platformPlan', () => ({ cancelPlan: vi.fn(), changePlan: vi.fn(), getChangePreview: vi.fn(), reactivatePlan: vi.fn() }));

const ANSWER = {
  cancelAtPeriodEnd: false,
  nextChargeAt: '2027-01-29T15:00:00.000Z',
  nextChargeAmount: 79.9,
  cardStatus: 'OK',
  card: { brand: 'visa', last4: '4242' },
};

let showToast;
let onDone;

// Renders the hook for a PRO subscriber who cancelled.
const renderActions = () => renderHook(() => usePlanActions({
  plan: makePlan({ cancelAtPeriodEnd: true, priceAmount: 79.9, currentPeriodEnd: ANSWER.nextChargeAt }),
  onDone,
})).result;

// Runs one action of the hook up to its end.
const run = (result, action) => act(async () => { await action(result.current); });

// Toasts shown so far, with the space after "R$" as a plain one.
const shownToasts = () => showToast.mock.calls.map(([text, tone]) => [text.replace(/\s+/g, ' '), tone]);

describe('usePlanActions: reactivate', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    showToast = vi.fn();
    onDone = vi.fn().mockResolvedValue(undefined);
    vi.mocked(useToast).mockReturnValue({ showToast });
    reactivatePlan.mockResolvedValue(ANSWER);
    changePlan.mockResolvedValue({ tier: 'PRO', pendingTier: null });
    getChangePreview.mockResolvedValue(null);
  });

  it.each([
    ['with the card that pays', {}, 'Assinatura reativada. Próxima cobrança de R$ 79,90 em 29/01/2027, no cartão final 4242.'],
    ['without the card part when there is none', { card: null, cardStatus: 'UNKNOWN' }, 'Assinatura reativada. Próxima cobrança de R$ 79,90 em 29/01/2027.'],
  ])('tells the next charge in a success toast %s, then refreshes, with no dialog', async (_label, overrides, toast) => {
    reactivatePlan.mockResolvedValue({ ...ANSWER, ...overrides });
    const result = renderActions();

    await run(result, (actions) => actions.reactivate());

    expect(shownToasts()).toEqual([[toast, 'success']]);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(result.current.dialogProps).toBeNull();
    expect(result.current.cardNotice).toBeNull();
  });

  it('is reactivating only while the request runs', async () => {
    let finish;
    reactivatePlan.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const result = renderActions();
    expect(result.current.reactivating).toBe(false);

    act(() => { result.current.reactivate(); });
    expect(result.current.reactivating).toBe(true);

    await act(async () => finish(ANSWER));
    expect(result.current.reactivating).toBe(false);
  });

  it.each(['PLATFORM_PLAN_CHANGE_NOT_ALLOWED', 'PLATFORM_PLAN_CHECKOUT_CONFLICT'])('explains a 409 %s and refreshes', async (error) => {
    reactivatePlan.mockRejectedValue(makeApiError({ status: 409, error, userMessage: 'Conflito.' }));
    const result = renderActions();

    await run(result, (actions) => actions.reactivate());

    expect(shownToasts()).toEqual([['Não dá mais para reativar esta assinatura. Atualizamos a página com a situação atual do plano.', 'error']]);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('shows error.userMessage for any other failure and can be tried again', async () => {
    reactivatePlan.mockRejectedValue(makeApiError({ status: 500, userMessage: 'Erro interno.' }));
    const result = renderActions();

    await run(result, (actions) => actions.reactivate());

    expect(shownToasts()).toEqual([['Erro interno.', 'error']]);
    expect(result.current.reactivating).toBe(false);
  });

  it.each([
    ['dismissCardNotice', (actions) => actions.dismissCardNotice()],
    ['requestChange', (actions) => actions.requestChange('DIAMOND')],
    ['requestCancel', (actions) => actions.requestCancel()],
    ['keepPlan', (actions) => actions.keepPlan()],
  ])('clears the card notice on %s', async (_name, action) => {
    reactivatePlan.mockResolvedValue({ ...ANSWER, cardStatus: 'MISSING', card: null });
    const result = renderActions();
    await run(result, (actions) => actions.reactivate());
    expect(result.current.cardNotice).toBeTruthy();

    await run(result, action);

    expect(result.current.cardNotice).toBeNull();
  });
});
