import { describe, expect, it } from 'vitest';
import { buildBriefingTiles, buildBriefingTimestamp } from './trainerBriefing';

const BRIEFING = {
  activeStudents: 12, returningThisWeek: 3, stagnantProgress: 2, inactiveStudents: 4,
  overallAdherence: '78.50', adherenceDeltaPp: '5.20', computedAt: '2026-12-10T12:05:00',
};

// Tiles of the default briefing with overrides, keyed by tile.
const tilesByKey = (overrides) => Object.fromEntries(
  buildBriefingTiles({ ...BRIEFING, ...overrides }).map((tile) => [tile.key, tile]),
);

describe('buildBriefingTiles', () => {
  it('builds the four tiles in order', () => {
    const tiles = buildBriefingTiles(BRIEFING);
    expect(tiles.map(({ key, value }) => [key, value])).toEqual([
      ['active', 12], ['stagnant', 2], ['inactive', 4], ['adherence', '79%'],
    ]);
    expect(tiles.map(({ percent }) => percent)).toEqual([undefined, undefined, undefined, 79]);
    expect(tiles[0].support).toBe('+3 esta semana');
  });

  it('keeps zeros as real values', () => {
    const tiles = tilesByKey({
      activeStudents: 0, returningThisWeek: 0, stagnantProgress: 0, inactiveStudents: 0, overallAdherence: '0.00', adherenceDeltaPp: '0.00',
    });
    expect([tiles.active.value, tiles.stagnant.value, tiles.inactive.value]).toEqual([0, 0, 0]);
    expect(tiles.active.support).toBe('+0 esta semana');
    expect(tiles.adherence).toMatchObject({ value: '0%', percent: 0, support: '0pp vs mês ant.' });
  });

  it.each([['5.20', '+5pp vs mês ant.'], ['-5.20', '-5pp vs mês ant.'], [0.4, '0pp vs mês ant.'], [-0.4, '0pp vs mês ant.'], [null, '0pp vs mês ant.']])('delta %s → %s', (adherenceDeltaPp, support) => {
    expect(tilesByKey({ adherenceDeltaPp }).adherence.support).toBe(support);
  });

  it('shows dashes and no percent without a briefing', () => {
    const tiles = buildBriefingTiles(null);
    expect(tiles.map(({ value }) => value)).toEqual(['—', '—', '—', '—']);
    expect(tiles[3].percent).toBeUndefined();
    expect(tiles[3].support).toBeUndefined();
  });

  it('shows a dash for a count the briefing does not carry', () => {
    const tiles = tilesByKey({ activeStudents: null, stagnantProgress: undefined });
    expect([tiles.active.value, tiles.stagnant.value]).toEqual(['—', '—']);
  });
});

describe('buildBriefingTimestamp', () => {
  it('shows the loading text first, even over an older briefing', () => {
    expect(buildBriefingTimestamp(BRIEFING, true)).toBe('Carregando...');
  });

  it('is empty without a briefing and shows the time with one', () => {
    expect(buildBriefingTimestamp(null, false)).toBe('');
    expect(buildBriefingTimestamp(BRIEFING, false)).toBe('Atualizado 12:05');
  });

  it('shows a dash for a missing or invalid time', () => {
    [null, 'nope'].forEach((computedAt) => {
      expect(buildBriefingTimestamp({ ...BRIEFING, computedAt }, false)).toBe('Atualizado —');
    });
  });
});
