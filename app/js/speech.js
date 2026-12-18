// Speech in and out.
//
// Input, in order of preference:
//   1. Web Speech API (Chrome on Android) with sw-KE or en-KE. Uses Google's
//      recogniser, so it needs a network unless the phone has an offline pack.
//   2. If offline or unsupported: record a short Opus clip with MediaRecorder
//      (about 30 KB for 15 s). The clip is queued and transcribed server-side
//      when the phone is back online; the user continues with the picture picker.
//   3. Typing, always available.
//
// Output: speechSynthesis read-aloud with a Swahili voice when the phone has one,
// otherwise a pre-recorded clip URL from the guide (audio_*_url) if provided.

const LOCALES = { sw: 'sw-KE', en: 'en-KE' };

export function recognitionSupported() {
  return typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function recordingSupported() {
  return typeof window !== 'undefined' && !!(navigator.mediaDevices && window.MediaRecorder);
}

/**
 * Live speech-to-text. Returns a controller with stop().
 * Callbacks: onInterim(text), onFinal(text), onError(code) where code is
 * 'unsupported' | 'network' | 'denied' | 'no-speech' | other.
 */
export function listen(lang, { onInterim, onFinal, onError }) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { onError('unsupported'); return { stop() {} }; }
  if (!navigator.onLine) { onError('network'); return { stop() {} }; }
  const rec = new SR();
  rec.lang = LOCALES[lang] || 'en-KE';
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 3;
  let finalText = '';
  let finished = false;
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript + ' ';
      else interim += r[0].transcript;
    }
    onInterim((finalText + interim).trim());
  };
  rec.onerror = (e) => {
    finished = true;
    const map = { 'not-allowed': 'denied', 'service-not-allowed': 'denied', network: 'network', 'no-speech': 'no-speech' };
    onError(map[e.error] || e.error);
  };
  rec.onend = () => {
    if (finished) return;
    finished = true;
    if (finalText.trim()) onFinal(finalText.trim());
    else onError('no-speech');
  };
  rec.start();
  return { stop: () => rec.stop() };
}

/** Record a short voice note for later server-side transcription. */
export async function recordClip(maxMs = 20000) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true } });
  const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : '';
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 16000 } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((resolve) => {
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      resolve(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }));
    };
  });
  rec.start();
  const timer = setTimeout(() => rec.state !== 'inactive' && rec.stop(), maxMs);
  return {
    stop() { clearTimeout(timer); if (rec.state !== 'inactive') rec.stop(); },
    result: done,
  };
}

let currentAudio = null;

/** Read text aloud. Returns false if no voice could be used. */
export function speak(text, lang, audioUrl) {
  stopSpeaking();
  if (audioUrl) {
    currentAudio = new Audio(audioUrl);
    currentAudio.play().catch(() => {});
    return true;
  }
  if (!('speechSynthesis' in window)) return false;
  const u = new SpeechSynthesisUtterance(text);
  const want = (LOCALES[lang] || 'en').slice(0, 2);
  const voice = speechSynthesis.getVoices().find((v) => v.lang && v.lang.toLowerCase().startsWith(want));
  if (voice) u.voice = voice;
  u.lang = LOCALES[lang] || 'en-KE';
  u.rate = 0.9; // a little slower for noisy workshops
  speechSynthesis.speak(u);
  return true;
}

export function stopSpeaking() {
  if (currentAudio) { currentAudio.pause(); currentAudio = null; }
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}
