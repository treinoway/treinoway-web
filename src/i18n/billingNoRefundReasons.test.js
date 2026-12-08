import { describe, it, expect } from 'vitest';
import ptBR from './locales/pt-BR';
import en from './locales/en';

const REASON_LINES = [
  ['OTHER_PAYMENT', 'Sem reembolso: a garantia vale só para o primeiro pagamento da conta.', /no refund.*first payment/i],
  ['WINDOW_ENDED', 'Sem reembolso: os 7 dias da garantia já passaram.', /no refund.*\b7\b.*day/i],
  ['AI_ACTIONS_EXCEEDED', 'Sem reembolso: a garantia vale para até 20 ações do iArnold.', /no refund.*\b20\b.*iArnold action/i],
  ['AI_MESSAGES_EXCEEDED', 'Sem reembolso: a garantia vale para até 50 mensagens ao iArnold.', /no refund.*\b50\b.*iArnold message/i],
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

describe('billing copy: why a cancel outside the guarantee is not refunded', () => {
  it.each(REASON_LINES)('has the %s line once in pt-BR, under billing.cancel', (_reason, ptText) => {
    const paths = billingPathsOf(ptText);

    expect(paths).toHaveLength(1);
    expect(paths[0].startsWith('cancel.')).toBe(true);
  });

  it.each(REASON_LINES)('has the %s line in en under the same key, translated', (_reason, ptText, enPattern) => {
    const paths = billingPathsOf(ptText);

    expect(paths).toHaveLength(1);
    const enText = valueAt(en.billing, paths[0]) ?? '';
    expect(enText).toMatch(enPattern);
    expect(enText).not.toBe(ptText);
    expect(enText).not.toMatch(/reembolso|garantia/i);
  });

  it('gives each reason its own line', () => {
    const paths = REASON_LINES.flatMap(([, ptText]) => billingPathsOf(ptText));

    expect(new Set(paths).size).toBe(REASON_LINES.length);
  });
});
