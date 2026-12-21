import { describe, it, expect } from 'vitest';
import ptBR from './locales/pt-BR';
import en from './locales/en';

const COPY = [
  ['summary sentence with the start date', 'summary.', /^Plano \{\w+\} contratado: começa em \{\w+\}\.$/, /^\{\w+\} plan purchased: it starts on \{\w+\}\.$/],
  ['summary sentence without a date', 'summary.', /^Plano \{\w+\} contratado: começa depois do beta\.$/, /^\{\w+\} plan purchased: it starts after the beta\.$/],
  ['plan card tag with the start date', 'plans.', /^Começa em \{\w+\}$/, /^Starts on \{\w+\}$/],
  ['plan card tag without a date', 'plans.', /^Começa depois do beta$/, /^Starts after the beta$/],
  ['plan card marker', 'plans.', /^Plano contratado$/, /^Purchased plan$/],
  ['plans caption', 'plans.', /^Você poderá mudar de plano depois que o \{\w+\} começar\.$/, /^You can change plans once \{\w+\} starts\.$/],
  ['banner title with the start date', 'banner.', /^Seu plano \{\w+\} começa em \{\w+\}\.$/, /^Your \{\w+\} plan starts on \{\w+\}\.$/],
  ['banner title without a date', 'banner.', /^Seu plano \{\w+\} começa depois do beta\.$/, /^Your \{\w+\} plan starts after the beta\.$/],
  ['banner body', 'banner.', /^Até lá você continua no beta\.$/, /^Until then you stay on the beta\.$/],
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

// Paths of the billing strings of a locale that satisfy the given test.
const billingPathsWhere = (locale, matches) => leafPaths(locale.billing).filter((path) => matches(valueAt(locale.billing, path)));

// Names of the `{placeholders}` of a string, sorted.
const placeholdersOf = (text) => [...(text ?? '').matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort();

describe('billing copy: plan bought before the beta ended', () => {
  it.each(COPY)('has the %s once in pt-BR, under billing.%s', (_label, section, ptPattern) => {
    const paths = billingPathsWhere(ptBR, (text) => ptPattern.test(text));

    expect(paths).toHaveLength(1);
    expect(paths[0].startsWith(section)).toBe(true);
  });

  it.each(COPY)('has the %s in en under the same key, with the same placeholders', (_label, _section, ptPattern, enPattern) => {
    const paths = billingPathsWhere(ptBR, (text) => ptPattern.test(text));

    expect(paths).toHaveLength(1);
    expect(valueAt(en.billing, paths[0]) ?? '').toMatch(enPattern);
    expect(placeholdersOf(valueAt(en.billing, paths[0]))).toEqual(placeholdersOf(valueAt(ptBR.billing, paths[0])));
  });

  it('keeps the copy of a scheduled change of a subscriber (regression guard)', () => {
    expect(ptBR.billing.summary.pendingChange).toBe('Mudança para o {plan} pendente.');
    expect(en.billing.summary.pendingChange).toBe('Change to {plan} pending.');
    expect(ptBR.billing.plans.pending).toBe('Mudança pendente');
    expect(ptBR.billing.plans.keep).toBe('Manter {plan}');
    expect(ptBR.billing.plans.current).toBe('Seu plano');
    expect(en.billing.plans.current).toBe('Your plan');
  });

  it('keeps the beta-end copy of a BETA trainer who bought nothing (regression guard)', () => {
    expect(ptBR.billing.banner.betaTitle).toBe('O beta termina em {date}.');
    expect(ptBR.billing.banner.betaFounderAction).toBe('Garantir preço de Fundador');
    expect(ptBR.billing.banner.viewAction).toBe('Ver assinatura');
    expect(en.billing.banner.betaTitle).toBe('The beta ends on {date}.');
    expect(en.billing.banner.viewAction).toBe('View subscription');
  });
});
