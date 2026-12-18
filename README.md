# Jua Kali Machine Doctor (Daktari wa Mashine)

An offline-first maintenance app for sewing-machine technicians and tailoring shops in East Africa. A technician says the fault in Swahili or English ("sindano inavunjika", "the needle keeps breaking"), the app matches it to one of 15 known faults, walks them through the fix one picture card at a time, suggests the spare part and nearby suppliers, and logs downtime so repeat problems stand out. A WhatsApp help line gives the same diagnosis to anyone who sends a voice note.

The full design (architecture, schema, screen flow, 30-day validation plan) is in `Jua-Kali-Machine-Doctor-MVP.pdf`.

## What's in the box

```
app/                     Installable PWA, no build step, ~30 KB gzipped
  index.html             Shell + one SVG sprite (all icons and step illustrations)
  css/app.css            High-contrast, large-target styles
  js/app.js              Screens and the voice-log-to-diagnosis flow
  js/matcher.js          Swahili/English/mixed fault matcher (shared with the webhook)
  js/seed.js             15 faults, 61 guide steps, 17 parts, 8 SAMPLE suppliers
  js/speech.js           Speech-to-text (Web Speech API) + voice-note fallback + read-aloud
  js/store.js            IndexedDB storage and the sync outbox
  js/sync.js             Supabase REST sync (anonymous auth, upserts, catalogue pull)
  js/history.js          Downtime and repeat-problem logic
  js/i18n.js             Swahili and English UI strings
  js/config.js           Supabase URL/key and WhatsApp help-line number
  sw.js                  Service worker: app opens with no network
supabase/
  migrations/001_schema.sql        Tables, views, row-level security, storage buckets
  seed.sql                         Generated from app/js/seed.js
  functions/whatsapp-webhook/      WhatsApp Cloud API help line (Deno edge function)
  functions/_shared/               Copies of matcher.js and seed.js for the webhook
scripts/                 build-seed-sql.mjs, copy-shared.mjs
tests/                   Matcher + history unit tests, browser end-to-end walk
docs/screenshots/        Screens captured from the end-to-end run
```

## Run it locally (no backend needed)

```bash
npx http-server app -p 8088 -c-1      # any static server works
# open http://localhost:8088 on a phone on the same Wi-Fi, or in Chrome DevTools phone mode
npm test                               # 49 unit tests, Node 20+
```

With `SUPABASE_URL` empty the app runs fully on the phone using the bundled seed data. Voice input needs Chrome on Android (or desktop Chrome) and a network connection; offline, it records a voice note for later and the user picks a picture instead.

## Connect the backend (Supabase)

1. Create a Supabase project. In Authentication settings, turn on **anonymous sign-ins**.
2. Run `supabase/migrations/001_schema.sql`, then `supabase/seed.sql` (SQL editor or `supabase db push`).
3. Put the project URL and anon key in `app/js/config.js`.
4. Replace the sample suppliers (`is_sample = true`) with real ones who agreed to be listed. The app refuses to dial sample suppliers.

After editing faults or guides in `app/js/seed.js`, run `npm run seed:sql` and `npm run shared` so the database and the webhook stay in step.

## WhatsApp help line

```bash
supabase functions deploy whatsapp-webhook --no-verify-jwt
supabase secrets set WA_VERIFY_TOKEN=... WA_APP_SECRET=... WA_TOKEN=... WA_PHONE_NUMBER_ID=... \
  CONTACT_SALT=... STT_URL=https://api.openai.com/v1/audio/transcriptions STT_API_KEY=... STT_MODEL=whisper-1
```

Point the Meta app's webhook at `https://<project>.functions.supabase.co/whatsapp-webhook`. Any OpenAI-compatible transcription endpoint works for `STT_URL`. Phone numbers are stored only as salted hashes in `help_requests`.

Pricing note: since 1 October 2026 Meta charges WhatsApp service replies per message, with the first 1,000 service messages per number per month free. Check the current Rest of Africa rate card before the pilot.

## Before real users

- Have a native-speaking fundi review every Swahili string and guide step (Sheng and regional terms especially).
- Parts prices are rough Nairobi ranges and need local checks.
- Add phone-number login (Supabase phone OTP) if shop owners want the same data on more than one phone.
