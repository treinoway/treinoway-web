import { describe, it, expect } from 'vitest';
import ptBR from './locales/pt-BR';
import en from './locales/en';

describe('billing copy: founder price only on the first subscription', () => {
  it('offers the founder price on the first subscription in both locales', () => {
    expect(ptBR.billing.plans.founderOfferIntro).toBe('Preço de Fundador na primeira assinatura: {percent}% de desconto do Pro em diante, enquanto você for assinante. Quem começa pelo Starter não tem esse desconto depois.');
    expect(en.billing.plans.founderOfferIntro).toBe("Founder price on your first subscription: {percent}% off from Pro up, for as long as you stay subscribed. If you start on Starter, you won't get this discount later.");
  });

  it('says in both locales that cancelling loses the founder price, with no number of days', () => {
    expect(ptBR.billing.cancel.founderRule).toBe('Ao cancelar, você perde o preço de Fundador. Se assinar de novo, paga o preço cheio.');
    expect(en.billing.cancel.founderRule).toBe('If you cancel, you lose the Founder price. If you subscribe again, you pay the full price.');
  });

  it('keeps the intro of a founder price already in use (regression guard)', () => {
    expect(ptBR.billing.plans.founderIntro).toBe('Preço de Fundador: {percent}% de desconto do Pro em diante, enquanto você for assinante.');
    expect(en.billing.plans.founderIntro).toBe('Founder price: {percent}% off from Pro up, for as long as you stay subscribed.');
  });
});
