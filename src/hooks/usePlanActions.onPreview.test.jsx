import { act, renderHook, waitFor } from '../test/test-utils';
import usePlanActions from './usePlanActions';
import { useToast } from '../contexts/ToastContext';
import { getChangePreview } from '../api/platformPlan';
import { makeApiError, makePlan } from '../test/platformPlanFixtures';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/platformPlan', () => ({ cancelPlan: vi.fn(), changePlan: vi.fn(), getChangePreview: vi.fn() }));

const PREVIEW = { tier: 'DIAMOND', kind: 'UPGRADE', amount: 29.05, effectiveAt: '2026-12-04' };

describe('usePlanActions: onPreview', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
  });

  it('hands over the tier and the preview the dialog loaded, and nothing when that preview fails', async () => {
    const onPreview = vi.fn();
    getChangePreview.mockRejectedValueOnce(makeApiError({ status: 500 })).mockResolvedValueOnce(PREVIEW);
    const { result } = renderHook(() => usePlanActions({ plan: makePlan(), onDone: vi.fn(), onPreview }));

    act(() => result.current.requestChange('DIAMOND'));
    await waitFor(() => expect(result.current.dialogProps.confirmDisabled).toBe(false));
    expect(onPreview).not.toHaveBeenCalled();

    act(() => result.current.requestChange('DIAMOND'));
    await waitFor(() => expect(result.current.dialogProps.message).toMatch(/Você paga agora R\$\s29,05/));

    expect(onPreview).toHaveBeenCalledTimes(1);
    expect(onPreview).toHaveBeenCalledWith('DIAMOND', PREVIEW);
  });
});
