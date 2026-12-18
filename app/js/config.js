// Deployment settings. Leave SUPABASE_URL empty to run fully offline with the
// bundled seed data (useful for demos and field tests without a backend).
export const CONFIG = {
  SUPABASE_URL: '', // e.g. https://abcd1234.supabase.co
  SUPABASE_ANON_KEY: '', // public anon key; row-level security protects the data
  WHATSAPP_HELPLINE: '', // international format without +, e.g. 2547XXXXXXXX
  SYNC_INTERVAL_MS: 60_000,
  MAX_RECORDING_MS: 20_000,
};
