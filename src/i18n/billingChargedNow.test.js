import { describe, it, expect } from 'vitest';
import ptBR from './locales/pt-BR';
import en from './locales/en';
import { tf } from './index';

const LOCALES = [['pt-BR', ptBR], ['en', en]];
const NEW_KEYS = ['cardChargedNow', 'paidEarlyNote'];

describe('billing copy: card charged at once, plan starting later', () => {
  it.each(LOCALES)('has both sentences as non-empty strings under billing.payment (%s)', (_name, locale) => {
    const values = NEW_KEYS.map((key) => [key, typeof locale.billing.payment[key] === 'string' && locale.billing.payment[key].trim().length > 0]);

    expect(values).toEqual(NEW_KEYS.map((key) => [key, true]));
  });

  it.each(LOCALES)('takes the start date as the {date} placeholder of the card sentence (%s)', (_name, locale) => {
    expect(locale.billing.payment.cardChargedNow).toEqual(expect.stringContaining('{date}'));
  });

  it.each(LOCALES)('needs no placeholder in the sentence about paying earlier (%s)', (_name, locale) => {
    expect(locale.billing.payment.paidEarlyNote).toEqual(expect.stringMatching(/^[^{}]+$/));
  });

  it('writes the pt-BR sentences exactly as the product shows them', () => {
    expect(ptBR.billing.payment.cardChargedNow).toBe('No cartão, a cobrança é feita na hora do pagamento. Seu plano começa a valer em {date}.');
    expect(ptBR.billing.payment.paidEarlyNote).toBe('Se pagar antes, o plano começa a valer na mesma data.');
  });

  it('writes the en sentences exactly as specified', () => {
    expect(en.billing.payment.cardChargedNow).toBe('Your card is charged when you pay. Your plan starts on {date}.');
    expect(en.billing.payment.paidEarlyNote).toBe('If you pay earlier, your plan still starts on that date.');
  });

  it('fills the date into the card sentence through tf', () => {
    expect(tf('billing.payment.cardChargedNow', { date: '30/03/2027' })).toBe(
      'No cartão, a cobrança é feita na hora do pagamento. Seu plano começa a valer em 30/03/2027.',
    );
  });

  it('keeps the payment copy that stays in use (regression guard)', () => {
    expect(ptBR.billing.payment.firstCharge).toBe('Primeira cobrança em {date}');
    expect(ptBR.billing.payment.afterPay).toBe('O plano é ativado quando o pagamento for confirmado.');
    expect(en.billing.payment.firstCharge).toBe('First charge on {date}');
    expect(en.billing.payment.afterPay).toBe('The plan is activated when the payment is confirmed.');
  });
});
