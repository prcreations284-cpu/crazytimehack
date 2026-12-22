import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSimulatedRecommendations,
  computeRemainingCredits,
  isUnlimitedLimit,
  isMembershipExpired,
  isValidHexColor,
  isValidHttpUrl,
  generateRoundId,
  computeOptionFrequencies,
  formatCountdown,
  formatOptionDisplay,
} from './simulation.ts';

function seededRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

test('generateSimulatedRecommendations returns 3 unique options sorted by score desc', () => {
  const recs = generateSimulatedRecommendations(
    ['1', '2', '5', '10', 'CASH HUNT', 'CRAZY TIME'],
    seededRng(42),
  );
  assert.equal(recs.length, 3);
  assert.equal(new Set(recs.map((r) => r.option)).size, 3);
  assert.ok(recs[0].simulatedScore >= recs[1].simulatedScore);
  assert.ok(recs[1].simulatedScore >= recs[2].simulatedScore);
  for (const rec of recs) {
    assert.ok(rec.simulatedScore >= 42 && rec.simulatedScore <= 89);
    assert.ok(rec.displayOption.length > 0);
  }
});

test('formatOptionDisplay formats numbers with NUMBER prefix', () => {
  assert.equal(formatOptionDisplay('2'), 'NUMBER 2');
  assert.equal(formatOptionDisplay('CASH HUNT'), 'CASH HUNT');
  assert.equal(formatOptionDisplay('crazy time'), 'CRAZY TIME');
});

test('unlimited credits and clamped daily credits work accurately', () => {
  assert.equal(isUnlimitedLimit(-1), true);
  assert.equal(isUnlimitedLimit(3), false);
  assert.equal(computeRemainingCredits(-1, 50), Infinity);
  assert.equal(computeRemainingCredits(3, 1), 2);
  assert.equal(computeRemainingCredits(3, 5), 0);
  assert.equal(computeRemainingCredits(20, 20), 0);
});

test('isMembershipExpired detects expired vs valid dates', () => {
  const now = new Date('2026-12-21T00:00:00Z');
  assert.equal(isMembershipExpired('2026-12-20T00:00:00Z', now), true);
  assert.equal(isMembershipExpired('2027-01-01T00:00:00Z', now), false);
});

test('isValidHexColor and isValidHttpUrl enforce safe branding values', () => {
  assert.equal(isValidHexColor('#10F58A'), true);
  assert.equal(isValidHexColor('#fff'), false);
  assert.equal(isValidHexColor('red'), false);
  assert.equal(isValidHttpUrl(''), true);
  assert.equal(isValidHttpUrl('https://example.com/logo.png'), true);
  assert.equal(isValidHttpUrl('javascript:alert(1)'), false);
});

test('generateRoundId and formatCountdown format cleanly', () => {
  const id = generateRoundId(14, new Date('2026-12-22T10:00:00Z'));
  assert.equal(id, 'CT-20261222-0014');
  assert.equal(formatCountdown('2026-12-22T10:05:00Z', new Date('2026-12-22T10:02:15Z').getTime()), '02:45');
  assert.equal(formatCountdown('2026-12-22T10:00:00Z', new Date('2026-12-22T10:05:00Z').getTime()), '00:00');
});

test('computeOptionFrequencies normalizes casing and calculates percentages', () => {
  const freq = computeOptionFrequencies([
    ['1', 'Cash Hunt', '2'],
    ['CASH HUNT', 'CRAZY TIME', '1'],
  ]);
  const ch = freq.find((f) => f.option === 'CASH HUNT');
  assert.ok(ch);
  assert.equal(ch.count, 2);
  assert.equal(ch.percentage, 33.3);
});

test('computeIllustrativeStake scales 1%-9% ($100-$900 on $10,000 capital)', async () => {
  const { computeIllustrativeStake } = await import('./simulation.ts');
  const low = computeIllustrativeStake(40, 10000);
  const mid = computeIllustrativeStake(65, 10000);
  const high = computeIllustrativeStake(90, 10000);
  assert.equal(low.min, 100);
  assert.equal(low.max, 900);
  assert.equal(low.suggested, 100);
  assert.equal(mid.suggested, 500);
  assert.equal(high.suggested, 900);

  const half = computeIllustrativeStake(90, 5000);
  assert.equal(half.min, 50);
  assert.equal(half.max, 450);
  assert.equal(half.suggested, 450);
});

