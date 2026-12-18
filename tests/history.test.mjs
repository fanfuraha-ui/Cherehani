import { test } from 'node:test';
import assert from 'node:assert/strict';
import { downtimeMinutes, repeatFaults, machineSummary, formatDuration, distanceKm } from '../app/js/history.js';

const now = Date.parse('2026-12-18T12:00:00Z');
const iso = (msAgo) => new Date(now - msAgo).toISOString();
const H = 3_600_000, D = 24 * H;
const logs = [
  { machine_id: 'm1', fault_id: 'F03', status: 'fixed', created_at: iso(2 * D), stopped_at: iso(2 * D + H), fixed_at: iso(2 * D) },
  { machine_id: 'm1', fault_id: 'F03', status: 'open', created_at: iso(H), stopped_at: iso(2 * H), fixed_at: null },
  { machine_id: 'm1', fault_id: 'F01', status: 'fixed', created_at: iso(40 * D), stopped_at: iso(40 * D), fixed_at: iso(40 * D) },
  { machine_id: 'm2', fault_id: 'F03', status: 'fixed', created_at: iso(D), stopped_at: iso(D), fixed_at: iso(D) },
];

test('downtime for fixed and still-open logs', () => {
  assert.equal(downtimeMinutes(logs[0], now), 60);
  assert.equal(downtimeMinutes(logs[1], now), 120);
});

test('repeat detection counts only the same machine within 30 days', () => {
  assert.deepEqual(repeatFaults(logs, 'm1', now), [{ fault_id: 'F03', n: 2 }]);
  assert.deepEqual(repeatFaults(logs, 'm2', now), []);
});

test('machine summary', () => {
  const s = machineSummary(logs, 'm1', now);
  assert.equal(s.total, 3);
  assert.equal(s.last30, 2);
  assert.equal(s.downtime30, 180);
  assert.equal(s.open, 1);
});

test('formatting and distance', () => {
  assert.equal(formatDuration(45), '45 min');
  assert.equal(formatDuration(135), '2 h 15 min');
  const km = distanceKm({ lat: -1.2836, lng: 36.837 }, { lat: -0.2833, lng: 36.0667 });
  assert.ok(km > 130 && km < 150, String(km));
});
