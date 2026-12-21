import { translateError, setLocale } from './index';
import { getErrorMessage } from '../utils/errorMessages';
import en from './locales/en';

const GENERIC_CONFLICT = 'Este registro já existe.';

const PT_BR_COPY = [
  ['PLATFORM_PLAN_CHECKOUT_CONFLICT', 'Já existe uma assinatura em andamento. Aguarde um instante e tente de novo.'],
  ['PLATFORM_PLAN_CHANGE_NOT_ALLOWED', 'Não é possível mudar de plano agora. Há uma mudança pendente ou a assinatura foi cancelada.'],
  ['PLATFORM_PLAN_NO_PAID_SUBSCRIPTION', 'Você ainda não tem uma assinatura paga. Assine um plano primeiro.'],
  ['ALREADY_ON_TIER', 'Você já está neste plano.'],
];

// The 409 the service answers for a refused checkout, change or cancel: the code varies, the messageCode is always the generic conflict.
const makeConflict = (errorCode) => {
  const failure = new Error('Request failed with status code 409');
  failure.response = { status: 409, data: { error: errorCode, messageCode: 'resource.conflict', message: 'RAW SERVER MESSAGE' } };
  return failure;
};

describe('platform plan conflict errors (review fixes)', () => {
  beforeEach(() => {
    setLocale('pt-BR');
  });

  it.each(PT_BR_COPY)('translates %s to its own pt-BR message, not the generic conflict', (errorCode, message) => {
    const translated = translateError(makeConflict(errorCode));

    expect(translated).toBe(message);
    expect(translated).not.toBe(GENERIC_CONFLICT);
  });

  it.each(PT_BR_COPY)('gives %s the same message through the path of the Axios interceptor (userMessage)', (errorCode, message) => {
    expect(getErrorMessage(makeConflict(errorCode))).toBe(message);
  });

  it.each(PT_BR_COPY)('has an English message of its own for %s', (errorCode, ptBrMessage) => {
    const message = en.errors[errorCode];

    expect(typeof message).toBe('string');
    expect(String(message).trim().length).toBeGreaterThan(10);
    expect(message).not.toBe(ptBrMessage);
    expect(message).not.toBe(GENERIC_CONFLICT);
  });

  it('gives the four codes four different English messages', () => {
    const messages = PT_BR_COPY.map(([errorCode]) => en.errors[errorCode]);

    expect(messages.every((message) => typeof message === 'string')).toBe(true);
    expect(new Set(messages).size).toBe(PT_BR_COPY.length);
  });

  it('keeps the generic message for a conflict with a code the web does not know', () => {
    expect(translateError(makeConflict('SOME_OTHER_CONFLICT'))).toBe(GENERIC_CONFLICT);
  });
});
