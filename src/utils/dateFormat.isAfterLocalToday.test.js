import { describe, it, expect, afterEach, vi } from 'vitest';
import { isAfterLocalToday } from './dateFormat';

describe('isAfterLocalToday', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('relative to an explicit now', () => {
    const noon = new Date(2027, 2, 15, 12, 0);

    it('is true for tomorrow', () => {
      expect(isAfterLocalToday('2027-03-16', noon)).toBe(true);
    });

    it('is false for today', () => {
      expect(isAfterLocalToday('2027-03-15', noon)).toBe(false);
    });

    it('is false for yesterday', () => {
      expect(isAfterLocalToday('2027-03-14', noon)).toBe(false);
    });

    it('is true for a date in the far future', () => {
      expect(isAfterLocalToday('2099-12-31', noon)).toBe(true);
      expect(isAfterLocalToday('9999-01-01', noon)).toBe(true);
    });

    it('is false for a date in the distant past', () => {
      expect(isAfterLocalToday('1999-12-31', noon)).toBe(false);
    });

    it('compares by calendar order, not by day of month', () => {
      expect(isAfterLocalToday('2027-04-01', noon)).toBe(true);
      expect(isAfterLocalToday('2027-02-28', noon)).toBe(false);
      expect(isAfterLocalToday('2026-03-16', noon)).toBe(false);
    });
  });

  describe('local day boundaries', () => {
    it('uses the local day just after midnight (00:30)', () => {
      const justAfterMidnight = new Date(2027, 2, 15, 0, 30);

      expect(isAfterLocalToday('2027-03-14', justAfterMidnight)).toBe(false);
      expect(isAfterLocalToday('2027-03-15', justAfterMidnight)).toBe(false);
      expect(isAfterLocalToday('2027-03-16', justAfterMidnight)).toBe(true);
    });

    it('uses the local day just before midnight (23:30)', () => {
      const justBeforeMidnight = new Date(2027, 2, 15, 23, 30);

      expect(isAfterLocalToday('2027-03-14', justBeforeMidnight)).toBe(false);
      expect(isAfterLocalToday('2027-03-15', justBeforeMidnight)).toBe(false);
      expect(isAfterLocalToday('2027-03-16', justBeforeMidnight)).toBe(true);
    });

    it('pads single-digit local months and days before comparing', () => {
      const earlyJanuary = new Date(2027, 0, 5, 12, 0);

      expect(isAfterLocalToday('2027-01-05', earlyJanuary)).toBe(false);
      expect(isAfterLocalToday('2027-01-06', earlyJanuary)).toBe(true);
      expect(isAfterLocalToday('2027-01-04', earlyJanuary)).toBe(false);
      expect(isAfterLocalToday('2026-12-31', earlyJanuary)).toBe(false);
    });
  });

  describe('month and year rollover', () => {
    it('treats the first day of the next month as after the last day of the month', () => {
      const endOfMarch = new Date(2027, 2, 31, 23, 30);

      expect(isAfterLocalToday('2027-04-01', endOfMarch)).toBe(true);
      expect(isAfterLocalToday('2027-03-31', endOfMarch)).toBe(false);
    });

    it('treats Jan 1 as after Dec 31 of the previous year', () => {
      const newYearsEve = new Date(2026, 11, 31, 23, 30);

      expect(isAfterLocalToday('2027-01-01', newYearsEve)).toBe(true);
      expect(isAfterLocalToday('2026-12-31', newYearsEve)).toBe(false);
      expect(isAfterLocalToday('2026-12-30', newYearsEve)).toBe(false);
    });

    it('treats Dec 31 as before Jan 1 of the next year', () => {
      const newYearsDay = new Date(2027, 0, 1, 0, 30);

      expect(isAfterLocalToday('2026-12-31', newYearsDay)).toBe(false);
      expect(isAfterLocalToday('2027-01-01', newYearsDay)).toBe(false);
      expect(isAfterLocalToday('2027-01-02', newYearsDay)).toBe(true);
    });

    it('handles Feb 29 of a leap year', () => {
      const leapEve = new Date(2028, 1, 28, 12, 0);
      const leapDay = new Date(2028, 1, 29, 12, 0);

      expect(isAfterLocalToday('2028-02-29', leapEve)).toBe(true);
      expect(isAfterLocalToday('2028-02-29', leapDay)).toBe(false);
      expect(isAfterLocalToday('2028-03-01', leapDay)).toBe(true);
    });
  });

  describe('invalid input', () => {
    const now = new Date(2027, 2, 15, 12, 0);

    it('is false for null and undefined', () => {
      expect(isAfterLocalToday(null, now)).toBe(false);
      expect(isAfterLocalToday(undefined, now)).toBe(false);
    });

    it('is false for an empty string', () => {
      expect(isAfterLocalToday('', now)).toBe(false);
    });

    it('is false for non-string values, even when they represent a future date', () => {
      const future = new Date(2099, 0, 1, 12, 0);

      expect(isAfterLocalToday(future, now)).toBe(false);
      expect(isAfterLocalToday(future.getTime(), now)).toBe(false);
      expect(isAfterLocalToday(20990101, now)).toBe(false);
      expect(isAfterLocalToday(true, now)).toBe(false);
      expect(isAfterLocalToday({}, now)).toBe(false);
      expect(isAfterLocalToday(['2099-01-01'], now)).toBe(false);
    });

    it('is false for an ISO timestamp in the future', () => {
      expect(isAfterLocalToday('2099-01-01T00:00:00.000Z', now)).toBe(false);
      expect(isAfterLocalToday('2099-01-01T12:00:00', now)).toBe(false);
      expect(isAfterLocalToday('2099-01-01 12:00', now)).toBe(false);
    });

    it('is false for a future date without zero padding', () => {
      expect(isAfterLocalToday('2027-3-30', now)).toBe(false);
      expect(isAfterLocalToday('2027-03-5', now)).toBe(false);
      expect(isAfterLocalToday('2099-1-1', now)).toBe(false);
    });

    it('is false for a future date in dd/mm/yyyy format', () => {
      expect(isAfterLocalToday('30/03/2027', now)).toBe(false);
      expect(isAfterLocalToday('30-03-2027', now)).toBe(false);
    });

    it('is false for other malformed strings', () => {
      expect(isAfterLocalToday('not-a-date', now)).toBe(false);
      expect(isAfterLocalToday('2099/01/01', now)).toBe(false);
      expect(isAfterLocalToday(' 2099-01-01', now)).toBe(false);
      expect(isAfterLocalToday('2099-01-01 ', now)).toBe(false);
      expect(isAfterLocalToday('20990101', now)).toBe(false);
      expect(isAfterLocalToday('99999-01-01', now)).toBe(false);
    });
  });

  describe('default now', () => {
    it('compares against the current local day when now is omitted', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2027, 2, 15, 12, 0));

      expect(isAfterLocalToday('2027-03-16')).toBe(true);
      expect(isAfterLocalToday('2027-03-15')).toBe(false);
      expect(isAfterLocalToday('2027-03-14')).toBe(false);
    });

    it('follows the clock across local midnight', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 11, 31, 23, 30));

      expect(isAfterLocalToday('2027-01-01')).toBe(true);

      vi.setSystemTime(new Date(2027, 0, 1, 0, 30));

      expect(isAfterLocalToday('2027-01-01')).toBe(false);
      expect(isAfterLocalToday('2027-01-02')).toBe(true);
    });

    it('is false for invalid input when now is omitted', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2027, 2, 15, 12, 0));

      expect(isAfterLocalToday(null)).toBe(false);
      expect(isAfterLocalToday('2099-01-01T00:00:00.000Z')).toBe(false);
    });
  });
});
