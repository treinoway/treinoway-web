import { describe, it, expect } from 'vitest';
import ptBR from './locales/pt-BR';
import en from './locales/en';
import { t } from './index';

describe('billing copy: card hint while the plan start is deferred to after the beta', () => {
  it('writes the pt-BR hint exactly as the product shows it', () => {
    expect(ptBR.billing.checkout.cardHintDeferred).toBe(
      'Cobrado na hora do pagamento, na página segura do Asaas. O plano começa a valer depois do beta.',
    );
  });

  it('writes the en hint exactly as specified', () => {
    expect(en.billing.checkout.cardHintDeferred).toBe(
      "Charged when you pay, on Asaas's secure page. Your plan starts after the beta.",
    );
  });

  it('resolves the key through t in the default locale', () => {
    expect(t('billing.checkout.cardHintDeferred')).toBe(
      'Cobrado na hora do pagamento, na página segura do Asaas. O plano começa a valer depois do beta.',
    );
  });

  it('keeps the hints that stay in use (regression guard)', () => {
    expect(ptBR.billing.checkout.cardHint).toBe('Pagamento na página segura do Asaas.');
    expect(ptBR.billing.checkout.pixHint).toBe('Pague com QR Code ou Pix copia e cola.');
    expect(en.billing.checkout.cardHint).toBe('Payment on the secure Asaas page.');
    expect(en.billing.checkout.pixHint).toBe('Pay with a QR code or Pix copy and paste.');
  });
});
