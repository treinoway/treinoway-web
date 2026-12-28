import { describe, it, expect } from 'vitest';
import { isDiamondTier } from './platformPlan';

describe('isDiamondTier (who may have collaborators)', () => {
  it.each([
    ['DIAMOND', true],
    ['BETA', true],
    ['PLATINUM', false],
    ['PRO', false],
    ['STARTER', false],
    ['FREE', false],
    [undefined, false],
    [null, false],
  ])('isDiamondTier(%s) is %s', (tier, expected) => {
    expect(isDiamondTier(tier)).toBe(expected);
  });
});
