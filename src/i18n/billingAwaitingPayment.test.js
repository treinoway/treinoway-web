import ptBR from './locales/pt-BR';
import en from './locales/en';

const COPY = [
  ['summary', 'awaitingPaymentTitle', 'Upgrade para o {plan} aguardando pagamento'],
  ['summary', 'awaitingPayment', 'Você continua no {plan} até o pagamento ser confirmado.'],
  ['summary', 'awaitingPaymentHow', 'Você continua no {plan} até o pagamento ser confirmado. Abra a fatura em aberto para pagar, com o mesmo cartão ou com outro. Para desistir, use "Manter {plan}".'],
  ['summary', 'payInvoice', 'Pagar fatura'],
  ['plans', 'awaitingPayment', 'Aguardando pagamento'],
  ['change', 'notAllowed', 'Não foi possível mudar de plano agora. Atualizamos a página com a situação da sua assinatura.'],
];

// Placeholders of a text, in order.
const placeholdersOf = (text) => text.match(/\{\w+\}/g) ?? [];

describe('billing copy: upgrade waiting for payment', () => {
  it.each(COPY)('has billing.%s.%s in pt-BR', (section, key, text) => {
    expect(ptBR.billing[section][key]).toBe(text);
  });

  it.each(COPY)('has billing.%s.%s translated in en, with the same placeholders', (section, key, text) => {
    const translated = en.billing[section][key];

    expect(translated).toEqual(expect.any(String));
    expect(translated).not.toBe(text);
    expect(placeholdersOf(translated)).toEqual(placeholdersOf(text));
  });
});
