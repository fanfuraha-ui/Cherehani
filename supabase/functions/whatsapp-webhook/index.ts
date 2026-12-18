// WhatsApp help line webhook (Supabase Edge Function, Deno).
//
// A technician sends a voice note, text or photo to the help-line number.
//   text  -> matcher -> reply with the guide
//   audio -> download -> speech-to-text -> matcher -> reply with the guide
//   image -> stored and flagged for the on-duty human technician
// The sender can reply 1/2/3 to switch to another suggested fault, or FIXED /
// IMEREKEBIKA / HAIJAREKEBIKA to close the loop. Every exchange is stored in
// help_requests: this is the dataset for the 30-day validation.
//
// Env: WA_VERIFY_TOKEN, WA_APP_SECRET, WA_TOKEN, WA_PHONE_NUMBER_ID, WA_GRAPH_VERSION (default v23.0)
//      CONTACT_SALT, STT_URL, STT_API_KEY, STT_MODEL (OpenAI-compatible /audio/transcriptions)
//      SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (provided by Supabase)
// Deploy: supabase functions deploy whatsapp-webhook --no-verify-jwt

import { matchFault } from '../_shared/matcher.js';
import { FAULTS } from '../_shared/seed.js';

const env = (k: string, d = '') => Deno.env.get(k) ?? d;
const GRAPH = `https://graph.facebook.com/${env('WA_GRAPH_VERSION', 'v23.0')}`;
const SB = env('SUPABASE_URL');
const SB_KEY = env('SUPABASE_SERVICE_ROLE_KEY');

type Lang = 'sw' | 'en';
type Fault = (typeof FAULTS)[number];

// ---------- small utilities ----------
async function sha256Hex(data: string | Uint8Array, key?: string): Promise<string> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  let buf: ArrayBuffer;
  if (key) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    buf = await crypto.subtle.sign('HMAC', k, bytes);
  } else {
    buf = await crypto.subtle.digest('SHA-256', bytes);
  }
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const SW_MARKERS = /\b(na|ya|wa|kwa|ni|haiwaki|inakatika|sindano|uzi|mashine|mota|kitambaa|inavunjika|bado|sawa|habari|tafadhali|imekwama|haisogei|mafuta|kelele)\b/g;
const EN_MARKERS = /\b(the|is|keeps|my|and|not|machine|needle|thread|breaking|broken|please|fabric|motor|noise|won't|doesn't)\b/g;
function detectLang(text: string): Lang {
  const t = text.toLowerCase();
  return (t.match(SW_MARKERS)?.length ?? 0) >= (t.match(EN_MARKERS)?.length ?? 0) ? 'sw' : 'en';
}

async function db(path: string, init: RequestInit & { prefer?: string } = {}) {
  const res = await fetch(`${SB}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json', Prefer: init.prefer ?? 'return=representation' },
  });
  if (!res.ok) throw new Error(`db ${path} ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

async function sendText(to: string, body: string) {
  const res = await fetch(`${GRAPH}/${env('WA_PHONE_NUMBER_ID')}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('WA_TOKEN')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: body.slice(0, 4000) } }),
  });
  if (!res.ok) console.error('send failed', res.status, await res.text());
}

async function downloadMedia(mediaId: string): Promise<{ bytes: Uint8Array; mime: string }> {
  const meta = await (await fetch(`${GRAPH}/${mediaId}`, { headers: { Authorization: `Bearer ${env('WA_TOKEN')}` } })).json();
  const res = await fetch(meta.url, { headers: { Authorization: `Bearer ${env('WA_TOKEN')}` } });
  return { bytes: new Uint8Array(await res.arrayBuffer()), mime: meta.mime_type ?? 'application/octet-stream' };
}

async function storeMedia(path: string, bytes: Uint8Array, mime: string) {
  await fetch(`${SB}/storage/v1/object/help-media/${path}`, {
    method: 'POST',
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': mime, 'x-upsert': 'true' },
    body: bytes,
  });
  return path;
}

async function transcribe(bytes: Uint8Array, mime: string): Promise<string> {
  if (!env('STT_URL')) return '';
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: mime }), 'voice.ogg');
  form.append('model', env('STT_MODEL', 'whisper-1'));
  // No language hint: technicians mix Swahili and English in one sentence.
  form.append('prompt', 'Sewing machine repair. Sindano, uzi, bobini, mota, kitambaa, needle, thread, bobbin, tension.');
  const res = await fetch(env('STT_URL'), { method: 'POST', headers: { Authorization: `Bearer ${env('STT_API_KEY')}` }, body: form });
  if (!res.ok) { console.error('stt failed', res.status); return ''; }
  return ((await res.json()).text ?? '').trim();
}

// ---------- reply text ----------
const T = {
  sw: {
    hello: 'Daktari wa Mashine',
    guess: 'Inaonekana ni',
    other: 'Si hilo? Jibu namba:',
    fixed: 'Ikirekebika jibu IMEREKEBIKA. Isiporekebika jibu HAIJAREKEBIKA.',
    parts: 'Vipuri vinavyoweza kuhitajika',
    noMatch: 'Asante. Sijaelewa tatizo bado. Fundi wetu atakujibu hivi punde. Unaweza pia kutuma ujumbe wa sauti ukieleza: mashine gani, na nini kinatokea.',
    photo: 'Asante kwa picha. Fundi wetu ataiangalia na kukujibu. Tuma pia ujumbe wa sauti ukieleza tatizo.',
    thanks: 'Hongera! Asante kwa kutujulisha.',
    sorry: 'Pole. Fundi wetu atakupigia au kukutumia ujumbe hivi punde.',
    noAudio: 'Hatukuweza kusikia ujumbe wa sauti. Tafadhali andika tatizo kwa maneno machache.',
  },
  en: {
    hello: 'Machine Doctor',
    guess: 'This looks like',
    other: 'Not this? Reply with a number:',
    fixed: 'When fixed, reply FIXED. If not, reply NOT FIXED.',
    parts: 'Parts you may need',
    noMatch: 'Thanks. I did not understand the problem yet. Our technician will reply shortly. You can also send a voice note saying which machine and what happens.',
    photo: 'Thanks for the photo. Our technician will look at it and reply. Please also send a voice note describing the problem.',
    thanks: 'Great! Thanks for letting us know.',
    sorry: 'Sorry about that. Our technician will call or message you shortly.',
    noAudio: 'We could not hear the voice note. Please type the problem in a few words.',
  },
};

function guideMessage(f: Fault, lang: Lang, alternatives: { id: string }[]) {
  const s = T[lang];
  const lines = [`${s.hello}`, `${s.guess}: *${f[lang].name}*`, ''];
  f.steps.forEach((st, i) => lines.push(`${i + 1}. ${st[lang]}`));
  if (alternatives.length) {
    lines.push('', s.other);
    alternatives.forEach((a, i) => {
      const alt = FAULTS.find((x) => x.id === a.id)!;
      lines.push(`${i + 2} = ${alt[lang].name}`);
    });
  }
  lines.push('', s.fixed);
  return lines.join('\n');
}

// ---------- handlers ----------
async function latestOpenRequest(hash: string) {
  const rows = await db(`help_requests?wa_contact_hash=eq.${hash}&resolved_at=is.null&order=created_at.desc&limit=1`, { method: 'GET' });
  return rows?.[0] ?? null;
}

async function diagnose(from: string, hash: string, text: string, msgType: string, mediaPath: string | null) {
  const lang = detectLang(text);
  const { matches } = matchFault(text, FAULTS);
  const top = matches[0];
  await db('help_requests', {
    method: 'POST',
    body: JSON.stringify({
      wa_contact_hash: hash, msg_type: msgType, transcript: text, media_path: mediaPath, lang,
      suggested_fault_id: top?.fault.id ?? null, match_score: top?.score ?? null,
      candidates: matches.map((m) => ({ id: m.fault.id, score: m.score })),
      first_reply_at: new Date().toISOString(),
    }),
  });
  if (!top) return sendText(from, T[lang].noMatch);
  await sendText(from, guideMessage(top.fault, lang, matches.slice(1).map((m) => ({ id: m.fault.id }))));
}

async function handleReply(from: string, hash: string, body: string): Promise<boolean> {
  const t = body.trim().toLowerCase();
  const open = await latestOpenRequest(hash);
  if (!open) return false;
  const lang: Lang = open.lang === 'en' ? 'en' : 'sw';
  if (/^[1-3]$/.test(t)) {
    const pick = open.candidates?.[Number(t) - 1];
    if (!pick) return false;
    await db(`help_requests?id=eq.${open.id}`, { method: 'PATCH', body: JSON.stringify({ confirmed_fault_id: pick.id }) });
    const f = FAULTS.find((x) => x.id === pick.id)!;
    await sendText(from, guideMessage(f, lang, []));
    return true;
  }
  if (/^(not fixed|haijarekebika|bado)/.test(t)) {
    await db(`help_requests?id=eq.${open.id}`, { method: 'PATCH', body: JSON.stringify({ outcome: 'not_fixed' }) });
    await sendText(from, T[lang].sorry);
    return true;
  }
  if (/^(fixed|imerekebika|imeisha|done)/.test(t)) {
    await db(`help_requests?id=eq.${open.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ outcome: 'fixed', resolved_at: new Date().toISOString(), confirmed_fault_id: open.confirmed_fault_id ?? open.suggested_fault_id }),
    });
    await sendText(from, T[lang].thanks);
    return true;
  }
  return false;
}

// deno-lint-ignore no-explicit-any
async function handleMessage(msg: any) {
  const from: string = msg.from;
  const hash = await sha256Hex(from + env('CONTACT_SALT'));
  if (msg.type === 'text') {
    const body: string = msg.text?.body ?? '';
    if (await handleReply(from, hash, body)) return;
    return diagnose(from, hash, body, 'text', null);
  }
  if (msg.type === 'audio') {
    const { bytes, mime } = await downloadMedia(msg.audio.id);
    const path = await storeMedia(`${hash.slice(0, 16)}/${msg.id}.ogg`, bytes, mime);
    const text = await transcribe(bytes, mime);
    if (!text) {
      await db('help_requests', { method: 'POST', body: JSON.stringify({ wa_contact_hash: hash, msg_type: 'audio', media_path: path }) });
      return sendText(from, T.sw.noAudio + '\n\n' + T.en.noAudio);
    }
    return diagnose(from, hash, text, 'audio', path);
  }
  if (msg.type === 'image') {
    const { bytes, mime } = await downloadMedia(msg.image.id);
    const path = await storeMedia(`${hash.slice(0, 16)}/${msg.id}.jpg`, bytes, mime);
    const caption: string = msg.image.caption ?? '';
    if (caption) return diagnose(from, hash, caption, 'image', path);
    await db('help_requests', { method: 'POST', body: JSON.stringify({ wa_contact_hash: hash, msg_type: 'image', media_path: path }) });
    return sendText(from, `${T.sw.photo}\n\n${T.en.photo}`);
  }
  await db('help_requests', { method: 'POST', body: JSON.stringify({ wa_contact_hash: hash, msg_type: 'other' }) });
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  // Meta's one-time webhook verification.
  if (req.method === 'GET') {
    if (url.searchParams.get('hub.mode') === 'subscribe' && url.searchParams.get('hub.verify_token') === env('WA_VERIFY_TOKEN')) {
      return new Response(url.searchParams.get('hub.challenge') ?? '', { status: 200 });
    }
    return new Response('forbidden', { status: 403 });
  }
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });

  const raw = await req.text();
  const sig = req.headers.get('x-hub-signature-256') ?? '';
  const expected = 'sha256=' + (await sha256Hex(raw, env('WA_APP_SECRET')));
  if (!timingSafeEqual(sig, expected)) return new Response('bad signature', { status: 401 });

  const payload = JSON.parse(raw);
  const messages = (payload.entry ?? []).flatMap((e: any) => e.changes ?? []).flatMap((c: any) => c.value?.messages ?? []);
  // Answer Meta fast; do the work in the background so retries are not triggered.
  const work = Promise.allSettled(messages.map(handleMessage)).then((r) => r.forEach((x) => x.status === 'rejected' && console.error(x.reason)));
  // @ts-ignore EdgeRuntime is provided by Supabase
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(work); else await work;
  return new Response('ok');
});
