import { describe, it, expect } from 'vitest';
import { PLATFORM_PLAN_TIERS, isTierDowngrade } from './platformPlan';
import { t, setLocale, getLocale } from '../i18n';

describe('PLATFORM_PLAN_TIERS with STARTER', () => {
  it('lists STARTER between FREE and PRO', () => {
    expect(PLATFORM_PLAN_TIERS).toEqual(['FREE', 'STARTER', 'PRO', 'PLATINUM', 'DIAMOND', 'BETA']);
  });
});

describe('isTierDowngrade with STARTER', () => {
  it.each([
    ['FREE', 'STARTER', false],
    ['STARTER', 'FREE', true],
    ['STARTER', 'STARTER', false],
    ['STARTER', 'PRO', false],
    ['PRO', 'STARTER', true],
    ['PLATINUM', 'STARTER', true],
    ['DIAMOND', 'STARTER', true],
    ['BETA', 'STARTER', true],
    ['STARTER', 'BETA', false],
    ['PRO', 'PLATINUM', false],
    ['PLATINUM', 'PRO', true],
  ])('isTierDowngrade(%s, %s) is %s', (current, next, expected) => {
    expect(isTierDowngrade(current, next)).toBe(expected);
  });
});

describe('platformPlan.tier labels', () => {
  const initialLocale = getLocale();

  afterEach(() => {
    setLocale(initialLocale);
  });

  it.each([['pt-BR'], ['en']])('labels STARTER as "Starter" in %s', (locale) => {
    setLocale(locale);

    expect(t('platformPlan.tier.STARTER')).toBe('Starter');
  });

  it('labels every tier of the list in pt-BR', () => {
    setLocale('pt-BR');

    expect(PLATFORM_PLAN_TIERS.map((tier) => t(`platformPlan.tier.${tier}`))).toEqual([
      'Grátis',
      'Starter',
      'Pro',
      'Platinum',
      'Diamond',
      'Beta',
    ]);
  });
});
