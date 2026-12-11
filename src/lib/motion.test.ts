import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOTTO_TIMING,
  computeCommonWordPrefix,
  computeDaysTogether,
  computeMonumentScrollProgress,
  computeNearestEventCountdown,
  splitGraphemes,
} from './motion';
import type { EventRecord } from './types';

function makeEvent(overrides: Partial<EventRecord> = {}): EventRecord {
  return {
    id: 'ev-1',
    title: 'Pentas Seni IX-H',
    slug: 'pentas-seni-ix-h',
    description: 'Pentas seni kelas',
    venue: 'Aula SMPN 1 Bojongsari',
    organizer: 'IX-H',
    startDate: '2026-10-15T08:00:00.000Z',
    eventStatus: 'scheduled',
    publishStatus: 'published',
    updatedAt: '2026-10-01T00:00:00.000Z',
    ...overrides,
  };
}

test('MOTTO_TIMING constants match design specification', () => {
  assert.equal(MOTTO_TIMING.introDelayMs, 300);
  assert.equal(MOTTO_TIMING.typeMs, 50);
  assert.equal(MOTTO_TIMING.deleteMs, 30);
  assert.equal(MOTTO_TIMING.holdMs, 2200);
  assert.equal(MOTTO_TIMING.swapGapMs, 300);
  assert.equal(MOTTO_TIMING.colorTransitionMs, 300);
});

test('computeCommonWordPrefix extracts word-boundary common prefix and handles edge cases', () => {
  // Normal default case
  const standard = computeCommonWordPrefix('Together We Learn,', 'Together We Grow.');
  assert.equal(standard.prefix, 'Together We');
  assert.equal(standard.suffix1, 'Learn,');
  assert.equal(standard.suffix2, 'Grow.');
  assert.equal(standard.hasPrefix, true);
  assert.equal(standard.isEmpty, false);

  // Empty text
  const empty = computeCommonWordPrefix('   ', '');
  assert.equal(empty.isEmpty, true);
  assert.equal(empty.hasPrefix, false);

  // No common prefix
  const noPrefix = computeCommonWordPrefix('Belajar Tekun,', 'Berkarya Hebat.');
  assert.equal(noPrefix.prefix, '');
  assert.equal(noPrefix.suffix1, 'Belajar Tekun,');
  assert.equal(noPrefix.suffix2, 'Berkarya Hebat.');
  assert.equal(noPrefix.hasPrefix, false);

  // Emoji graphemes preserved intact
  const withEmoji = computeCommonWordPrefix('Kelas IX-H 🌟', 'Kelas IX-H 🚀');
  assert.equal(withEmoji.prefix, 'Kelas IX-H');
  assert.equal(withEmoji.suffix1, '🌟');
  assert.equal(withEmoji.suffix2, '🚀');
  assert.deepEqual(splitGraphemes('Hebat 🌟!'), ['H', 'e', 'b', 'a', 't', ' ', '🌟', '!']);

  // Very long text preserves full longestLine for layout reservation
  const long1 = 'Bersama Melangkah Menuju Masa Depan Yang Cerah Dan Bermakna,';
  const long2 = 'Bersama Melangkah Menuju Masa Depan Gemilang.';
  const longRes = computeCommonWordPrefix(long1, long2);
  assert.equal(longRes.prefix, 'Bersama Melangkah Menuju Masa Depan');
  assert.equal(longRes.longestLine, long1);
});

test('computeDaysTogether calculates Asia/Jakarta day count accurately', () => {
  // 2026-07-13 in Jakarta -> same Jakarta day on 2026-07-13T16:00:00Z? No, 16:00Z +7 = 23:00 WIB same day!
  assert.equal(computeDaysTogether('2026-07-13', new Date('2026-07-13T16:00:00.000Z')), 1);
  // 2026-07-13T17:30:00Z is 2026-07-14 00:30 WIB in Asia/Jakarta -> Day 2!
  assert.equal(computeDaysTogether('2026-07-13', new Date('2026-07-13T17:30:00.000Z')), 2);
  // Future start date returns null
  assert.equal(computeDaysTogether('2026-08-01', new Date('2026-07-20T05:00:00.000Z')), null);
  // Empty / invalid returns null
  assert.equal(computeDaysTogether(''), null);
  assert.equal(computeDaysTogether('bukan-tanggal'), null);
});

test('computeNearestEventCountdown returns Hari ini, Besok, or N hari lagi in Asia/Jakarta', () => {
  // Current time: 2026-10-10 20:00 WIB (2026-10-10T13:00:00Z)
  const now = new Date('2026-10-10T13:00:00.000Z');

  const today = computeNearestEventCountdown(
    [
      makeEvent({ id: 'past', startDate: '2026-10-09T09:00:00+07:00' }),
      makeEvent({ id: 'draft', publishStatus: 'draft', startDate: '2026-10-10T10:00:00+07:00' }),
      makeEvent({ id: 'today', title: 'Rapat Kelas', startDate: '2026-10-10T15:00:00+07:00' }),
    ],
    now,
  );
  assert.equal(today?.label, 'Hari ini');
  assert.equal(today?.title, 'Rapat Kelas');

  const tomorrow = computeNearestEventCountdown(
    [makeEvent({ id: 'tmw', title: 'Kerja Bakti', startDate: '2026-10-11T07:00:00+07:00' })],
    now,
  );
  assert.equal(tomorrow?.label, 'Besok');

  const inFiveDays = computeNearestEventCountdown(
    [makeEvent({ id: 'later', title: 'Pentas Seni', startDate: '2026-10-15' })],
    now,
  );
  assert.equal(inFiveDays?.label, '5 hari lagi');

  // No upcoming scheduled published events -> null
  assert.equal(
    computeNearestEventCountdown([makeEvent({ eventStatus: 'completed', startDate: '2026-10-15' })], now),
    null,
  );
});

test('computeMonumentScrollProgress peaks at center of viewport and clamps to [0, 1]', () => {
  const vh = 800;
  const h = 600;
  // Centered: rect.top = 100 -> center = 400 = vh * 0.5 -> 1.0
  assert.equal(computeMonumentScrollProgress(100, h, vh), 1);
  // Far below viewport -> 0
  assert.equal(computeMonumentScrollProgress(1200, h, vh), 0);
  // Far above viewport -> 0
  assert.equal(computeMonumentScrollProgress(-1000, h, vh), 0);
});
