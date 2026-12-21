import { describe, it, expect, afterEach } from 'vitest';
import { PLATFORM_PLAN_TIERS, isTierDowngrade } from './platformPlan';
import { getTierLabel } from '../utils/platformPlan';
import { t, setLocale, getLocale } from '../i18n';

describe('platform plan ladder after the Pro and Platinum merge', () => {
  it('orders the tiers FREE, STARTER, PRO, DIAMOND, with BETA last and no PLATINUM', () => {
    expect(PLATFORM_PLAN_TIERS).toEqual(['FREE', 'STARTER', 'PRO', 'DIAMOND', 'BETA']);
  });

  it.each([
    ['FREE', 'STARTER', false],
    ['STARTER', 'PRO', false],
    ['PRO', 'DIAMOND', false],
    ['FREE', 'DIAMOND', false],
    ['DIAMOND', 'PRO', true],
    ['PRO', 'STARTER', true],
    ['STARTER', 'FREE', true],
    ['DIAMOND', 'FREE', true],
    ['BETA', 'PRO', true],
    ['PRO', 'BETA', false],
  ])('climbs FREE → STARTER → PRO → DIAMOND: isTierDowngrade(%s, %s) is %s', (current, next, expected) => {
    expect(isTierDowngrade(current, next)).toBe(expected);
  });
});

describe('legacy PLATINUM tier, out of sale', () => {
  const initialLocale = getLocale();

  afterEach(() => {
    setLocale(initialLocale);
  });

  it.each([
    ['PLATINUM', 'PRO', false],
    ['PRO', 'PLATINUM', false],
    ['PLATINUM', 'DIAMOND', false],
    ['DIAMOND', 'PLATINUM', true],
    ['PLATINUM', 'STARTER', true],
    ['PLATINUM', 'FREE', true],
    ['STARTER', 'PLATINUM', false],
    ['BETA', 'PLATINUM', true],
  ])('ranks PLATINUM like PRO: isTierDowngrade(%s, %s) is %s', (current, next, expected) => {
    expect(isTierDowngrade(current, next)).toBe(expected);
  });

  it.each([['pt-BR'], ['en']])('still labels PLATINUM as "Platinum" in %s', (locale) => {
    setLocale(locale);

    expect(t('platformPlan.tier.PLATINUM')).toBe('Platinum');
    expect(getTierLabel('PLATINUM')).toBe('Platinum');
  });

  it('still labels PLATINUM as "Platinum" in the banner plan names', () => {
    setLocale('pt-BR');

    expect(t('adminBanners.planTiers.PLATINUM')).toBe('Platinum');
  });
});
