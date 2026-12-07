import api from './axios';
import {
  getPlatformPlan,
  getPlanCatalog,
  getPlanPayments,
  checkoutPlan,
  changePlan,
  cancelPlan,
  setActiveStudents,
} from './platformPlan';

vi.mock('./axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('platformPlan api', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('getPlatformPlan reads the plan of the trainer and returns the body', async () => {
    api.get.mockResolvedValue({ data: { tier: 'PRO', billingEnabled: true } });

    const result = await getPlatformPlan();

    expect(api.get).toHaveBeenCalledWith('/trainer/platform-plan');
    expect(result).toEqual({ tier: 'PRO', billingEnabled: true });
  });

  it('getPlanCatalog reads the catalog and returns the body', async () => {
    api.get.mockResolvedValue({ data: { trialDays: 14, plans: [] } });

    const result = await getPlanCatalog();

    expect(api.get).toHaveBeenCalledWith('/trainer/platform-plan/catalog');
    expect(result).toEqual({ trialDays: 14, plans: [] });
  });

  it('getPlanPayments reads the charges and returns the payments array', async () => {
    api.get.mockResolvedValue({ data: { payments: [{ id: 'pay-1' }] } });

    const result = await getPlanPayments();

    expect(api.get).toHaveBeenCalledWith('/trainer/platform-plan/payments');
    expect(result).toEqual([{ id: 'pay-1' }]);
  });

  it('checkoutPlan posts tier, cycle, payment method and tax id', async () => {
    api.post.mockResolvedValue({ data: { checkoutUrl: 'https://asaas.example/i/1', pixCopyPaste: null } });

    const result = await checkoutPlan({
      tier: 'PLATINUM',
      billingType: 'CREDIT_CARD',
      billingCycle: 'YEARLY',
      cpfCnpj: '52998224725',
    });

    expect(api.post).toHaveBeenCalledWith('/trainer/platform-plan/checkout', {
      tier: 'PLATINUM',
      billingType: 'CREDIT_CARD',
      billingCycle: 'YEARLY',
      cpfCnpj: '52998224725',
    });
    expect(result).toEqual({ checkoutUrl: 'https://asaas.example/i/1', pixCopyPaste: null });
  });

  it('checkoutPlan leaves the tax id out of the body when none is given', async () => {
    api.post.mockResolvedValue({ data: {} });

    await checkoutPlan({ tier: 'PRO', billingType: 'PIX', billingCycle: 'MONTHLY' });

    expect(api.post).toHaveBeenCalledWith('/trainer/platform-plan/checkout', {
      tier: 'PRO',
      billingType: 'PIX',
      billingCycle: 'MONTHLY',
    });
  });

  it('changePlan posts the new tier and returns the body', async () => {
    api.post.mockResolvedValue({ data: { tier: 'PRO', pendingTier: 'PLATINUM', amount: 31.2 } });

    const result = await changePlan('PLATINUM');

    expect(api.post).toHaveBeenCalledWith('/trainer/platform-plan/change', { tier: 'PLATINUM' });
    expect(result).toEqual({ tier: 'PRO', pendingTier: 'PLATINUM', amount: 31.2 });
  });

  it('cancelPlan posts to the cancel endpoint and returns the body', async () => {
    api.post.mockResolvedValue({ data: { cancelAtPeriodEnd: true } });

    const result = await cancelPlan();

    expect(api.post.mock.calls[0][0]).toBe('/trainer/platform-plan/cancel');
    expect(result).toEqual({ cancelAtPeriodEnd: true });
  });

  it('setActiveStudents puts the chosen ids and returns the body', async () => {
    api.put.mockResolvedValue({ data: { active: 3, blocked: 2, cap: 3 } });

    const result = await setActiveStudents(['s1', 's2', 's3']);

    expect(api.put).toHaveBeenCalledWith('/trainer/platform-plan/active-students', { studentIds: ['s1', 's2', 's3'] });
    expect(result).toEqual({ active: 3, blocked: 2, cap: 3 });
  });

  it('lets a request failure reach the caller untouched', async () => {
    const failure = Object.assign(new Error('boom'), { userMessage: 'CPF ou CNPJ inválido.' });
    api.post.mockRejectedValue(failure);

    await expect(checkoutPlan({ tier: 'PRO', billingType: 'PIX', billingCycle: 'MONTHLY' })).rejects.toBe(failure);
  });
});
