import { describe, expect, it } from 'vitest';
import { buildCycleLabels } from './paymentRowText';

const TODAY = '2026-12-10';

describe('buildCycleLabels', () => {
  it('names the charge after its cycle and due date', () => {
    expect(buildCycleLabels({ dueDate: '2026-12-01', cycleStartDate: '2026-12-01', cycleEndDate: '2026-12-31' }, TODAY)).toEqual({
      title: '01/12 – 31/12/2026',
      markPaidAria: 'Marcar pago: cobrança de 01/12',
      menuAria: 'Ações da cobrança de 01/12',
    });
  });

  it('writes the years when the cycle or the due date is in another one', () => {
    const labels = buildCycleLabels({ dueDate: '2025-12-15', cycleStartDate: '2025-12-15', cycleEndDate: '2026-01-14' }, TODAY);
    expect(labels.title).toBe('15/12/2025 – 14/01/2026');
    expect(labels.menuAria).toBe('Ações da cobrança de 15/12/2025');
  });

  it('shows dashes for missing dates', () => {
    expect(buildCycleLabels({ dueDate: null, cycleStartDate: '2026-12-01', cycleEndDate: null }, TODAY)).toEqual({
      title: '—',
      markPaidAria: 'Marcar pago: cobrança de —',
      menuAria: 'Ações da cobrança de —',
    });
  });
});
