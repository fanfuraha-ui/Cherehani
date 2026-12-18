// Pure helpers for fault history: downtime and repeat-problem detection.
// Kept free of DOM and storage so they can be unit-tested and reused in reports.

const DAY = 86_400_000;
export const REPEAT_WINDOW_DAYS = 30;
export const REPEAT_THRESHOLD = 2;

export function downtimeMinutes(log, now = Date.now()) {
  if (!log.stopped_at) return 0;
  const end = log.fixed_at ? Date.parse(log.fixed_at) : now;
  return Math.max(0, Math.round((end - Date.parse(log.stopped_at)) / 60000));
}

/** Faults seen REPEAT_THRESHOLD+ times on one machine in the window. */
export function repeatFaults(logs, machineId, now = Date.now()) {
  const since = now - REPEAT_WINDOW_DAYS * DAY;
  const counts = new Map();
  for (const l of logs) {
    if (l.machine_id !== machineId || !l.fault_id) continue;
    if (Date.parse(l.created_at) < since) continue;
    counts.set(l.fault_id, (counts.get(l.fault_id) || 0) + 1);
  }
  return [...counts].filter(([, n]) => n >= REPEAT_THRESHOLD).map(([fault_id, n]) => ({ fault_id, n })).sort((a, b) => b.n - a.n);
}

export function machineSummary(logs, machineId, now = Date.now()) {
  const since = now - REPEAT_WINDOW_DAYS * DAY;
  const mine = logs.filter((l) => l.machine_id === machineId);
  const recent = mine.filter((l) => Date.parse(l.created_at) >= since);
  return {
    total: mine.length,
    last30: recent.length,
    downtime30: recent.reduce((s, l) => s + downtimeMinutes(l, now), 0),
    open: mine.filter((l) => l.status === 'open').length,
    repeats: repeatFaults(logs, machineId, now),
  };
}

export function formatDuration(min, units = { minutes: 'min', hours: 'h' }) {
  if (min < 60) return `${min} ${units.minutes}`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} ${units.hours} ${m} ${units.minutes}` : `${h} ${units.hours}`;
}

/** Turn a quick-pick chip into a timestamp (minimal typing for downtime start). */
export function stoppedAtFromChip(chip, now = new Date()) {
  const d = new Date(now);
  switch (chip) {
    case 'hourAgo': return new Date(d.getTime() - 3_600_000).toISOString();
    case 'thisMorning': d.setHours(8, 0, 0, 0); return (d > now ? now : d).toISOString();
    case 'yesterday': d.setDate(d.getDate() - 1); d.setHours(14, 0, 0, 0); return d.toISOString();
    default: return new Date(now).toISOString();
  }
}

export function distanceKm(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
