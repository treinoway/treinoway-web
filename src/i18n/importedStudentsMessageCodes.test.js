import en from './locales/en';
import ptBR from './locales/pt-BR';

const CODES = ['student.cannotLinkSelf', 'student.accountDeactivated'];

describe('student messageCodes used by the link and import flows', () => {
  it.each(CODES)('%s is translated in pt-BR and en', (code) => {
    expect(ptBR.messageCodes[code]).toEqual(expect.any(String));
    expect(en.messageCodes[code]).toEqual(expect.any(String));
  });
});
