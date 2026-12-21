import { describe, it, expect } from 'vitest';
import ptBR from './locales/pt-BR';
import en from './locales/en';

const TRIAL_ALLOWANCE_PT = /\{\w+\} ações de IA no teste/;
const TRIAL_ALLOWANCE_EN = /\{\w+\} AI actions in the trial/;
const TRIAL_USAGE_LABEL_PT = 'Ações do iArnold no teste';
const TRIAL_USAGE_LABEL_EN = 'iArnold actions in the trial';
const DIAMOND_OR_UNLIMITED_TRIAL = /(teste|trial)[^.]*(Diamond|ilimitad|sem limite|unlimited|no limit)|(Diamond|ilimitad|sem limite|unlimited|no limit)[^.]*(teste|trial)/i;

// Lists the dotted paths of every string leaf under a node.
const leafPaths = (node, prefix = '') =>
  Object.entries(node).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') return [path];
    return value && typeof value === 'object' && !Array.isArray(value) ? leafPaths(value, path) : [];
  });

// Reads the value at a dotted path of a node.
const valueAt = (node, path) => path.split('.').reduce((current, key) => current?.[key], node);

// Paths of the billing strings of a locale that satisfy the given test.
const billingPathsWhere = (locale, matches) => leafPaths(locale.billing).filter((path) => matches(valueAt(locale.billing, path)));

describe('billing copy: iArnold allowance of the trial', () => {
  it('has a banner sentence with the allowance as a placeholder, in pt-BR and in en under the same key', () => {
    const paths = billingPathsWhere(ptBR, (text) => TRIAL_ALLOWANCE_PT.test(text));

    expect(paths.length).toBeGreaterThan(0);
    expect(paths.every((path) => path.startsWith('banner.'))).toBe(true);
    expect(paths.map((path) => [path, TRIAL_ALLOWANCE_EN.test(valueAt(en.billing, path) ?? '')])).toEqual(paths.map((path) => [path, true]));
  });

  it('writes no fixed number of actions in the banner sentence', () => {
    const paths = billingPathsWhere(ptBR, (text) => /ações de IA no teste/.test(text));

    expect(paths.length).toBeGreaterThan(0);
    expect(paths.filter((path) => /\d/.test(valueAt(ptBR.billing, path)) || /\d/.test(valueAt(en.billing, path) ?? ''))).toEqual([]);
  });

  it('does not call the allowance of the trial monthly in either language', () => {
    const paths = billingPathsWhere(ptBR, (text) => /ações de IA no teste/.test(text));

    expect(paths.length).toBeGreaterThan(0);
    expect(paths.filter((path) => /mês|mensal/i.test(valueAt(ptBR.billing, path)))).toEqual([]);
    expect(paths.filter((path) => /month/i.test(valueAt(en.billing, path) ?? ''))).toEqual([]);
  });

  it('labels the usage of the trial in pt-BR and in en under the same key of billing.usage', () => {
    const paths = billingPathsWhere(ptBR, (text) => text === TRIAL_USAGE_LABEL_PT);

    expect(paths).toHaveLength(1);
    expect(paths[0].startsWith('usage.')).toBe(true);
    expect(valueAt(en.billing, paths[0])).toBe(TRIAL_USAGE_LABEL_EN);
  });

  it('keeps the monthly usage label for the plans outside the trial (regression guard)', () => {
    expect(ptBR.billing.usage.aiActions).toBe('Ações do iArnold neste mês');
    expect(en.billing.usage.aiActions).toBe('iArnold actions this month');
  });

  it('keeps the trial copy the banner already has (regression guard)', () => {
    expect(ptBR.billing.banner.trialTitle.other).toBe('Faltam {n} dias do seu teste.');
    expect(ptBR.billing.banner.trialBody).toBe('Sem assinatura, a conta vai para o Grátis em {date}.');
    expect(en.billing.banner.trialTitle.other).toBe('{n} days left in your trial.');
    expect(en.billing.banner.trialBody).toBe('Without a subscription, the account moves to Free on {date}.');
  });

  it('promises no Diamond or unlimited iArnold for the trial in any billing string (regression guard)', () => {
    const offending = [ptBR, en].flatMap((locale) => billingPathsWhere(locale, (text) => DIAMOND_OR_UNLIMITED_TRIAL.test(text)));

    expect(offending).toEqual([]);
  });
});
