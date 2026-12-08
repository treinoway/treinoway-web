import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as dateFormat from './dateFormat';

const SAO_PAULO = 'America/Sao_Paulo';
const TOKYO = 'Asia/Tokyo';
const MANAUS = 'America/Manaus';
const MACHINE_ZONES = ['UTC', 'America/Sao_Paulo', 'America/Manaus', 'Asia/Tokyo'];
const NOON_MAR_15_IN_SAO_PAULO = new Date('2027-03-15T15:00:00.000Z');
const DEC_5_2330_IN_SAO_PAULO = new Date('2026-12-06T02:30:00.000Z');
const DEC_6_0030_IN_SAO_PAULO = new Date('2026-12-06T03:30:00.000Z');
const DEC_31_2330_IN_SAO_PAULO = new Date('2027-01-01T02:30:00.000Z');
const JAN_1_0030_IN_SAO_PAULO = new Date('2027-01-01T03:30:00.000Z');

// Calls the export under test; a missing export fails each test with "is not a function" instead of breaking the file.
const isAfterTodayInTimeZone = (...args) => dateFormat.isAfterTodayInTimeZone(...args);

describe.each(MACHINE_ZONES)('isAfterTodayInTimeZone (machine on %s)', (zone) => {
  beforeEach(() => {
    // why: "today" is the day in the zone given, never the day of the machine; the pool applies TZ to Date at once.
    vi.stubEnv('TZ', zone);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  describe('relative to an explicit now, in São Paulo', () => {
    it('is true for tomorrow, false for today and yesterday', () => {
      expect(isAfterTodayInTimeZone('2027-03-16', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(true);
      expect(isAfterTodayInTimeZone('2027-03-15', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('2027-03-14', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
    });

    it('compares by calendar order, not by day of month', () => {
      expect(isAfterTodayInTimeZone('2027-04-01', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(true);
      expect(isAfterTodayInTimeZone('2027-02-28', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('2026-03-16', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('2099-12-31', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(true);
      expect(isAfterTodayInTimeZone('1999-12-31', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
    });

    it('is still on 05/12 at 23:30 in São Paulo, when UTC is already on 06/12', () => {
      expect(isAfterTodayInTimeZone('2026-12-06', SAO_PAULO, DEC_5_2330_IN_SAO_PAULO)).toBe(true);
      expect(isAfterTodayInTimeZone('2026-12-05', SAO_PAULO, DEC_5_2330_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('2026-12-04', SAO_PAULO, DEC_5_2330_IN_SAO_PAULO)).toBe(false);
    });

    it('is already on 06/12 at 00:30 in São Paulo, when Manaus is still on 05/12', () => {
      expect(isAfterTodayInTimeZone('2026-12-06', SAO_PAULO, DEC_6_0030_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('2026-12-07', SAO_PAULO, DEC_6_0030_IN_SAO_PAULO)).toBe(true);
      expect(isAfterTodayInTimeZone('2026-12-05', SAO_PAULO, DEC_6_0030_IN_SAO_PAULO)).toBe(false);
    });

    it('pads single-digit months and days before comparing', () => {
      const noonJan5 = new Date('2027-01-05T15:00:00.000Z');

      expect(isAfterTodayInTimeZone('2027-01-05', SAO_PAULO, noonJan5)).toBe(false);
      expect(isAfterTodayInTimeZone('2027-01-06', SAO_PAULO, noonJan5)).toBe(true);
      expect(isAfterTodayInTimeZone('2026-12-31', SAO_PAULO, noonJan5)).toBe(false);
    });
  });

  describe('the zone given decides the day', () => {
    it('gives different answers for the same instant in São Paulo, Manaus and Tokyo', () => {
      expect(isAfterTodayInTimeZone('2026-12-06', MANAUS, DEC_6_0030_IN_SAO_PAULO)).toBe(true);
      expect(isAfterTodayInTimeZone('2026-12-06', SAO_PAULO, DEC_6_0030_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('2026-12-06', TOKYO, DEC_6_0030_IN_SAO_PAULO)).toBe(false);
    });

    it('uses the day in Tokyo, ahead of UTC', () => {
      const dec5At1600Utc = new Date('2026-12-05T16:00:00.000Z');

      expect(isAfterTodayInTimeZone('2026-12-06', TOKYO, dec5At1600Utc)).toBe(false);
      expect(isAfterTodayInTimeZone('2026-12-07', TOKYO, dec5At1600Utc)).toBe(true);
      expect(isAfterTodayInTimeZone('2026-12-06', 'UTC', dec5At1600Utc)).toBe(true);
      expect(isAfterTodayInTimeZone('2026-12-05', 'UTC', dec5At1600Utc)).toBe(false);
    });
  });

  describe('month and year rollover', () => {
    it('treats 01/01 as after 31/12 at 23:30 of 31/12 in São Paulo (already 2027 in UTC)', () => {
      expect(isAfterTodayInTimeZone('2027-01-01', SAO_PAULO, DEC_31_2330_IN_SAO_PAULO)).toBe(true);
      expect(isAfterTodayInTimeZone('2026-12-31', SAO_PAULO, DEC_31_2330_IN_SAO_PAULO)).toBe(false);
    });

    it('is on 01/01 at 00:30 of 01/01 in São Paulo', () => {
      expect(isAfterTodayInTimeZone('2027-01-01', SAO_PAULO, JAN_1_0030_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('2026-12-31', SAO_PAULO, JAN_1_0030_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('2027-01-02', SAO_PAULO, JAN_1_0030_IN_SAO_PAULO)).toBe(true);
    });

    it('is already in 2027 in Tokyo while São Paulo is still on 31/12', () => {
      const dec31At1530Utc = new Date('2026-12-31T15:30:00.000Z');

      expect(isAfterTodayInTimeZone('2027-01-01', TOKYO, dec31At1530Utc)).toBe(false);
      expect(isAfterTodayInTimeZone('2027-01-02', TOKYO, dec31At1530Utc)).toBe(true);
      expect(isAfterTodayInTimeZone('2027-01-01', SAO_PAULO, dec31At1530Utc)).toBe(true);
    });

    it('treats the first day of the next month as after the last day of the month', () => {
      const mar31At2330 = new Date('2027-04-01T02:30:00.000Z');

      expect(isAfterTodayInTimeZone('2027-04-01', SAO_PAULO, mar31At2330)).toBe(true);
      expect(isAfterTodayInTimeZone('2027-03-31', SAO_PAULO, mar31At2330)).toBe(false);
    });

    it('handles 29/02 of a leap year', () => {
      const feb28At2330 = new Date('2028-02-29T02:30:00.000Z');
      const feb29At0030 = new Date('2028-02-29T03:30:00.000Z');

      expect(isAfterTodayInTimeZone('2028-02-29', SAO_PAULO, feb28At2330)).toBe(true);
      expect(isAfterTodayInTimeZone('2028-02-29', SAO_PAULO, feb29At0030)).toBe(false);
      expect(isAfterTodayInTimeZone('2028-03-01', SAO_PAULO, feb29At0030)).toBe(true);
    });
  });

  describe('invalid input', () => {
    it('is false for null, undefined and an empty string', () => {
      expect(isAfterTodayInTimeZone(null, SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone(undefined, SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
    });

    it('is false for non-string values, even when they represent a future date', () => {
      const future = new Date('2099-01-01T15:00:00.000Z');

      expect(isAfterTodayInTimeZone(future, SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone(future.getTime(), SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone(20990101, SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone(true, SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone({}, SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone(['2099-01-01'], SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
    });

    it('is false for malformed strings that name a future date', () => {
      expect(isAfterTodayInTimeZone('2099-01-01T00:00:00.000Z', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('2099-1-1', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('30/03/2099', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('2099/01/01', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone(' 2099-01-01', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('20990101', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('99999-01-01', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('not-a-date', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
    });

    it('is false for days that do not exist in the calendar', () => {
      expect(isAfterTodayInTimeZone('2099-02-30', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('2099-13-01', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('2099-00-10', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('2099-04-31', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('2027-02-29', SAO_PAULO, NOON_MAR_15_IN_SAO_PAULO)).toBe(false);
    });
  });

  describe('default now', () => {
    it('compares against the current day in the zone when now is omitted', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(DEC_5_2330_IN_SAO_PAULO);

      expect(isAfterTodayInTimeZone('2026-12-06', SAO_PAULO)).toBe(true);
      expect(isAfterTodayInTimeZone('2026-12-05', SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('2026-12-06', TOKYO)).toBe(false);
    });

    it('follows the clock across midnight in the zone', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(DEC_31_2330_IN_SAO_PAULO);

      expect(isAfterTodayInTimeZone('2027-01-01', SAO_PAULO)).toBe(true);

      vi.setSystemTime(JAN_1_0030_IN_SAO_PAULO);

      expect(isAfterTodayInTimeZone('2027-01-01', SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('2027-01-02', SAO_PAULO)).toBe(true);
    });

    it('is false for invalid input when now is omitted', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(NOON_MAR_15_IN_SAO_PAULO);

      expect(isAfterTodayInTimeZone(null, SAO_PAULO)).toBe(false);
      expect(isAfterTodayInTimeZone('2099-02-30', SAO_PAULO)).toBe(false);
    });
  });
});
