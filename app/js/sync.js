// Background sync with Supabase over plain REST (no SDK: saves ~50 KB).
//
// Push: everything in the outbox is upserted by its client-made UUID, so a
//       retry after a dropped connection never creates duplicates.
// Pull: the catalogue (faults, guide steps, parts, suppliers) is refreshed when
//       its version changes, then cached in IndexedDB for offline use.
// Auth: each phone signs in anonymously once; row-level security limits it to
//       its own shop's machines and logs. Phone-number login can come later.

import { CONFIG } from './config.js';
import * as store from './store.js';

const enabled = () => !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);

async function session() {
  let s = await store.getMeta('session');
  const now = Date.now() / 1000;
  if (s && s.expires_at - 60 > now) return s;
  const url = s
    ? `${CONFIG.SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`
    : `${CONFIG.SUPABASE_URL}/auth/v1/signup`;
  const body = s ? { refresh_token: s.refresh_token } : { data: {} };
  const res = await fetch(url, {
    method: 'POST',
    headers: { apikey: CONFIG.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`auth ${res.status}`);
  const j = await res.json();
  s = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || now + j.expires_in, user_id: j.user && j.user.id };
  await store.setMeta('session', s);
  return s;
}

async function rest(path, { method = 'GET', body, prefer } = {}) {
  const s = await session();
  const headers = {
    apikey: CONFIG.SUPABASE_ANON_KEY,
    Authorization: `Bearer ${s.access_token}`,
    'Content-Type': 'application/json',
  };
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${path}`, { method, headers, body: body && JSON.stringify(body) });
  if (!res.ok) throw new Error(`${method} ${path} ${res.status}`);
  return res.status === 204 ? null : res.json();
}

async function uploadAudio(item) {
  const s = await session();
  const path = `${s.user_id}/${item.row.id}.webm`;
  const res = await fetch(`${CONFIG.SUPABASE_URL}/storage/v1/object/voice-notes/${path}`, {
    method: 'POST',
    headers: { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: `Bearer ${s.access_token}`, 'Content-Type': item.row.blob.type || 'audio/webm', 'x-upsert': 'true' },
    body: item.row.blob,
  });
  if (!res.ok) throw new Error(`upload ${res.status}`);
  // The fault log row points at the clip; a database webhook transcribes it.
  await rest(`fault_logs?id=eq.${item.row.log_id}`, { method: 'PATCH', body: { audio_path: path } });
}

const COLUMNS = {
  machines: ['id', 'type_id', 'label', 'created_at', 'updated_at', 'deleted_at'],
  fault_logs: ['id', 'machine_id', 'fault_id', 'transcript', 'input_mode', 'lang', 'match_score', 'match_candidates', 'status', 'steps_done', 'stopped_at', 'fixed_at', 'parts_suggested', 'device_id', 'created_at', 'updated_at'],
};

function pick(row, cols) {
  return Object.fromEntries(cols.filter((c) => c in row).map((c) => [c, row[c]]));
}

export async function pushOutbox() {
  const items = (await store.all('outbox')).sort((a, b) => a.queued_at.localeCompare(b.queued_at));
  // Machines before logs (foreign key), audio last (needs the log row).
  const order = { machines: 0, fault_logs: 1, audio: 2 };
  items.sort((a, b) => order[a.table] - order[b.table]);
  let sent = 0;
  for (const item of items) {
    if (item.table === 'audio') await uploadAudio(item);
    else await rest(`${item.table}?on_conflict=id`, { method: 'POST', body: [pick(item.row, COLUMNS[item.table])], prefer: 'resolution=merge-duplicates,return=minimal' });
    await store.del('outbox', item.id);
    sent++;
  }
  return sent;
}

export async function pullCatalog() {
  const [ver] = await rest('catalog_version?select=version');
  const have = await store.getMeta('catalogVersion');
  if (ver && have === ver.version) return false;
  const [faults, steps, parts, faultParts, suppliers, supplierParts] = await Promise.all([
    rest('fault_types?select=*'),
    rest('guide_steps?select=*&order=fault_id,step_no'),
    rest('parts?select=*'),
    rest('fault_parts?select=*&order=fault_id,rank'),
    rest('suppliers?select=*&active=eq.true'),
    rest('supplier_parts?select=supplier_id,part_id'),
  ]);
  const catalog = {
    FAULTS: faults.map((f) => ({
      id: f.id, code: f.code, icon: f.icon, machines: f.machine_types, severity: f.severity, minutes: f.est_minutes,
      en: { name: f.name_en, short: f.short_en }, sw: { name: f.name_sw, short: f.short_sw },
      signals: f.signals,
      parts: faultParts.filter((p) => p.fault_id === f.id).map((p) => p.part_id),
      steps: steps.filter((s) => s.fault_id === f.id).map((s) => ({ icon: s.icon, en: s.text_en, sw: s.text_sw, audio_en: s.audio_en_url, audio_sw: s.audio_sw_url, image: s.image_url })),
    })),
    PARTS: parts.map((p) => ({ id: p.id, icon: p.icon, en: p.name_en, sw: p.name_sw, price_kes: [p.price_min_kes, p.price_max_kes] })),
    SUPPLIERS: suppliers.map((s) => ({ ...s, parts: supplierParts.filter((x) => x.supplier_id === s.id).map((x) => x.part_id) })),
  };
  await store.setMeta('catalog', catalog);
  await store.setMeta('catalogVersion', ver && ver.version);
  return true;
}

let running = false;
/** Push then pull. Safe to call often; returns a status object for the UI. */
export async function syncNow() {
  const pending = (await store.all('outbox')).length;
  if (!enabled()) return { state: 'local', pending };
  if (!navigator.onLine) return { state: 'offline', pending };
  if (running) return { state: 'busy', pending };
  running = true;
  try {
    await pushOutbox();
    const updated = await pullCatalog();
    await store.setMeta('lastSync', new Date().toISOString());
    return { state: 'synced', pending: (await store.all('outbox')).length, catalogUpdated: updated };
  } catch (e) {
    console.warn('sync failed', e);
    return { state: 'error', pending: (await store.all('outbox')).length };
  } finally {
    running = false;
  }
}
