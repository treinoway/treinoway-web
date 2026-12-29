import ptBR from './locales/pt-BR';
import en from './locales/en';

const LATER = 'Se preferir, você pode assinar de novo depois dessa data.';
const STAYS = 'Seu {plan} continua ativo até {date} e não será renovado.';
const COPY = [
  ['summary', 'cancelledTitle', 'Assinatura cancelada'],
  ['summary', 'cancelled', STAYS],
  ['summary', 'cancelledHow', `${STAYS} Se reativar agora, nada é cobrado hoje: a próxima cobrança será de {amount}, em {date}. ${LATER}`],
  ['summary', 'cancelledHowDowngrade', `${STAYS} Se reativar agora, nada é cobrado hoje: a próxima cobrança será de {amount}, do {next}, em {date}. ${LATER}`],
  ['summary', 'cancelledHowNoAmount', `${STAYS} Se reativar agora, nada é cobrado hoje: a próxima cobrança será em {date}. ${LATER}`],
  ['summary', 'reactivate', 'Reativar assinatura'],
  ['summary', 'awaitingPaymentAmount', 'Pague {amount} até {date} às {time} para liberar o {next}. Até lá, você continua no {plan}.'],
  ['summary', 'awaitingPaymentAmountNoDate', 'Pague {amount} para liberar o {next}. Até lá, você continua no {plan}.'],
  ['plans', 'reactivateToChange', 'Para trocar de plano, reative a assinatura.'],
  ['reactivate', 'success', 'Assinatura reativada. Próxima cobrança de {amount} em {date}.'],
  ['reactivate', 'successCard', 'Assinatura reativada. Próxima cobrança de {amount} em {date}, no cartão final {last4}.'],
  ['reactivate', 'cardMissing', 'Nenhum cartão salvo para a renovação. Cadastre um até {date} para não perder o {plan}.'],
  ['reactivate', 'cardExpiring', 'O cartão final {last4} vence antes da próxima cobrança. Atualize-o até {date} para não perder o {plan}.'],
  ['reactivate', 'conflict', 'Não dá mais para reativar esta assinatura. Atualizamos a página com a situação atual do plano.'],
];

// Distinct placeholders of a text, sorted, since a translation may reorder them.
const placeholdersOf = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();

describe('billing copy: reactivation and open upgrade invoice', () => {
  it.each(COPY)('has billing.%s.%s in pt-BR', (section, key, text) => {
    expect(ptBR.billing[section]?.[key]).toBe(text);
  });

  it.each(COPY)('has billing.%s.%s translated in en, with the same placeholders', (section, key, text) => {
    const translated = en.billing[section]?.[key];

    expect(translated).toEqual(expect.any(String));
    expect(translated).not.toBe(text);
    expect(placeholdersOf(translated)).toEqual(placeholdersOf(text));
  });
});
