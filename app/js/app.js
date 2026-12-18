// Jua Kali Machine Doctor: screens and the voice-log-to-diagnosis flow.
// Vanilla JS, no framework, no build step: the whole app is ~60 KB before gzip.

import { CONFIG } from './config.js';
import { FAULTS, PARTS, SUPPLIERS, MACHINE_TYPES } from './seed.js';
import { matchFault } from './matcher.js';
import { t as tr } from './i18n.js';
import * as store from './store.js';
import * as speech from './speech.js';
import { syncNow } from './sync.js';
import { machineSummary, downtimeMinutes, formatDuration, stoppedAtFromChip, distanceKm } from './history.js';

const root = document.getElementById('app');

const state = {
  lang: 'sw',
  screen: 'lang',
  stack: [],
  catalog: { FAULTS, PARTS, SUPPLIERS },
  machines: [],
  logs: [],
  machineId: null,
  draft: null, // { id, transcript, input_mode, result, faultId, stepIdx }
  listening: null,
  interim: '',
  notice: '',
  sync: { state: 'local', pending: 0 },
  position: null,
  historyFilter: null,
};

// ---------- helpers ----------
const t = (k, v) => tr(state.lang, k, v);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Real photo of the hand/treadle machine where we have one; drawn icon for the other types.
const PHOTO_TYPES = new Set(['domestic_manual']);
const machineIcon = (typeId, cls) => PHOTO_TYPES.has(typeId)
  ? `<img class="${cls === 'tile-ico' ? 'tile-photo' : 'row-photo'}" src="img/machine-sm.jpg" alt="" width="72" height="64">`
  : icon(typeById(typeId)?.icon || 'machine', cls);
const icon = (name, cls = 'ico') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const faultById = (id) => state.catalog.FAULTS.find((f) => f.id === id);
const partById = (id) => state.catalog.PARTS.find((p) => p.id === id);
const machineById = (id) => state.machines.find((m) => m.id === id);
const typeById = (id) => MACHINE_TYPES.find((m) => m.id === id);
const L = (obj) => obj[state.lang] || obj.en;
const machineLabel = (m) => (m ? `${m.label || t('newMachine')} · ${L(typeById(m.type_id) || { en: '' })}` : '');

function go(screen, push = true) {
  speech.stopSpeaking();
  if (push && state.screen !== screen) state.stack.push(state.screen);
  state.screen = screen;
  state.notice = '';
  render();
  window.scrollTo(0, 0);
}

function back() {
  speech.stopSpeaking();
  if (state.listening) { state.listening.stop(); state.listening = null; }
  state.screen = state.stack.pop() || 'home';
  state.notice = '';
  render();
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, 2500);
}

async function refreshSync() {
  state.sync = await syncNow();
  const cat = await store.getMeta('catalog');
  if (cat && cat.FAULTS && cat.FAULTS.length) state.catalog = cat;
  renderStatus();
}

// ---------- persistence ----------
async function saveMachine(m) {
  m.updated_at = new Date().toISOString();
  await store.put('machines', m);
  await store.enqueue('machines', m);
  state.machines = await store.all('machines');
}

async function saveLog(log) {
  log.updated_at = new Date().toISOString();
  await store.put('logs', log);
  await store.enqueue('fault_logs', log);
  state.logs = await store.all('logs');
  refreshSync();
}

// ---------- screens ----------
const header = (title, { showBack = true } = {}) => `
  <header class="bar">
    ${showBack ? `<button class="iconbtn" data-a="back" aria-label="${t('back')}">${icon('back')}</button>` : `<img class="logo-img" src="img/machine-sm.jpg" alt="" width="54" height="48">`}
    <h1>${esc(title)}</h1>
    <button class="langpill" data-a="toggleLang" aria-label="${t('language')}"><b class="${state.lang === 'sw' ? 'on' : ''}">SW</b><b class="${state.lang === 'en' ? 'on' : ''}">EN</b></button>
  </header>`;

const screens = {
  lang() {
    return `
      <section class="lang">
        <img class="hero-photo" src="img/machine.jpg" alt="" width="640" height="568">
        <p class="brand">${icon('needle', 'brand-ico')}Daktari wa Mashine</p>
        <h1 class="title">Fundi wako mfukoni.<small>Your repair fundi, in your pocket.</small></h1>
        <p class="muted">Chagua lugha · Choose language</p>
        <button class="big primary" data-a="setLang" data-v="sw">Kiswahili</button>
        <button class="big" data-a="setLang" data-v="en">English</button>
      </section>`;
  },

  home() {
    const open = state.logs.filter((l) => l.status === 'open').length;
    const recent = [...state.logs].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 3);
    return `${header(t('appName'), { showBack: false })}
      <button class="report" data-a="startReport">${icon('mic', 'report-ico')}<span>${t('reportFault')}<small>${t('tapToSpeak')}</small></span></button>
      <section class="list">
        <button class="row" data-a="nav" data-v="machines"><img class="row-photo" src="img/machine-sm.jpg" alt="" width="72" height="64"><span>${t('machines')}</span>${icon('next')}</button>
        <button class="row" data-a="nav" data-v="history">${icon('history', 'row-ico')}<span>${t('history')}</span>${open ? `<em class="badge">${open}</em>` : ''}${icon('next')}</button>
        <button class="row wa" data-a="nav" data-v="help">${icon('chat', 'row-ico')}<span>${t('helpLine')}</span>${icon('next')}</button>
      </section>
      ${recent.length ? `<h2 class="recent">${t('history')}</h2><section class="list">${recent.map((l) => {
        const f = faultById(l.fault_id);
        return `<div class="row static log ${l.status}">${icon(f?.icon || 'chat', 'row-ico')}<span>${esc(f ? L(f).name : l.transcript || '?')}<small>${esc(machineById(l.machine_id)?.label || '')} · ${t(l.status === 'fixed' ? 'done' : l.status)}</small></span></div>`;
      }).join('')}</section>` : ''}`;
  },

  pickMachine() {
    return `${header(t('whichMachine'))}
      <section class="list">
        ${state.machines.filter((m) => !m.deleted_at).map((m) => `
          <button class="row" data-a="chooseMachine" data-v="${m.id}">${machineIcon(m.type_id, 'row-ico')}<span>${esc(machineLabel(m))}</span>${icon('next')}</button>`).join('')}
        <button class="row add" data-a="nav" data-v="addMachine">${icon('plus', 'row-ico')}<span>${t('addMachine')}</span></button>
      </section>`;
  },

  addMachine() {
    const sel = state.newType || MACHINE_TYPES[0].id;
    return `${header(t('addMachine'))}
      <h2 class="q">${t('machineType')}</h2>
      <section class="grid2">
        ${MACHINE_TYPES.map((m) => `<button class="tile small ${m.id === sel ? 'selected' : ''}" data-a="newType" data-v="${m.id}">${machineIcon(m.id, 'tile-ico')}<span>${esc(L(m))}</span></button>`).join('')}
      </section>
      <label class="field">${t('machineName')}<input id="mlabel" maxlength="30" placeholder="${t('newMachine')} ${state.machines.length + 1}"></label>
      <button class="big primary" data-a="saveMachine">${icon('check')} ${t('save')}</button>`;
  },

  speak() {
    const m = machineById(state.machineId);
    const live = !!state.listening;
    return `${header(t('reportFault'))}
      <p class="sub">${icon(typeById(m?.type_id)?.icon || 'machine')} ${esc(machineLabel(m))}</p>
      <section class="center">
        <button class="mic ${live ? 'live' : ''}" data-a="${live ? 'stopListen' : 'listen'}" aria-label="${live ? t('stop') : t('tapToSpeak')}">${icon(live ? 'stop' : 'mic', 'mic-ico')}</button>
        <p class="hint">${live ? (state.recording ? t('recording') : t('listening')) : t('tapToSpeak')}</p>
        ${state.interim ? `<p class="transcript">“${esc(state.interim)}”</p>` : ''}
        ${state.notice ? `<p class="notice">${esc(state.notice)}</p>` : ''}
      </section>
      <section class="grid2">
        <button class="tile small" data-a="nav" data-v="typeFault">${icon('keyboard', 'tile-ico')}<span>${t('typeInstead')}</span></button>
        <button class="tile small" data-a="nav" data-v="picker">${icon('grid', 'tile-ico')}<span>${t('pickPicture')}</span></button>
      </section>`;
  },

  typeFault() {
    return `${header(t('typeInstead'))}
      <label class="field"><textarea id="ftext" rows="3" maxlength="200" placeholder="${t('typeHere')}">${esc(state.draft?.transcript || '')}</textarea></label>
      <button class="big primary" data-a="submitText">${icon('search')} ${t('find')}</button>`;
  },

  picker() {
    const m = machineById(state.machineId);
    const faults = state.catalog.FAULTS.filter((f) => !m || !f.machines || f.machines.includes(m.type_id));
    return `${header(t('pickPicture'))}
      <section class="grid3">
        ${faults.map((f) => `<button class="tile pick" data-a="pickFault" data-v="${f.id}">${icon(f.icon, 'tile-ico')}<span>${esc(L(f).name)}</span></button>`).join('')}
      </section>`;
  },

  results() {
    const d = state.draft;
    const [top, ...rest] = d.result.matches;
    if (!top) {
      return `${header(t('isItThis'))}
        ${d.transcript ? `<p class="said">${t('youSaid')}: “${esc(d.transcript)}”</p>` : ''}
        <p class="notice">${t('noMatch')}</p>
        <section class="grid2">
          <button class="tile small" data-a="nav" data-v="picker">${icon('grid', 'tile-ico')}<span>${t('pickPicture')}</span></button>
          <button class="tile small wa" data-a="escalate">${icon('chat', 'tile-ico')}<span>${t('helpLine')}</span></button>
        </section>`;
    }
    const f = top.fault;
    return `${header(t('isItThis'))}
      <p class="said">${t('youSaid')}: “${esc(d.transcript)}”</p>
      <article class="card match ${d.result.confident ? 'sure' : ''}">
        ${icon(f.icon, 'card-ico')}
        <div><h2>${esc(L(f).name)}</h2><p>${esc(L(f).short)}</p>
        <div class="meter" title="${Math.round(top.score * 100)}%"><i style="width:${Math.round(top.score * 100)}%"></i></div></div>
      </article>
      <button class="big primary" data-a="confirmFault" data-v="${f.id}">${icon('check')} ${t('yesThis')}</button>
      ${rest.length ? `<h3 class="q">${t('orMaybe')}</h3>${rest.map((r) => `
        <button class="row" data-a="confirmFault" data-v="${r.fault.id}">${icon(r.fault.icon, 'row-ico')}<span>${esc(L(r.fault).name)}</span>${icon('next')}</button>`).join('')}` : ''}
      <button class="row muted" data-a="nav" data-v="picker">${icon('grid', 'row-ico')}<span>${t('noneOfThese')}</span>${icon('next')}</button>`;
  },

  whenStopped() {
    const f = faultById(state.draft.faultId);
    return `${header(L(f).name)}
      <h2 class="q">${icon('clock')} ${t('whenStopped')}</h2>
      <section class="grid2">
        ${['justNow', 'hourAgo', 'thisMorning', 'yesterday'].map((c) => `<button class="tile small" data-a="stopped" data-v="${c}"><span>${t(c)}</span></button>`).join('')}
      </section>`;
  },

  guide() {
    const d = state.draft;
    const f = faultById(d.faultId);
    const i = d.stepIdx;
    const step = f.steps[i];
    const last = i === f.steps.length - 1;
    return `${header(L(f).name)}
      <div class="progress">${f.steps.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div>
      <p class="stepno">${t('step')} ${i + 1} ${t('of')} ${f.steps.length}</p>
      <article class="card step">
        <div class="ill">${icon(step.icon, 'ill-ico')}</div>
        <p class="steptext">${esc(L(step))}</p>
        <button class="speakbtn" data-a="readStep">${icon('speaker')} ${t('readAloud')}</button>
      </article>
      <nav class="stepnav">
        <button class="big" data-a="prevStep" ${i === 0 ? 'disabled' : ''}>${icon('back')} ${t('back')}</button>
        ${last ? '' : `<button class="big primary" data-a="nextStep">${t('next')} ${icon('next')}</button>`}
      </nav>
      ${last ? `<section class="grid2">
        <button class="tile small ok" data-a="markFixed">${icon('check', 'tile-ico')}<span>${t('fixed')}</span></button>
        <button class="tile small bad" data-a="stillBroken">${icon('cross', 'tile-ico')}<span>${t('stillBroken')}</span></button>
      </section>` : `<button class="link" data-a="markFixed">${icon('check')} ${t('fixed')}</button>`}`;
  },

  parts() {
    const f = faultById(state.draft.faultId);
    const parts = f.parts.map(partById).filter(Boolean);
    const partIds = new Set(f.parts);
    let sups = state.catalog.SUPPLIERS.filter((s) => s.parts.some((p) => partIds.has(p)));
    if (state.position) {
      sups = sups.map((s) => ({ ...s, km: distanceKm(state.position, s) })).sort((a, b) => a.km - b.km);
    }
    return `${header(t('partsNeeded'))}
      <section class="list">
        ${parts.map((p) => `<div class="row static">${icon(p.icon, 'row-ico')}<span>${esc(L(p))}<small>${t('price')} ${p.price_kes[0].toLocaleString()}-${p.price_kes[1].toLocaleString()}</small></span></div>`).join('')}
      </section>
      <h2 class="q">${icon('pin')} ${t('suppliers')}</h2>
      ${state.position ? '' : `<button class="link" data-a="locate">${icon('pin')} ${t('useLocation')}</button>`}
      <section class="list">
        ${sups.slice(0, 6).map((s) => {
          const has = s.parts.filter((p) => partIds.has(p)).map((p) => esc(L(partById(p)).split('(')[0].trim())).join(', ');
          return `<article class="supplier">
            <div><b>${esc(s.name)}</b>${s.is_sample ? ` <em class="tag">${t('sampleSupplier')}</em>` : ''}
            <small>${esc(s.area)}${s.km != null ? ` · ${s.km < 10 ? s.km.toFixed(1) : Math.round(s.km)} ${t('km')}` : ''}</small><small>${has}</small></div>
            <div class="actions">
              <button class="act call" data-a="callSupplier" data-v="${s.id}" aria-label="${t('call')}">${icon('phone')}</button>
              ${s.whatsapp ? `<button class="act wa" data-a="waSupplier" data-v="${s.id}" aria-label="${t('whatsapp')}">${icon('chat')}</button>` : ''}
            </div></article>`;
        }).join('')}
      </section>
      <section class="grid2">
        <button class="tile small ok" data-a="markFixed">${icon('check', 'tile-ico')}<span>${t('fixed')}</span></button>
        <button class="tile small wa" data-a="escalate">${icon('chat', 'tile-ico')}<span>${t('helpLine')}</span></button>
      </section>`;
  },

  machines() {
    return `${header(t('machines'))}
      <section class="list">
        ${state.machines.filter((m) => !m.deleted_at).map((m) => {
          const s = machineSummary(state.logs, m.id);
          return `<button class="row" data-a="machineHistory" data-v="${m.id}">${machineIcon(m.type_id, 'row-ico')}
            <span>${esc(machineLabel(m))}<small>${s.last30} · ${t('downtime')} ${formatDuration(s.downtime30, { minutes: t('minutes'), hours: t('hours') })}</small></span>
            ${s.repeats.length ? `<em class="badge warn">${icon('alert')}</em>` : ''}${icon('next')}</button>`;
        }).join('')}
        <button class="row add" data-a="nav" data-v="addMachine">${icon('plus', 'row-ico')}<span>${t('addMachine')}</span></button>
      </section>`;
  },

  history() {
    const filter = state.historyFilter;
    const logs = state.logs.filter((l) => !filter || l.machine_id === filter).sort((a, b) => b.created_at.localeCompare(a.created_at));
    const machine = filter && machineById(filter);
    const summary = filter && machineSummary(state.logs, filter);
    return `${header(machine ? machineLabel(machine) : t('history'))}
      ${summary && summary.repeats.length ? summary.repeats.map((r) => `
        <div class="alert">${icon('alert')}<div><b>${t('repeat')}: ${esc(L(faultById(r.fault_id) || { en: { name: r.fault_id } }).name)}</b><small>${t('repeatAdvice', { n: r.n })}</small></div></div>`).join('') : ''}
      ${logs.length ? '' : `<p class="muted center">${t('noHistory')}</p>`}
      <section class="list">
        ${logs.map((l) => {
          const f = faultById(l.fault_id);
          const mins = downtimeMinutes(l);
          return `<div class="row static log ${l.status}">${icon(f?.icon || 'chat', 'row-ico')}
            <span>${esc(f ? L(f).name : l.transcript || '?')}
            <small>${new Date(l.created_at).toLocaleDateString(state.lang === 'sw' ? 'sw-KE' : 'en-KE', { day: 'numeric', month: 'short' })}${filter ? '' : ` · ${esc(machineById(l.machine_id)?.label || '')}`} · ${t(l.status === 'fixed' ? 'done' : l.status)} · ${t('downtime')} ${formatDuration(mins, { minutes: t('minutes'), hours: t('hours') })}</small></span></div>`;
        }).join('')}
      </section>`;
  },

  help() {
    const d = state.draft;
    return `${header(t('helpLine'))}
      <section class="center">
        <div class="hero wa">${icon('chat', 'hero-ico')}</div>
        <p class="lead">${t('helpIntro')}</p>
        ${d?.transcript ? `<p class="said">“${esc(d.transcript)}”</p>` : ''}
        <button class="big wa" data-a="openHelpLine">${icon('chat')} ${t('openWhatsapp')}</button>
      </section>`;
  },
};

// ---------- flow actions ----------
function newDraft() {
  state.draft = { id: store.uuid(), transcript: '', input_mode: 'voice', result: null, faultId: null, stepIdx: 0 };
  state.interim = '';
}

function runMatch(text, mode) {
  const m = machineById(state.machineId);
  state.draft.transcript = text.trim();
  state.draft.input_mode = mode;
  state.draft.result = matchFault(text, state.catalog.FAULTS, { machineType: m?.type_id });
  go('results');
}

async function createLog(faultId, chip) {
  const d = state.draft;
  const top = d.result?.matches?.[0];
  const log = {
    id: d.id,
    machine_id: state.machineId,
    fault_id: faultId,
    transcript: d.transcript || null,
    input_mode: d.input_mode,
    lang: state.lang,
    match_score: top ? top.score : null,
    match_candidates: d.result ? d.result.matches.map((x) => ({ id: x.fault.id, score: x.score })) : [],
    status: 'open',
    steps_done: 0,
    stopped_at: stoppedAtFromChip(chip),
    fixed_at: null,
    parts_suggested: faultById(faultId)?.parts || [],
    device_id: await deviceId(),
    created_at: new Date().toISOString(),
  };
  await saveLog(log);
}

async function updateLog(patch) {
  const log = await store.get('logs', state.draft.id);
  if (!log) return;
  Object.assign(log, patch);
  await saveLog(log);
}

async function deviceId() {
  let id = await store.getMeta('deviceId');
  if (!id) { id = store.uuid(); await store.setMeta('deviceId', id); }
  return id;
}

function startListening() {
  state.notice = '';
  state.interim = '';
  const onFail = async (code) => {
    state.listening = null;
    if (code === 'denied') { state.notice = t('micDenied'); render(); return; }
    if (code === 'no-speech') { render(); return; }
    // Offline or no recogniser: keep a voice note for later transcription.
    if (speech.recordingSupported() && code !== 'aborted') {
      try {
        const clip = await speech.recordClip(CONFIG.MAX_RECORDING_MS);
        state.recording = true;
        state.listening = { stop: () => clip.stop() };
        render();
        const blob = await clip.result;
        state.recording = false;
        state.listening = null;
        await store.put('outbox', { id: `audio:${state.draft.id}`, table: 'audio', row: { id: state.draft.id, log_id: state.draft.id, blob }, queued_at: new Date().toISOString() });
        state.draft.input_mode = 'voice_offline';
        state.draft.transcript = '';
        toast(t('voiceUnavailable'));
        go('picker');
        return;
      } catch {
        state.recording = false;
        state.listening = null;
        state.notice = t('micDenied');
      }
    } else {
      state.notice = t('noVoiceSupport');
    }
    render();
  };
  state.listening = speech.listen(state.lang, {
    onInterim: (txt) => { state.interim = txt; renderTranscript(); },
    onFinal: (txt) => { state.listening = null; runMatch(txt, 'voice'); },
    onError: (code) => setTimeout(() => onFail(code)), // async, so state.listening is set first
  });
  if (state.listening) render();
}

function renderTranscript() {
  const el = root.querySelector('.transcript');
  if (el) el.textContent = `“${state.interim}”`;
  else render();
}

function openUrl(url) {
  // A real link click works in more places than window.open (in-app browsers, sandboxed previews).
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener';
  a.click();
}

const actions = {
  back,
  nav(v) { if (v === 'history') state.historyFilter = null; go(v); },
  async setLang(v) {
    state.lang = v;
    document.documentElement.lang = v;
    await store.setMeta('lang', v);
    state.stack = [];
    go('home', false);
  },
  async toggleLang() {
    state.lang = state.lang === 'sw' ? 'en' : 'sw';
    document.documentElement.lang = state.lang;
    await store.setMeta('lang', state.lang);
    render();
  },
  startReport() {
    newDraft();
    const live = state.machines.filter((m) => !m.deleted_at);
    if (live.length === 1) { state.machineId = live[0].id; go('speak'); }
    else go(live.length ? 'pickMachine' : 'addMachine');
  },
  chooseMachine(v) { state.machineId = v; go('speak'); },
  newType(v) { state.newType = v; const label = root.querySelector('#mlabel')?.value; render(); if (label) root.querySelector('#mlabel').value = label; },
  async saveMachine() {
    const label = root.querySelector('#mlabel').value.trim() || `${t('newMachine')} ${state.machines.length + 1}`;
    const m = { id: store.uuid(), type_id: state.newType || MACHINE_TYPES[0].id, label, created_at: new Date().toISOString(), deleted_at: null };
    await saveMachine(m);
    state.newType = null;
    if (state.draft) { state.machineId = m.id; state.stack.pop(); go('speak'); } else back();
  },
  listen: startListening,
  stopListen() { if (state.listening) state.listening.stop(); },
  submitText() {
    const txt = root.querySelector('#ftext').value;
    if (txt.trim()) runMatch(txt, 'text');
  },
  pickFault(v) {
    if (!state.draft) newDraft();
    if (state.draft.input_mode !== 'voice_offline') state.draft.input_mode = 'picker';
    state.draft.faultId = v;
    go('whenStopped');
  },
  confirmFault(v) { state.draft.faultId = v; go('whenStopped'); },
  async stopped(chip) {
    await createLog(state.draft.faultId, chip);
    state.draft.stepIdx = 0;
    state.stack = ['home'];
    go('guide', false);
    toast(state.sync.state === 'synced' ? t('synced') : t('savedOffline'));
  },
  readStep() {
    const f = faultById(state.draft.faultId);
    const step = f.steps[state.draft.stepIdx];
    const ok = speech.speak(L(step), state.lang, step[`audio_${state.lang}`]);
    if (!ok) toast(t('noVoiceSupport'));
  },
  nextStep() { state.draft.stepIdx++; updateLog({ steps_done: Math.max(state.draft.stepIdx, 0) }); render(); },
  prevStep() { state.draft.stepIdx = Math.max(0, state.draft.stepIdx - 1); render(); },
  async markFixed() {
    const f = faultById(state.draft.faultId);
    await updateLog({ status: 'fixed', fixed_at: new Date().toISOString(), steps_done: Math.max(state.draft.stepIdx + 1, 1) });
    toast(`${t('fixed')} ${L(f).name}`);
    state.draft = null;
    state.stack = [];
    go('home', false);
  },
  async stillBroken() {
    await updateLog({ steps_done: faultById(state.draft.faultId).steps.length });
    go('parts');
  },
  locate() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => { state.position = { lat: p.coords.latitude, lng: p.coords.longitude }; render(); },
      () => toast('GPS?'),
      { maximumAge: 3_600_000, timeout: 10_000 },
    );
  },
  callSupplier(v) {
    const s = state.catalog.SUPPLIERS.find((x) => x.id === v);
    if (s.is_sample) return toast(t('sampleBlocked'));
    location.href = `tel:${s.phone}`;
  },
  waSupplier(v) {
    const s = state.catalog.SUPPLIERS.find((x) => x.id === v);
    if (s.is_sample) return toast(t('sampleBlocked'));
    const f = faultById(state.draft.faultId);
    const parts = f.parts.map((p) => L(partById(p))).join(', ');
    const msg = state.lang === 'sw' ? `Habari, je una vipuri hivi? ${parts}` : `Hello, do you have these parts? ${parts}`;
    openUrl(`https://wa.me/${s.phone.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`);
  },
  async escalate() {
    if (state.draft && (await store.get('logs', state.draft.id))) await updateLog({ status: 'escalated' });
    go('help');
  },
  openHelpLine() {
    if (!CONFIG.WHATSAPP_HELPLINE) return toast(t('helpNotSet'));
    const d = state.draft;
    const m = machineById(state.machineId);
    const f = d?.faultId && faultById(d.faultId);
    const lines = [
      'JKMD',
      m ? `${state.lang === 'sw' ? 'Mashine' : 'Machine'}: ${machineLabel(m)}` : '',
      f ? `${state.lang === 'sw' ? 'Hitilafu' : 'Fault'}: ${L(f).name}` : '',
      d?.transcript ? `“${d.transcript}”` : '',
      d ? `Ref: ${d.id.slice(0, 8)}` : '',
    ].filter(Boolean);
    openUrl(`https://wa.me/${CONFIG.WHATSAPP_HELPLINE}?text=${encodeURIComponent(lines.join('\n'))}`);
  },
  machineHistory(v) { state.historyFilter = v; go('history'); },
};

root.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-a]');
  if (!btn || btn.disabled) return;
  const fn = actions[btn.dataset.a];
  if (fn) fn(btn.dataset.v);
});

root.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'ftext' && !e.shiftKey) { e.preventDefault(); actions.submitText(); }
});

function renderStatus() {
  const el = document.getElementById('status');
  if (!el) return;
  const { state: s, pending } = state.sync;
  const online = navigator.onLine;
  el.className = `status ${online ? 'on' : 'off'}`;
  el.textContent = `${online ? t('online') : t('offline')}${pending ? ` · ${pending} ${t('pending')}` : s === 'synced' ? ` · ${t('synced')}` : ''}`;
}

function render() {
  root.innerHTML = screens[state.screen]();
  renderStatus();
  const focus = root.querySelector('#ftext');
  if (focus) focus.focus();
}

// ---------- boot ----------
async function boot() {
  const lang = await store.getMeta('lang');
  state.machines = await store.all('machines');
  state.logs = await store.all('logs');
  const cat = await store.getMeta('catalog');
  if (cat && cat.FAULTS && cat.FAULTS.length) state.catalog = cat;
  if (lang) { state.lang = lang; document.documentElement.lang = lang; state.screen = 'home'; }
  render();
  refreshSync();
  window.addEventListener('online', refreshSync);
  window.addEventListener('offline', renderStatus);
  setInterval(refreshSync, CONFIG.SYNC_INTERVAL_MS);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

boot();

// Exposed for debugging in the browser console.
window.jkmd = { state, actions };
