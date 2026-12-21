import { describe, it, expect } from 'vitest';
import ptBR from './locales/pt-BR';
import en from './locales/en';

const PT_NO_REFUND = 'Assinatura cancelada sem reembolso: o prazo da garantia terminou. Seu plano continua até o fim do período pago.';
const PT_CONFLICT = 'Sua assinatura mudou enquanto você estava nesta tela. Atualizamos as informações; confira antes de tentar de novo.';
const PT_CHECKOUT_CONFLICT = 'Já existe uma assinatura em andamento. Aguarde um instante e tente de novo.';

// Names of the `{placeholders}` of a string, sorted.
const placeholdersOf = (text) => [...(text ?? '').matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort();

describe('billing copy: review fixes of the cancel flow', () => {
  it('has the no-refund success toast under billing.cancel.noRefundSuccess in pt-BR', () => {
    expect(ptBR.billing.cancel.noRefundSuccess).toBe(PT_NO_REFUND);
  });

  it('translates billing.cancel.noRefundSuccess to en with the same placeholders', () => {
    const text = en.billing.cancel.noRefundSuccess ?? '';

    expect(text).toMatch(/cancel+ed/i);
    expect(text).toMatch(/(no|without|not) (be )?refund/i);
    expect(text).toMatch(/guarantee/i);
    expect(text).toMatch(/(end of|until).*paid period|paid period.*end/i);
    expect(text).not.toBe(PT_NO_REFUND);
    expect(placeholdersOf(text)).toEqual(placeholdersOf(PT_NO_REFUND));
  });

  it('has the conflict toast under billing.cancel.conflict in pt-BR', () => {
    expect(ptBR.billing.cancel.conflict).toBe(PT_CONFLICT);
  });

  it('translates billing.cancel.conflict to en with the same placeholders', () => {
    const text = en.billing.cancel.conflict ?? '';

    expect(text).toMatch(/subscription.*changed/i);
    expect(text).toMatch(/(updated|refreshed|reloaded)/i);
    expect(text).toMatch(/(check|review)/i);
    expect(text).not.toBe(PT_CONFLICT);
    expect(placeholdersOf(text)).toEqual(placeholdersOf(PT_CONFLICT));
  });

  it('keeps the checkout conflict error text used by the checkout (regression guard)', () => {
    expect(ptBR.errors.PLATFORM_PLAN_CHECKOUT_CONFLICT).toBe(PT_CHECKOUT_CONFLICT);
    expect(en.errors.PLATFORM_PLAN_CHECKOUT_CONFLICT).toBe('A subscription is already in progress. Wait a moment and try again.');
  });
});
