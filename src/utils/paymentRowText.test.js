import { describe, it, expect, vi } from 'vitest';
import { isOpenPayment, buildDateText, buildPlanText, buildMenuItems } from './paymentRowText';
import { PAYMENT_STATUS, SUBSCRIPTION_STATUS } from './subscriptionHelpers';

const TODAY = '2026-12-01';

// Builds a charge with sensible defaults, overridden per test.
const makePayment = (overrides = {}) => ({
  id: 'pay-1',
  effectiveStatus: PAYMENT_STATUS.PENDING,
  dueDate: '2026-12-10',
  paidAt: null,
  plan: { name: 'Mensal Premium' },
  subscriptionStatus: SUBSCRIPTION_STATUS.ACTIVE,
  ...overrides,
});

// Builds a fresh set of row-menu handler spies.
const makeHandlers = () => ({
  onEdit: vi.fn(),
  onRevert: vi.fn(),
  onMarkPaidOnDate: vi.fn(),
  onVoid: vi.fn(),
});

describe('isOpenPayment', () => {
  it('is true for overdue and pending charges', () => {
    expect(isOpenPayment(makePayment({ effectiveStatus: PAYMENT_STATUS.OVERDUE }))).toBe(true);
    expect(isOpenPayment(makePayment({ effectiveStatus: PAYMENT_STATUS.PENDING }))).toBe(true);
  });

  it('is false for paid and cancelled charges', () => {
    expect(isOpenPayment(makePayment({ effectiveStatus: PAYMENT_STATUS.PAID }))).toBe(false);
    expect(isOpenPayment(makePayment({ effectiveStatus: PAYMENT_STATUS.CANCELLED }))).toBe(false);
  });
});

describe('buildDateText', () => {
  it('shows the paid-on date (São Paulo calendar) for a paid charge', () => {
    const payment = makePayment({
      effectiveStatus: PAYMENT_STATUS.PAID,
      dueDate: '2026-11-25',
      paidAt: '2026-11-28T15:00:00.000Z',
    });
    expect(buildDateText(payment, TODAY)).toBe('Paga em 28/11');
  });

  it('converts a late-night UTC paidAt to the São Paulo date', () => {
    const payment = makePayment({
      effectiveStatus: PAYMENT_STATUS.PAID,
      paidAt: '2026-11-29T01:30:00.000Z',
    });
    expect(buildDateText(payment, TODAY)).toBe('Paga em 28/11');
  });

  it('shows the void due text for a cancelled charge', () => {
    const payment = makePayment({ effectiveStatus: PAYMENT_STATUS.CANCELLED, dueDate: '2026-11-05' });
    expect(buildDateText(payment, TODAY)).toBe('Venc. 05/11');
  });

  it('shows the past-due text for an overdue charge', () => {
    const payment = makePayment({ effectiveStatus: PAYMENT_STATUS.OVERDUE, dueDate: '2026-11-20' });
    expect(buildDateText(payment, TODAY)).toBe('Venceu 20/11');
  });

  it('shows the future text for a pending charge due later', () => {
    const payment = makePayment({ dueDate: '2026-12-10' });
    expect(buildDateText(payment, TODAY)).toBe('Vence 10/12');
  });

  it('shows the future text for a pending charge due today', () => {
    const payment = makePayment({ dueDate: TODAY });
    expect(buildDateText(payment, TODAY)).toBe('Vence 01/12');
  });

  it('shows the past-due text for a pending charge already past its due date', () => {
    const payment = makePayment({ dueDate: '2026-11-30' });
    expect(buildDateText(payment, TODAY)).toBe('Venceu 30/11');
  });

  it('includes the year when the due date is in another year', () => {
    const payment = makePayment({ effectiveStatus: PAYMENT_STATUS.OVERDUE, dueDate: '2025-12-15' });
    expect(buildDateText(payment, TODAY)).toBe('Venceu 15/12/2025');
  });
});

describe('buildPlanText', () => {
  it('returns the plan name', () => {
    expect(buildPlanText(makePayment())).toBe('Mensal Premium');
  });

  it('falls back to the generic plan name when the charge has no plan', () => {
    expect(buildPlanText(makePayment({ plan: null }))).toBe('Plano');
    expect(buildPlanText(makePayment({ plan: { name: '' } }))).toBe('Plano');
  });

  it('appends the cancelled-plan suffix when the subscription was cancelled', () => {
    const payment = makePayment({ subscriptionStatus: SUBSCRIPTION_STATUS.CANCELLED });
    expect(buildPlanText(payment)).toBe('Mensal Premium · plano cancelado');
  });

  it('appends the suffix to the fallback name too', () => {
    const payment = makePayment({ plan: null, subscriptionStatus: SUBSCRIPTION_STATUS.CANCELLED });
    expect(buildPlanText(payment)).toBe('Plano · plano cancelado');
  });
});

describe('buildMenuItems', () => {
  it('offers edit and revert, in that order, for a paid charge', () => {
    const payment = makePayment({ effectiveStatus: PAYMENT_STATUS.PAID });
    const handlers = makeHandlers();
    const items = buildMenuItems(payment, handlers);

    expect(items.map((item) => item.label)).toEqual(['Editar cobrança', 'Voltar para pendente']);
    expect(items.some((item) => item.danger)).toBe(false);

    items[0].onClick();
    expect(handlers.onEdit).toHaveBeenCalledTimes(1);
    expect(handlers.onEdit).toHaveBeenCalledWith(payment);

    items[1].onClick();
    expect(handlers.onRevert).toHaveBeenCalledTimes(1);
    expect(handlers.onRevert).toHaveBeenCalledWith(payment);

    expect(handlers.onMarkPaidOnDate).not.toHaveBeenCalled();
    expect(handlers.onVoid).not.toHaveBeenCalled();
  });

  it('offers only register payment for a cancelled charge', () => {
    const payment = makePayment({ effectiveStatus: PAYMENT_STATUS.CANCELLED });
    const handlers = makeHandlers();
    const items = buildMenuItems(payment, handlers);

    expect(items.map((item) => item.label)).toEqual(['Registrar pagamento…']);
    expect(items[0].danger).toBeFalsy();

    items[0].onClick();
    expect(handlers.onMarkPaidOnDate).toHaveBeenCalledTimes(1);
    expect(handlers.onMarkPaidOnDate).toHaveBeenCalledWith(payment);

    expect(handlers.onEdit).not.toHaveBeenCalled();
    expect(handlers.onRevert).not.toHaveBeenCalled();
    expect(handlers.onVoid).not.toHaveBeenCalled();
  });

  it.each([PAYMENT_STATUS.PENDING, PAYMENT_STATUS.OVERDUE])(
    'offers mark-paid-on-date, edit and a danger void for an open (%s) charge',
    (status) => {
      const payment = makePayment({ effectiveStatus: status });
      const handlers = makeHandlers();
      const items = buildMenuItems(payment, handlers);

      expect(items.map((item) => item.label)).toEqual([
        'Marcar pago em outra data…',
        'Editar cobrança',
        'Anular cobrança',
      ]);
      expect(items.map((item) => item.danger === true)).toEqual([false, false, true]);

      items[0].onClick();
      expect(handlers.onMarkPaidOnDate).toHaveBeenCalledTimes(1);
      expect(handlers.onMarkPaidOnDate).toHaveBeenCalledWith(payment);

      items[1].onClick();
      expect(handlers.onEdit).toHaveBeenCalledTimes(1);
      expect(handlers.onEdit).toHaveBeenCalledWith(payment);

      items[2].onClick();
      expect(handlers.onVoid).toHaveBeenCalledTimes(1);
      expect(handlers.onVoid).toHaveBeenCalledWith(payment);

      expect(handlers.onRevert).not.toHaveBeenCalled();
    },
  );
});
