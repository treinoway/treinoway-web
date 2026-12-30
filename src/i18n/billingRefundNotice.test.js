import { describe, it, expect } from 'vitest';
import ptBR from './locales/pt-BR';
import en from './locales/en';

describe('billing copy: refunded charge', () => {
  it('has the card statement delay under billing.charges.refundNotice in both locales', () => {
    expect(ptBR.billing.charges.refundNotice).toBe('O valor pode levar até 10 dias úteis para aparecer na fatura do cartão.');
    expect(en.billing.charges.refundNotice).toBe('The amount can take up to 10 business days to show on your card statement.');
  });
});
