// Copies the matcher and seed into the edge-function shared folder so the
// WhatsApp webhook diagnoses exactly like the app.  Usage: npm run shared
import { copyFileSync } from 'node:fs';
for (const f of ['matcher.js', 'seed.js']) {
  copyFileSync(new URL(`../app/js/${f}`, import.meta.url), new URL(`../supabase/functions/_shared/${f}`, import.meta.url));
}
console.log('copied matcher.js and seed.js to supabase/functions/_shared/');
