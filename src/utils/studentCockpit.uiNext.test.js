import { describe, expect, it } from 'vitest';
import { formatDayMonthName } from './studentCockpit';

describe('formatDayMonthName', () => {
  it.each([['01/11/2026', '1 nov'], ['31/12/2026', '31 dez'], ['10/03/2026', '10 mar']])('%s → %s', (date, text) => {
    expect(formatDayMonthName(date)).toBe(text);
  });

  it.each(['-', '', '2026-11-01', '01/13/2026', '01/00/2026', '1/1/2026', null, undefined])('returns %s as it came', (value) => {
    expect(formatDayMonthName(value)).toBe(value);
  });
});
