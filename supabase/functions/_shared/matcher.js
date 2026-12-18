// Fault matcher: turns a spoken or typed sentence (Swahili, English, or a mix)
// into ranked fault suggestions. Runs fully offline in the browser and is reused
// unchanged by the WhatsApp webhook (Deno), so both channels diagnose the same way.
//
// How it works: the sentence is normalised and split into tokens. Each CONCEPT
// (needle, break, noise...) is detected from exact words (with one-letter typo
// tolerance), word roots (Swahili verbs change their prefixes: inakatika,
// imekatika, zinakatika all contain "katik"), or negation patterns ("doesn't
// move", "haisogei"). Each fault lists weighted concepts; the score is the
// matched weight divided by min(total weight, 5), capped at 1.

const NEG_EN = new Set(['not', 'no', 'doesnt', 'dont', 'wont', 'isnt', 'cant', 'cannot', 'never', 'didnt', 'aint', 'stopped']);

// words: whole-token match (typo-tolerant for 5+ letters). roots: substring match.
// phrases: substring match on the whole normalised sentence.
// neg: English negation followed (within 3 tokens) by one of these roots,
//      or a Swahili negative verb ha-...-i containing one of `swNeg`.
export const CONCEPTS = {
  thread: { words: ['thread', 'threads', 'thred', 'uzi', 'nyuzi', 'yarn', 'uzii'] },
  needle: { words: ['needle', 'needles', 'nidle', 'needel', 'sindano', 'sindanu', 'nidles'] },
  break: { words: ['snap', 'snaps', 'cut', 'cuts', 'torn', 'bend', 'bends', 'bent'], roots: ['break', 'broke', 'katik', 'vunj', 'pind'] },
  stitch: { words: ['seam', 'seams', 'mshono', 'mishono'], roots: ['stitch', 'stich'] },
  skip: { words: ['gap', 'gaps', 'pengo', 'mapengo', 'missing'], roots: ['skip', 'ruka', 'jump'] },
  loop: { roots: ['loop', 'tanzi'] },
  under: { words: ['under', 'underneath', 'below', 'bottom', 'chini', 'back', 'nyuma'] },
  tension: { words: ['tension', 'tenshen', 'mkazo'] },
  loose: { words: ['loose', 'slack'], roots: ['legea', 'lege'] },
  pucker: { roots: ['pucker', 'gather', 'wrinkl', 'kunjam', 'kunyat', 'finya'] },
  tight: { words: ['tight', 'tighter'], roots: ['kaza', 'bana', 'vuta sana'] },
  tangle: { words: ['nest', 'mess', 'fundo', 'mafundo', 'kiota'], roots: ['tangl', 'bunch', 'knot', 'vurug', 'chafuk', 'jikunj'] },
  bobbin: { words: ['bobbin', 'bobbins', 'bobin', 'bobini', 'bobbini', 'kibobini', 'bobini'] },
  fabric: { words: ['fabric', 'cloth', 'material', 'kitambaa', 'vitambaa', 'nguo', 'garment', 'kitenge'] },
  nomove: { neg: ['mov', 'feed', 'pull', 'go', 'advanc'], swNeg: ['soge', 'vut', 'end', 'tembe'] },
  feed: { words: ['feed', 'feeding', 'meno', 'feeddog'] },
  noise: { words: ['noise', 'noisy', 'sound', 'kelele', 'sauti', 'loud'], roots: ['grind', 'rattl', 'knock', 'squeak', 'gong', 'saga', 'nalia', 'lialia'] },
  motor: { words: ['motor', 'mota', 'motar', 'engine', 'injini', 'servo', 'clutch'] },
  runs: { words: ['runs', 'running', 'spins', 'spinning', 'turns', 'hums'], roots: ['inazunguk', 'inaendesh', 'inawaka', 'inavuma'] },
  jam: { words: ['jam', 'jammed', 'stuck', 'locked', 'stiff', 'seized'], roots: ['kwama', 'kwam', 'gandam'], neg: ['turn', 'rotat'], swNeg: ['zunguk'] },
  wheel: { words: ['wheel', 'handwheel', 'gurudumu', 'handle', 'pulley'] },
  oil: { words: ['oil', 'oily', 'mafuta', 'grease', 'oili'] },
  leak: { words: ['stain', 'stains', 'spot', 'spots', 'doa', 'madoa', 'dirty', 'chafu'], roots: ['leak', 'drip', 'vuja', 'dondok'] },
  fray: { roots: ['fray', 'shred', 'fuzz', 'tifu', 'chanik', 'nyuzinyuzi'] },
  uneven: { words: ['uneven', 'different', 'irregular', 'long', 'short', 'urefu', 'mfupi', 'mrefu', 'mifupi', 'mirefu', 'size'], roots: ['lingan'], phrases: ['not even', 'not equal'] },
  belt: { words: ['belt', 'belts', 'mkanda', 'mshipi', 'strap'] },
  slip: { roots: ['slip', 'slid', 'telez'] },
  wind: { words: ['wind', 'winder', 'winding', 'fill', 'filling'], roots: ['jaz'] },
  nostart: { words: ['dead'], roots: ['haiwak', 'haiwash', 'haifany', 'imekuf', 'haistart'], neg: ['start', 'work', 'switch', 'power', 'run', 'on'], phrases: ['no power', 'not working'] },
  power: { words: ['power', 'electric', 'electricity', 'current', 'umeme', 'stima', 'socket', 'plug', 'switch', 'swichi', 'fuse', 'fyuzi', 'cheche', 'spark', 'sparks', 'pedal', 'pedali'] },
};

export function normalise(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/['\u2019`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function editDistanceAtMostOne(a, b) {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (la > lb) i++; else if (lb > la) j++; else { i++; j++; }
  }
  return edits + (la - i) + (lb - j) <= 1;
}

function tokenHasWord(token, word) {
  if (token === word) return true;
  // Typo tolerance only when the first two letters agree, so "stitch" never reads as "switch".
  return word.length >= 5 && token.length >= 4 && token.slice(0, 2) === word.slice(0, 2) && editDistanceAtMostOne(token, word);
}

function detectConcept(def, tokens, text) {
  if (def.words && tokens.some((t) => def.words.some((w) => tokenHasWord(t, w)))) return true;
  if (def.roots && def.roots.some((r) => (r.includes(' ') ? text.includes(r) : tokens.some((t) => t.includes(r))))) return true;
  if (def.phrases && def.phrases.some((p) => text.includes(p))) return true;
  if (def.neg) {
    for (let i = 0; i < tokens.length; i++) {
      if (!NEG_EN.has(tokens[i])) continue;
      const window = tokens.slice(i + 1, i + 4);
      if (window.some((t) => def.neg.some((r) => (r.length <= 3 ? t === r || t.startsWith(r) && t.length <= r.length + 3 : t.startsWith(r))))) return true;
    }
  }
  if (def.swNeg && tokens.some((t) => /^ha[a-z]*i$/.test(t) && t.length > 4 && def.swNeg.some((r) => t.includes(r)))) return true;
  return false;
}

export function detectConcepts(text) {
  const norm = normalise(text);
  const tokens = norm ? norm.split(' ') : [];
  const found = new Set();
  for (const [name, def] of Object.entries(CONCEPTS)) {
    if (detectConcept(def, tokens, norm)) found.add(name);
  }
  return found;
}

/**
 * Rank faults for a sentence.
 * @param {string} text  transcript or typed text
 * @param {Array} faults FAULTS from seed.js (or rows from the backend)
 * @param {{machineType?: string, limit?: number}} opts
 * @returns {{matches: Array<{fault, score, matched: string[]}>, concepts: string[], confident: boolean}}
 */
export function matchFault(text, faults, opts = {}) {
  const concepts = detectConcepts(text);
  const limit = opts.limit ?? 3;
  const scored = [];
  for (const fault of faults) {
    if (opts.machineType && fault.machines && !fault.machines.includes(opts.machineType)) continue;
    let total = 0, got = 0;
    const matched = [];
    for (const { c, w } of fault.signals) {
      total += w;
      if (concepts.has(c)) { got += w; matched.push(c); }
    }
    if (!got) continue;
    const score = Math.min(1, got / Math.min(total, 5));
    scored.push({ fault, score: Math.round(score * 100) / 100, matched });
  }
  scored.sort((a, b) => b.score - a.score || b.matched.length - a.matched.length || a.fault.id.localeCompare(b.fault.id));
  const matches = scored.slice(0, limit);
  const top = matches[0];
  const second = matches[1];
  // Confident when the best guess is strong and clearly ahead of the runner-up.
  const confident = !!top && top.score >= 0.8 && (!second || top.score - second.score >= 0.2);
  return { matches, concepts: [...concepts], confident };
}
