import { describe, it, expect, beforeEach } from 'vitest';
import { translateError, setLocale } from './index';
import { getErrorMessage } from '../utils/errorMessages';
import ptBR from './locales/pt-BR';
import en from './locales/en';

const PT_TERMS = 'Garantia de 7 dias no primeiro pagamento da conta: cancele nesta tela e devolvemos o valor, desde que tenha usado até 20 ações e 50 mensagens do iArnold. Não vale depois de renovação, troca de plano ou assinatura anterior. Renova a cada {cycle}; cancele quando quiser.';
const EN_TERMS = "7-day guarantee on your account's first payment: cancel on this screen and we refund you, as long as you have used at most 20 iArnold actions and 50 iArnold messages. It does not apply after a renewal, a plan change or an earlier subscription. Renews every {cycle}; cancel anytime.";
const PT_FOOTNOTE = 'Garantia de 7 dias no primeiro pagamento da conta, para quem usou até 20 ações e 50 mensagens do iArnold.';
const EN_FOOTNOTE = "7-day guarantee on your account's first payment, for those who used at most 20 iArnold actions and 50 iArnold messages.";

const NEW_COPY = [
  [
    'cancel question inside the guarantee, paid tier',
    'Você está na garantia de 7 dias. Ao cancelar, devolvemos o valor pago e sua conta vai para o plano Grátis agora.',
    /7-day guarantee.*refund.*Free/i,
  ],
  [
    'cancel question inside the guarantee, bought during the beta',
    'Você está na garantia de 7 dias. Ao cancelar, devolvemos o valor pago e você continua no beta.',
    /7-day guarantee.*refund.*beta/i,
  ],
  [
    'cancel question outside the guarantee, bought during the beta, with the start date',
    'Seu plano {plan} começa em {date} e não será renovado. O valor pago não é devolvido.',
    /\{plan\}.*\{date\}.*not (be )?renew.*not (be )?refund/i,
  ],
  [
    'cancel question outside the guarantee, bought during the beta, without a date',
    'Seu plano {plan} não será renovado. O valor pago não é devolvido.',
    /\{plan\}.*not (be )?renew.*not (be )?refund/i,
  ],
  [
    'success toast of a refunded cancel',
    'Assinatura cancelada. O reembolso foi solicitado e volta pelo mesmo meio de pagamento.',
    /cancel+ed.*refund.*same payment method/i,
  ],
];

const MESSAGE_CODES = [
  [
    'platformPlan.refundFailed',
    502,
    'Não foi possível solicitar o reembolso agora. Tente novamente em instantes.',
    'We could not request the refund right now. Please try again shortly.',
  ],
  [
    'platformPlan.aiTrialDailyLimit',
    403,
    'Você atingiu o limite de 30 mensagens por dia do iArnold no período de teste. Volte amanhã ou assine um plano.',
    'You have reached the limit of 30 iArnold messages per day during the free trial. Come back tomorrow or subscribe to a plan.',
  ],
];

// Lists the dotted paths of every string leaf under a node.
const leafPaths = (node, prefix = '') =>
  Object.entries(node).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') return [path];
    return value && typeof value === 'object' && !Array.isArray(value) ? leafPaths(value, path) : [];
  });

// Reads the value at a dotted path of a node.
const valueAt = (node, path) => path.split('.').reduce((current, key) => current?.[key], node);

// Paths of the pt-BR billing strings that are exactly the given text.
const billingPathsOf = (text) => leafPaths(ptBR.billing).filter((path) => valueAt(ptBR.billing, path) === text);

// Names of the `{placeholders}` of a string, sorted.
const placeholdersOf = (text) => [...(text ?? '').matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort();

// Error as Axios delivers it for a service answer whose `error` code the web has no translation for.
const makeServiceError = (status, messageCode) => {
  const failure = new Error(`Request failed with status code ${status}`);
  failure.response = { status, data: { error: 'CODE_WITHOUT_OWN_TRANSLATION', messageCode, message: 'RAW SERVER MESSAGE' } };
  return failure;
};

describe('billing copy: 7-day guarantee', () => {
  beforeEach(() => {
    setLocale('pt-BR');
  });

  describe('guarantee rule on the purchase screens', () => {
    it('states the rule in the terms of the checkout, in both locales', () => {
      expect(ptBR.billing.checkout.terms).toBe(PT_TERMS);
      expect(en.billing.checkout.terms).toBe(EN_TERMS);
    });

    it('states the rule in the footnote of the plans, in both locales, with no Pix', () => {
      expect(ptBR.billing.plans.footnote.startsWith(PT_FOOTNOTE)).toBe(true);
      expect(en.billing.plans.footnote.startsWith(EN_FOOTNOTE)).toBe(true);
      expect(ptBR.billing.plans.footnote).not.toMatch(/pix|boleto/i);
      expect(en.billing.plans.footnote).not.toMatch(/pix|boleto/i);
    });
  });

  describe('cancel dialog and toast', () => {
    it.each(NEW_COPY)('has the %s once in pt-BR, under billing.cancel', (_label, ptText) => {
      const paths = billingPathsOf(ptText);

      expect(paths).toHaveLength(1);
      expect(paths[0].startsWith('cancel.')).toBe(true);
    });

    it.each(NEW_COPY)('has the %s in en under the same key, translated, with the same placeholders', (_label, ptText, enPattern) => {
      const paths = billingPathsOf(ptText);

      expect(paths).toHaveLength(1);
      const enText = valueAt(en.billing, paths[0]) ?? '';
      expect(enText).toMatch(enPattern);
      expect(enText).not.toBe(ptText);
      expect(placeholdersOf(enText)).toEqual(placeholdersOf(ptText));
    });

    it('keeps the cancel copy of a subscriber outside the guarantee (regression guard)', () => {
      expect(ptBR.billing.cancel.message).toBe(
        'Cancelar assinatura? Você continua no {plan} até {date}. Depois disso a conta vai para o Grátis e nenhum dado é apagado.',
      );
      expect(ptBR.billing.cancel.messageNoDate).toBe('Cancelar a assinatura do {plan}? A conta vai para o Grátis e nenhum dado é apagado.');
      expect(ptBR.billing.cancel.success).toBe('Assinatura cancelada.');
      expect(ptBR.billing.cancel.confirm).toBe('Cancelar assinatura');
      expect(ptBR.billing.cancel.keep).toBe('Manter assinatura');
      expect(en.billing.cancel.success).toBe('Subscription canceled.');
    });
  });

  describe('service messageCodes', () => {
    it.each(MESSAGE_CODES)('translates %s in pt-BR and en', (messageCode, _status, ptText, enText) => {
      expect(ptBR.messageCodes[messageCode]).toBe(ptText);
      expect(en.messageCodes[messageCode]).toBe(enText);
    });

    it.each(MESSAGE_CODES)('translateError resolves %s from the messageCode, not from the raw server message', (messageCode, status, ptText) => {
      expect(translateError(makeServiceError(status, messageCode))).toBe(ptText);
    });

    it.each(MESSAGE_CODES)('gives %s the same message through the path of the Axios interceptor (userMessage)', (messageCode, status, ptText) => {
      expect(getErrorMessage(makeServiceError(status, messageCode))).toBe(ptText);
    });
  });
});
