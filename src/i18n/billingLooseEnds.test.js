import { describe, it, expect } from 'vitest';
import ptBR from './locales/pt-BR';
import en from './locales/en';
import { t } from './index';

const PROVIDER_OR_METHOD = /\bpix\b|boleto|asaas|qr ?code|copia e cola|copy and paste/i;

// Every string value under a locale subtree, as `[path, text]` pairs.
const stringsOf = (node, path = '') => {
  if (typeof node === 'string') return [[path, node]];
  if (!node || typeof node !== 'object') return [];
  return Object.entries(node).flatMap(([key, value]) => stringsOf(value, path ? `${path}.${key}` : key));
};

// Paths of the strings under a subtree whose text matches the pattern.
const pathsMatching = (node, pattern) => stringsOf(node).filter(([, text]) => pattern.test(text)).map(([path]) => path);

describe('billing copy: card only, through Stripe', () => {
  it('has no Pix, boleto, QR code or Asaas in the pt-BR billing copy', () => {
    expect(pathsMatching(ptBR.billing, PROVIDER_OR_METHOD)).toEqual([]);
  });

  it('has no Pix, boleto, QR code or Asaas in the en billing copy', () => {
    expect(pathsMatching(en.billing, PROVIDER_OR_METHOD)).toEqual([]);
  });

  it('names Asaas nowhere in either locale (admin, errors and billing included)', () => {
    expect(pathsMatching(ptBR, /asaas/i)).toEqual([]);
    expect(pathsMatching(en, /asaas/i)).toEqual([]);
  });

  it('names the card payment method "Cartão de crédito"', () => {
    expect(t('billing.paymentMethod.CREDIT_CARD')).toBe('Cartão de crédito');
  });

  it('calls the charges link "Ver fatura" and drops "Abrir cobrança"', () => {
    const texts = stringsOf(ptBR.billing.charges).map(([, text]) => text);

    expect(texts).toContain('Ver fatura');
    expect(texts).not.toContain('Abrir cobrança');
  });
});
