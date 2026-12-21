import { describe, it, expect } from 'vitest';
import { isAfterLocalToday } from './dateFormat';

const NOW = new Date(2026, 11, 5, 12, 0);
const NOW_IN_2027 = new Date(2027, 0, 15, 12, 0);

describe('isAfterLocalToday: well-shaped dates that do not exist', () => {
  it.each([
    ['month 13 and day 45', '2027-13-45'],
    ['30 February', '2027-02-30'],
    ['month 00', '2027-00-10'],
    ['31 April', '2027-04-31'],
    ['29 February of a year that is not a leap year', '2027-02-29'],
    ['day 00', '2027-05-00'],
    ['31 November', '2027-11-31'],
    ['month 13 of a far year', '2099-13-01'],
  ])('is false for %s, although the text sorts after today', (_label, dateOnly) => {
    expect(isAfterLocalToday(dateOnly, NOW)).toBe(false);
  });

  it('is false for an impossible date when now comes from the clock', () => {
    expect(isAfterLocalToday('9999-13-45')).toBe(false);
    expect(isAfterLocalToday('9999-02-30')).toBe(false);
  });

  it('tells the leap day that exists from the one that does not, with now in 2027', () => {
    expect(isAfterLocalToday('2028-02-29', NOW_IN_2027)).toBe(true);
    expect(isAfterLocalToday('2027-02-29', NOW_IN_2027)).toBe(false);
    expect(isAfterLocalToday('2027-02-30', NOW_IN_2027)).toBe(false);
    expect(isAfterLocalToday('2027-04-31', NOW_IN_2027)).toBe(false);
    expect(isAfterLocalToday('2027-13-45', NOW_IN_2027)).toBe(false);
  });

  describe('real dates (regression guards)', () => {
    it.each([
      ['29 February of a leap year', '2028-02-29'],
      ['28 February', '2027-02-28'],
      ['30 April', '2027-04-30'],
      ['31 December', '2027-12-31'],
      ['31 January', '2027-01-31'],
      ['tomorrow', '2026-12-06'],
    ])('is true for %s after today', (_label, dateOnly) => {
      expect(isAfterLocalToday(dateOnly, NOW)).toBe(true);
    });

    it.each([
      ['today', '2026-12-05'],
      ['yesterday', '2026-12-04'],
      ['29 February of a past leap year', '2024-02-29'],
    ])('is false for %s', (_label, dateOnly) => {
      expect(isAfterLocalToday(dateOnly, NOW)).toBe(false);
    });
  });
});
