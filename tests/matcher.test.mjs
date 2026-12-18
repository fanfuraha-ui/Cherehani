import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchFault, normalise } from '../app/js/matcher.js';
import { FAULTS } from '../app/js/seed.js';

// [sentence, expected top fault id]
const CASES = [
  ['the needle keeps breaking', 'F03'],
  ['sindano inavunjika kila mara', 'F03'],
  ['my nidle broke again', 'F03'],
  ['thread keeps breaking', 'F01'],
  ['uzi unakatika katika', 'F01'],
  ['uzi wa juu unakatika', 'F01'],
  ['skipped stitches on denim', 'F02'],
  ['mishono inaruka', 'F02'],
  ['loops underneath the fabric', 'F04'],
  ['kuna vitanzi chini ya kitambaa', 'F04'],
  ['the seam is puckering', 'F05'],
  ['kitambaa kinakunjamana', 'F05'],
  ['thread bunching under the bobbin', 'F06'],
  ['uzi unavurugika chini kwa bobini', 'F06'],
  ['fabric is not moving', 'F07'],
  ["the cloth doesn't feed", 'F07'],
  ['kitambaa hakisogei', 'F07'],
  ['the motor is making a grinding noise', 'F08'],
  ['mota inapiga kelele', 'F08'],
  ['machine is jammed', 'F09'],
  ['mashine imekwama gurudumu halizunguki', 'F09'],
  ['handwheel is stuck', 'F09'],
  ['oil is leaking onto the fabric', 'F10'],
  ['mafuta yanavuja', 'F10'],
  ['thread is fraying', 'F11'],
  ['uzi unatifuka', 'F11'],
  ['stitch length is uneven', 'F12'],
  ['urefu wa mishono haulingani', 'F12'],
  ['motor runs but the needle does not move', 'F13'],
  ['mota inazunguka lakini sindano haisogei', 'F13'],
  ['the belt is slipping', 'F13'],
  ['bobbin winder not winding', 'F14'],
  ['bobini haijazi', 'F14'],
  ["machine won't start", 'F15'],
  ['mashine haiwaki', 'F15'],
  ['no power to the motor', 'F15'],
  // Code-switching (Swanglish / Sheng)
  ['needle inavunjika sana', 'F03'],
  ['thread inakatika kila saa', 'F01'],
  ['motor ina noise mingi', 'F08'],
];

for (const [text, expected] of CASES) {
  test(`"${text}" -> ${expected}`, () => {
    const { matches } = matchFault(text, FAULTS);
    assert.ok(matches.length, 'no match');
    assert.equal(matches[0].fault.id, expected, `got ${matches.map((m) => m.fault.id + ':' + m.score).join(', ')}`);
  });
}

test('seed has 15 faults with steps in both languages', () => {
  assert.equal(FAULTS.length, 15);
  for (const f of FAULTS) {
    assert.ok(f.en.name && f.sw.name);
    assert.ok(f.steps.length >= 4);
    for (const s of f.steps) assert.ok(s.en && s.sw && s.icon);
  }
});

test('gibberish gives no match', () => {
  assert.equal(matchFault('habari yako leo', FAULTS).matches.length, 0);
});

test('machine type filter removes motor faults for hand machines', () => {
  const { matches } = matchFault('mashine haiwaki', FAULTS, { machineType: 'domestic_manual' });
  assert.ok(!matches.some((m) => m.fault.id === 'F15'));
});

test('normalise strips punctuation and apostrophes', () => {
  assert.equal(normalise("Won't  START!!"), 'wont start');
});

test('"stitch" is not mistaken for "switch"', () => {
  const { matches } = matchFault('stitch length is uneven', FAULTS);
  assert.ok(!matches.some((m) => m.fault.id === 'F15'));
});

test('a vague word still offers suggestions without being confident', () => {
  const r = matchFault('tension problem', FAULTS);
  assert.ok(r.matches.length >= 2);
  assert.equal(r.confident, false);
});
