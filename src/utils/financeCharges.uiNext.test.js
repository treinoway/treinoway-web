import { describe, expect, it } from 'vitest';
import { sumChargeCents } from './financeCharges';

// Sums charges built from bare amounts.
const sumOf = (...amounts) => sumChargeCents(amounts.map((amount) => ({ amount })));

describe('sumChargeCents', () => {
  it('is zero for no rows and for zero amounts', () => {
    expect(sumOf()).toBe(0);
    expect(sumOf('0.00', 0)).toBe(0);
  });

  it('sums API strings without floating point drift', () => {
    expect(sumOf('0.10', '0.20')).toBe(30);
    expect(sumOf(...Array(10).fill('99.99'))).toBe(99990);
    expect(sumOf('1.15', '1.10')).toBe(225);
  });

  it('accepts numbers and strings with fewer decimals', () => {
    expect(sumOf(99.9, 150, '10', '10.5')).toBe(27040);
  });

  it('counts a missing or invalid amount as zero', () => {
    expect(sumOf('100.00', null, undefined, '', 'abc')).toBe(10000);
  });

  it('reads thousands', () => {
    expect(sumOf('12345.67')).toBe(1234567);
  });
});
