-- Jua Kali Machine Doctor: one-paste Supabase setup (schema, then seed data).
-- Paste into Supabase > SQL Editor > New query, then Run. Safe to run once on a new project.

-- Jua Kali Machine Doctor: database schema (Supabase / Postgres 15+)
--
-- Two halves:
--   1. Catalogue (read-only for app users): machine types, fault types, guide
--      steps, parts, suppliers. Edited by the team in the Supabase dashboard.
--   2. Field data (owned per shop): machines, fault logs, WhatsApp help requests.
-- Client rows use UUIDs generated on the phone, so offline-created rows can be
-- upserted safely when the phone reconnects.

-- gen_random_uuid() is built into Postgres 13+, no extension needed.

-- ---------- shared helpers ----------
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------- 1. catalogue ----------
create table machine_types (
  id          text primary key,                -- 'industrial_lockstitch'
  name_en     text not null,
  name_sw     text not null,
  icon        text not null,
  updated_at  timestamptz not null default now()
);

create table fault_types (
  id           text primary key,               -- 'F03'
  code         text not null unique,           -- 'needle_break'
  name_en      text not null,
  name_sw      text not null,
  short_en     text,
  short_sw     text,
  icon         text not null,
  severity     smallint not null check (severity between 1 and 3),  -- 3 = machine stopped
  est_minutes  smallint,
  machine_types text[] not null default '{}',  -- which machine types it applies to
  signals      jsonb not null default '[]',    -- matcher concepts: [{"c":"needle","w":2}, ...]
  active       boolean not null default true,
  updated_at   timestamptz not null default now()
);

create table guide_steps (
  id            bigint generated always as identity primary key,
  fault_id      text not null references fault_types(id) on delete cascade,
  step_no       smallint not null,
  icon          text not null,                 -- illustration key in the app sprite
  text_en       text not null,
  text_sw       text not null,
  audio_en_url  text,                          -- optional pre-recorded read-aloud
  audio_sw_url  text,
  image_url     text,                          -- optional photo, lazy-loaded
  updated_at    timestamptz not null default now(),
  unique (fault_id, step_no)
);

create table parts (
  id             text primary key,             -- 'P02'
  name_en        text not null,
  name_sw        text not null,
  icon           text not null,
  price_min_kes  integer,
  price_max_kes  integer,
  updated_at     timestamptz not null default now()
);

create table fault_parts (
  fault_id  text references fault_types(id) on delete cascade,
  part_id   text references parts(id) on delete cascade,
  rank      smallint not null default 1,       -- 1 = most likely needed
  primary key (fault_id, part_id)
);

create table suppliers (
  id          text primary key,
  name        text not null,
  area        text not null,                   -- 'Nairobi - Gikomba'
  lat         double precision,
  lng         double precision,
  phone       text not null,                   -- E.164
  whatsapp    boolean not null default false,
  verified    boolean not null default false,  -- team has called and confirmed
  is_sample   boolean not null default false,  -- demo rows; app will not dial these
  active      boolean not null default true,
  updated_at  timestamptz not null default now()
);

create table supplier_parts (
  supplier_id  text references suppliers(id) on delete cascade,
  part_id      text references parts(id) on delete cascade,
  price_kes    integer,
  in_stock     boolean,
  updated_at   timestamptz not null default now(),
  primary key (supplier_id, part_id)
);

-- One row the app polls to know whether to re-download the catalogue.
create table catalog_meta (
  id       boolean primary key default true check (id),
  version  bigint not null default 1
);
insert into catalog_meta default values;
create view catalog_version as select version from catalog_meta;

create or replace function bump_catalog_version() returns trigger language plpgsql security definer as $$
begin
  update catalog_meta set version = version + 1;
  return null;
end $$;

-- ---------- 2. field data ----------
create table shops (
  id          uuid primary key default auth.uid(),  -- one auth user per shop (anonymous at first)
  name        text,
  area        text,
  phone       text,
  lang        text not null default 'sw' check (lang in ('sw', 'en')),
  created_at  timestamptz not null default now()
);

create table machines (
  id          uuid primary key,                -- generated on the phone
  shop_id     uuid not null default auth.uid() references shops(id) on delete cascade,
  type_id     text not null references machine_types(id),
  label       text,
  brand       text,
  model       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
create index machines_shop_idx on machines (shop_id);

create table fault_logs (
  id                uuid primary key,          -- generated on the phone
  shop_id           uuid not null default auth.uid() references shops(id) on delete cascade,
  machine_id        uuid not null references machines(id) on delete cascade,
  fault_id          text references fault_types(id),     -- null until diagnosed
  transcript        text,
  input_mode        text not null check (input_mode in ('voice', 'voice_offline', 'text', 'picker', 'whatsapp')),
  lang              text check (lang in ('sw', 'en')),
  match_score       numeric(3, 2),
  match_candidates  jsonb not null default '[]',         -- [{"id":"F03","score":1}, ...]
  status            text not null default 'open' check (status in ('open', 'fixed', 'escalated')),
  steps_done        smallint not null default 0,
  stopped_at        timestamptz,               -- when the machine stopped working
  fixed_at          timestamptz,
  downtime_minutes  integer generated always as (
                      (extract(epoch from (fixed_at - stopped_at)) / 60)::integer) stored,
  parts_suggested   text[] not null default '{}',
  parts_used        text[] not null default '{}',
  audio_path        text,                      -- storage path of an offline voice note
  notes             text,
  device_id         uuid,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index fault_logs_machine_idx on fault_logs (machine_id, created_at desc);
create index fault_logs_fault_idx on fault_logs (fault_id, created_at desc);

-- WhatsApp help line: one row per conversation about one fault.
create table help_requests (
  id                  uuid primary key default gen_random_uuid(),
  wa_contact_hash     text not null,           -- sha256(phone + salt); raw numbers are not stored here
  msg_type            text not null check (msg_type in ('text', 'audio', 'image', 'video', 'other')),
  transcript          text,
  media_path          text,                    -- storage path of voice note / photo
  lang                text,
  machine_type_id     text references machine_types(id),
  suggested_fault_id  text references fault_types(id),
  candidates          jsonb not null default '[]',
  match_score         numeric(3, 2),
  confirmed_fault_id  text references fault_types(id),  -- set by the technician or by the sender replying 1/2/3
  outcome             text check (outcome in ('fixed', 'not_fixed', 'needs_visit', 'needs_part', 'no_reply')),
  technician_notes    text,
  created_at          timestamptz not null default now(),
  first_reply_at      timestamptz,
  resolved_at         timestamptz,
  updated_at          timestamptz not null default now()
);
create index help_requests_contact_idx on help_requests (wa_contact_hash, created_at desc);

-- ---------- triggers ----------
do $$
declare t text;
begin
  foreach t in array array['machine_types','fault_types','guide_steps','parts','suppliers','supplier_parts','machines','fault_logs','help_requests'] loop
    execute format('create trigger %I_updated before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
  foreach t in array array['machine_types','fault_types','guide_steps','parts','fault_parts','suppliers','supplier_parts'] loop
    execute format('create trigger %I_catalog_version after insert or update or delete on %I for each statement execute function bump_catalog_version()', t, t);
  end loop;
end $$;

-- Create the shop row the first time a phone writes anything.
create or replace function ensure_shop() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into shops (id) values (new.shop_id) on conflict do nothing;
  return new;
end $$;
create trigger machines_ensure_shop before insert on machines for each row execute function ensure_shop();

-- ---------- reporting views ----------
-- Repeat problems: same fault on the same machine 2+ times in 30 days.
create view machine_repeat_faults with (security_invoker = true) as
select machine_id, fault_id, count(*) as times_30d, sum(coalesce(downtime_minutes, 0)) as downtime_min_30d,
       max(created_at) as last_seen
from fault_logs
where fault_id is not null and created_at > now() - interval '30 days'
group by machine_id, fault_id
having count(*) >= 2;

-- Pilot dashboard: what breaks most, how long it takes, how often the guide works.
create view fault_stats with (security_invoker = true) as
select f.id as fault_id, f.name_en,
       count(l.*) as logs,
       count(*) filter (where l.status = 'fixed') as fixed,
       round(avg(l.downtime_minutes) filter (where l.status = 'fixed')) as avg_downtime_min,
       round(avg(l.match_score), 2) as avg_match_score
from fault_types f left join fault_logs l on l.fault_id = f.id
group by f.id, f.name_en;

-- ---------- row-level security ----------
alter table machine_types  enable row level security;
alter table fault_types    enable row level security;
alter table guide_steps    enable row level security;
alter table parts          enable row level security;
alter table fault_parts    enable row level security;
alter table suppliers      enable row level security;
alter table supplier_parts enable row level security;
alter table catalog_meta   enable row level security;
alter table shops          enable row level security;
alter table machines       enable row level security;
alter table fault_logs     enable row level security;
alter table help_requests  enable row level security;  -- service role only (webhook, technician dashboard)

-- Catalogue: anyone signed in (anonymous phones included) can read.
create policy read_catalog on machine_types  for select to anon, authenticated using (true);
create policy read_catalog on fault_types    for select to anon, authenticated using (active);
create policy read_catalog on guide_steps    for select to anon, authenticated using (true);
create policy read_catalog on parts          for select to anon, authenticated using (true);
create policy read_catalog on fault_parts    for select to anon, authenticated using (true);
create policy read_catalog on suppliers      for select to anon, authenticated using (active);
create policy read_catalog on supplier_parts for select to anon, authenticated using (true);
create policy read_catalog on catalog_meta   for select to anon, authenticated using (true);

-- Field data: a shop sees and writes only its own rows.
create policy own_shop on shops      for all to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy own_rows on machines   for all to authenticated using (shop_id = auth.uid()) with check (shop_id = auth.uid());
create policy own_rows on fault_logs for all to authenticated using (shop_id = auth.uid()) with check (
  shop_id = auth.uid() and exists (select 1 from machines m where m.id = machine_id and m.shop_id = auth.uid()));

-- ---------- storage ----------
-- Private buckets. Phones write voice notes under their own user id folder.
insert into storage.buckets (id, name, public) values
  ('voice-notes', 'voice-notes', false),   -- app voice notes recorded offline
  ('help-media', 'help-media', false)      -- WhatsApp voice notes and photos (service role only)
on conflict do nothing;
create policy voice_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'voice-notes' and (storage.foldername(name))[1] = auth.uid()::text);
create policy voice_update on storage.objects for update to authenticated
  using (bucket_id = 'voice-notes' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- seed data ----------
-- Generated by scripts/build-seed-sql.mjs from app/js/seed.js. Do not edit by hand.

insert into machine_types (id, name_en, name_sw, icon) values
  ('domestic_manual', 'Home machine (hand / treadle)', 'Mashine ya nyumbani (mkono / pedali)', 'wheel'),
  ('domestic_electric', 'Home machine (electric)', 'Mashine ya nyumbani (umeme)', 'power'),
  ('industrial_lockstitch', 'Industrial straight stitch', 'Mashine ya kiwanda (mshono mnyoofu)', 'needle'),
  ('overlock', 'Overlock', 'Overlock', 'thread');
insert into parts (id, name_en, name_sw, icon, price_min_kes, price_max_kes) values
  ('P01', 'Needles HAx1 / 15x1 (home), size 80-100', 'Sindano za mashine ya nyumbani (HAx1), saizi 80-100', 'needle', 100, 300),
  ('P02', 'Needles DBx1 (industrial), size 14-18', 'Sindano za kiwanda (DBx1), saizi 14-18', 'needle', 300, 600),
  ('P03', 'Bobbin case', 'Kasha la bobini', 'bobbin', 300, 1500),
  ('P04', 'Metal bobbins (pack of 10)', 'Bobini za chuma (10)', 'bobbin', 100, 300),
  ('P05', 'Upper tension assembly / spring', 'Seti ya mkazo wa juu / springi', 'tension', 300, 1200),
  ('P06', 'Rotary hook (industrial)', 'Hook ya kuzunguka (kiwanda)', 'hook', 1500, 4000),
  ('P07', 'Feed dog', 'Meno ya kusogeza (feed dog)', 'feed', 500, 1500),
  ('P08', 'Presser foot', 'Kibonyezo (presser foot)', 'screw', 100, 500),
  ('P09', 'Motor / treadle belt', 'Mkanda wa mota / pedali', 'belt', 150, 600),
  ('P10', 'Motor carbon brushes', 'Kaboni za mota', 'power', 200, 600),
  ('P11', 'Sewing machine oil (light, white)', 'Mafuta ya cherehani (meupe, mepesi)', 'oil', 200, 500),
  ('P12', 'Needle plate (throat plate)', 'Sahani ya sindano', 'screw', 300, 1200),
  ('P13', 'Bobbin winder rubber ring', 'Mpira wa kujazia bobini', 'bobbin', 50, 200),
  ('P14', 'Foot pedal / speed controller', 'Pedali ya umeme / kidhibiti kasi', 'power', 800, 2500),
  ('P15', 'Clutch motor lining (cork)', 'Lining ya clutch ya mota', 'belt', 300, 1000),
  ('P16', 'Check spring', 'Springi ya kuvuta uzi (check spring)', 'tension', 100, 400),
  ('P17', 'Servo motor (upgrade, saves power)', 'Mota ya servo (huokoa umeme)', 'power', 6000, 12000);
insert into fault_types (id, code, name_en, name_sw, short_en, short_sw, icon, severity, est_minutes, machine_types, signals) values
  ('F01', 'thread_break', 'Top thread keeps breaking', 'Uzi wa juu unakatika', 'Thread snaps while sewing', 'Uzi unakatika ukishona', 'thread', 2, 15, array['domestic_manual','domestic_electric','industrial_lockstitch','overlock']::text[], '[{"c":"thread","w":2},{"c":"break","w":3}]'::jsonb),
  ('F02', 'skipped_stitches', 'Skipped stitches', 'Mishono inaruka', 'Gaps in the seam', 'Mshono una mapengo', 'needle', 2, 15, array['domestic_manual','domestic_electric','industrial_lockstitch','overlock']::text[], '[{"c":"stitch","w":2},{"c":"skip","w":3}]'::jsonb),
  ('F03', 'needle_break', 'Needle keeps breaking', 'Sindano inavunjika', 'Needles snap or bend', 'Sindano zinavunjika au kupinda', 'needle', 3, 10, array['domestic_manual','domestic_electric','industrial_lockstitch','overlock']::text[], '[{"c":"needle","w":2},{"c":"break","w":3}]'::jsonb),
  ('F04', 'loops_underneath', 'Loops under the fabric', 'Vitanzi chini ya kitambaa', 'Top tension too loose', 'Mkazo wa juu umelegea', 'tension', 1, 10, array['domestic_manual','domestic_electric','industrial_lockstitch','overlock']::text[], '[{"c":"loop","w":3},{"c":"stitch","w":1},{"c":"under","w":1},{"c":"loose","w":2},{"c":"tension","w":1}]'::jsonb),
  ('F05', 'puckering', 'Seam puckers or gathers', 'Kitambaa kinakunjamana', 'Tension too tight', 'Mkazo umezidi', 'fabric', 1, 10, array['domestic_manual','domestic_electric','industrial_lockstitch','overlock']::text[], '[{"c":"pucker","w":3},{"c":"fabric","w":1},{"c":"tight","w":2},{"c":"tension","w":1}]'::jsonb),
  ('F06', 'bird_nest', 'Thread bunching underneath', 'Uzi unavurugika chini', '"Bird''s nest" of thread', 'Uzi unafanya fundo chini', 'bobbin', 2, 10, array['domestic_manual','domestic_electric','industrial_lockstitch','overlock']::text[], '[{"c":"tangle","w":3},{"c":"bobbin","w":2},{"c":"under","w":1},{"c":"thread","w":1}]'::jsonb),
  ('F07', 'fabric_not_feeding', 'Fabric does not move', 'Kitambaa hakisogei', 'Feed dogs not pulling', 'Meno hayavuti kitambaa', 'feed', 2, 15, array['domestic_manual','domestic_electric','industrial_lockstitch','overlock']::text[], '[{"c":"fabric","w":2},{"c":"nomove","w":3},{"c":"feed","w":3}]'::jsonb),
  ('F08', 'motor_noise', 'Motor or machine is noisy', 'Mota au mashine ina kelele', 'Grinding, knocking, rattling', 'Inasaga, inagonga, inatikisika', 'belt', 2, 20, array['domestic_electric','industrial_lockstitch','overlock']::text[], '[{"c":"noise","w":3},{"c":"motor","w":2}]'::jsonb),
  ('F09', 'machine_jammed', 'Machine jammed', 'Mashine imekwama', 'Handwheel will not turn', 'Gurudumu halizunguki', 'wheel', 3, 20, array['domestic_manual','domestic_electric','industrial_lockstitch','overlock']::text[], '[{"c":"jam","w":3},{"c":"wheel","w":2}]'::jsonb),
  ('F10', 'oil_stains', 'Oil leaks or stains fabric', 'Mafuta yanavuja / madoa', 'Dirty marks on the work', 'Madoa ya mafuta kwenye kazi', 'oil', 1, 10, array['domestic_manual','domestic_electric','industrial_lockstitch','overlock']::text[], '[{"c":"oil","w":3},{"c":"leak","w":2}]'::jsonb),
  ('F11', 'thread_fraying', 'Thread frays or shreds', 'Uzi unatifuka', 'Fuzzy, shredded thread', 'Uzi unachanika nyuzinyuzi', 'thread', 1, 10, array['domestic_manual','domestic_electric','industrial_lockstitch','overlock']::text[], '[{"c":"thread","w":2},{"c":"fray","w":3}]'::jsonb),
  ('F12', 'uneven_stitch_length', 'Stitches uneven in length', 'Urefu wa mishono haulingani', 'Some long, some short', 'Mingine mirefu, mingine mifupi', 'feed', 1, 15, array['domestic_manual','domestic_electric','industrial_lockstitch','overlock']::text[], '[{"c":"stitch","w":2},{"c":"uneven","w":3}]'::jsonb),
  ('F13', 'motor_runs_needle_still', 'Motor runs, needle does not move', 'Mota inazunguka, sindano haisogei', 'Belt or clutch slipping', 'Mkanda au clutch inateleza', 'belt', 3, 20, array['domestic_manual','domestic_electric','industrial_lockstitch','overlock']::text[], '[{"c":"motor","w":2},{"c":"runs","w":2},{"c":"belt","w":3},{"c":"nomove","w":2},{"c":"slip","w":2},{"c":"needle","w":1}]'::jsonb),
  ('F14', 'bobbin_winder', 'Bobbin will not wind', 'Bobini haijazi', 'Winder not filling bobbin', 'Kijazio hakijazi bobini', 'bobbin', 1, 10, array['domestic_manual','domestic_electric','industrial_lockstitch','overlock']::text[], '[{"c":"bobbin","w":2},{"c":"wind","w":3}]'::jsonb),
  ('F15', 'wont_start', 'Machine will not start', 'Mashine haiwaki', 'No power, motor dead', 'Hakuna umeme, mota imekufa', 'power', 3, 20, array['domestic_electric','industrial_lockstitch','overlock']::text[], '[{"c":"nostart","w":3},{"c":"power","w":2},{"c":"motor","w":1}]'::jsonb);
insert into guide_steps (fault_id, step_no, icon, text_en, text_sw) values
  ('F01', 1, 'thread', 'Lift the presser foot. Re-thread the top thread from the spool through every guide and the take-up lever.', 'Inua kibonyezo. Pitisha uzi wa juu upya kuanzia kwenye spuli, kupitia kila kishikio na lever ya kuvuta uzi.'),
  ('F01', 2, 'needle', 'Change the needle. Home machine: flat side to the back. Industrial: long groove faces the last thread guide.', 'Badilisha sindano. Nyumbani: upande bapa uelekee nyuma. Kiwanda: mfereji mrefu uelekee kishikio cha mwisho cha uzi.'),
  ('F01', 3, 'tension', 'Loosen the top tension a little (lower number, or turn anticlockwise).', 'Legeza mkazo wa juu kidogo (namba ndogo, au geuza kinyume cha saa).'),
  ('F01', 4, 'clean', 'Feel the needle plate hole and the hook for sharp edges. Smooth with fine sandpaper or replace.', 'Papasa tundu la sahani ya sindano na hook kutafuta makali. Lainisha kwa msasa laini au badilisha.'),
  ('F01', 5, 'check', 'Test with good polyester thread. Cheap or old thread breaks easily.', 'Jaribu kwa uzi bora wa polyester. Uzi duni au wa zamani hukatika haraka.'),
  ('F02', 1, 'needle', 'Fit a new, straight needle. Use a bigger size for thick fabric (100/16 for denim).', 'Weka sindano mpya iliyonyooka. Tumia saizi kubwa kwa kitambaa kizito (100/16 kwa jinzi).'),
  ('F02', 2, 'screw', 'Push the needle fully up into the clamp and tighten the screw.', 'Sukuma sindano juu kabisa ndani ya kishikio na kaza skrubu.'),
  ('F02', 3, 'thread', 'Re-thread both the top thread and the bobbin.', 'Pitisha upya uzi wa juu na wa bobini.'),
  ('F02', 4, 'hook', 'Still skipping? The hook timing is probably off. Ask a technician to reset hook-to-needle timing.', 'Bado inaruka? Timing ya hook huenda imeharibika. Mwombe fundi aweke upya timing ya hook na sindano.'),
  ('F03', 1, 'needle', 'Fit a new needle, the right way round, pushed fully up.', 'Weka sindano mpya, upande sahihi, imesukumwa juu kabisa.'),
  ('F03', 2, 'fabric', 'Do not pull or push the fabric. Let the feed dogs move it.', 'Usivute wala kusukuma kitambaa. Acha meno ya kusogeza yakisogeze.'),
  ('F03', 3, 'wheel', 'Use a thicker needle for heavy seams. Turn the handwheel by hand over bulky seams.', 'Tumia sindano nene kwa mishono mizito. Zungusha gurudumu kwa mkono juu ya mishono minene.'),
  ('F03', 4, 'screw', 'Check the presser foot and needle plate are tight and the needle goes down the centre of the hole.', 'Hakikisha kibonyezo na sahani ya sindano vimekazwa na sindano inashuka katikati ya tundu.'),
  ('F04', 1, 'thread', 'Re-thread the top thread with the presser foot UP so it sits between the tension discs.', 'Pitisha upya uzi wa juu kibonyezo kikiwa JUU ili uzi ukae katikati ya diski za mkazo.'),
  ('F04', 2, 'tension', 'Tighten the top tension a little (higher number, clockwise). Test on scrap fabric.', 'Kaza mkazo wa juu kidogo (namba kubwa, mwelekeo wa saa). Jaribu kwenye kipande cha kitambaa.'),
  ('F04', 3, 'clean', 'Clean lint from between the tension discs with folded fabric.', 'Safisha vumbi katikati ya diski za mkazo kwa kitambaa kilichokunjwa.'),
  ('F04', 4, 'tension', 'Dial changes nothing? The tension spring may be broken. Replace the tension assembly.', 'Kidhibiti hakibadilishi kitu? Springi ya mkazo huenda imevunjika. Badilisha seti ya mkazo.'),
  ('F05', 1, 'tension', 'Loosen the top tension a little and test on the same fabric.', 'Legeza mkazo wa juu kidogo na ujaribu kwenye kitambaa hicho hicho.'),
  ('F05', 2, 'bobbin', 'Bobbin test: hang the bobbin case by its thread. It should slide down slowly when you jerk it gently.', 'Jaribio la bobini: ning''iniza kasha la bobini kwa uzi wake. Linapaswa kushuka polepole ukilitikisa kidogo.'),
  ('F05', 3, 'needle', 'On thin fabric use a finer needle and a slightly longer stitch.', 'Kwa kitambaa chembamba tumia sindano nyembamba na mshono mrefu kidogo.'),
  ('F05', 4, 'screw', 'Reduce presser foot pressure (screw on top of the machine).', 'Punguza shinikizo la kibonyezo (skrubu juu ya mashine).'),
  ('F06', 1, 'thread', 'This is usually the TOP thread. Re-thread with the presser foot up.', 'Mara nyingi ni uzi wa JUU. Pitisha upya kibonyezo kikiwa juu.'),
  ('F06', 2, 'bobbin', 'Take out the bobbin. Check it is wound evenly and fitted the right way.', 'Toa bobini. Hakikisha imejazwa sawasawa na imewekwa upande sahihi.'),
  ('F06', 3, 'clean', 'Cut away the tangle and brush lint out of the bobbin area.', 'Kata uzi uliovurugika na safisha vumbi eneo la bobini kwa brashi.'),
  ('F06', 4, 'check', 'Hold both thread ends for the first 2-3 stitches when you start.', 'Shika ncha za nyuzi zote mbili kwa mishono 2-3 ya kwanza unapoanza.'),
  ('F07', 1, 'feed', 'Check the feed dogs are UP (drop-feed lever off, darning plate removed).', 'Hakikisha meno ya kusogeza yako JUU (lever ya kushusha meno imezimwa, sahani ya kudarizi imetolewa).'),
  ('F07', 2, 'screw', 'Check the stitch length is not set to 0.', 'Hakikisha urefu wa mshono haujawekwa 0.'),
  ('F07', 3, 'clean', 'Remove the needle plate and brush packed lint from between the feed dog teeth.', 'Toa sahani ya sindano na safisha vumbi lililoganda katikati ya meno.'),
  ('F07', 4, 'feed', 'Fabric slips? Increase presser foot pressure. Flat, worn feed dogs must be replaced.', 'Kitambaa kinateleza? Ongeza shinikizo la kibonyezo. Meno yaliyochakaa lazima yabadilishwe.'),
  ('F08', 1, 'power', 'Switch off and unplug before you check anything.', 'Zima na chomoa umeme kabla ya kukagua chochote.'),
  ('F08', 2, 'belt', 'Check the belt: not cracked, not too tight. It should press in about 1-2 cm.', 'Kagua mkanda: usiwe na nyufa wala kukazwa sana. Ukibonyeza uingie sm 1-2 hivi.'),
  ('F08', 3, 'oil', 'Oil every oil point (1-2 drops). Industrial: check the oil tank level.', 'Weka mafuta kila sehemu ya mafuta (tone 1-2). Kiwanda: kagua kiwango cha mafuta kwenye tangi.'),
  ('F08', 4, 'screw', 'Grinding from a clutch motor usually means worn lining or bearings. Call a technician, or fit a quieter servo motor.', 'Kusaga kutoka mota ya clutch mara nyingi ni lining au bearing zilizochakaa. Mwite fundi, au weka mota ya servo isiyo na kelele.'),
  ('F09', 1, 'power', 'Unplug. Never force the handwheel.', 'Chomoa umeme. Usilazimishe gurudumu.'),
  ('F09', 2, 'hook', 'Remove the bobbin and case. Pull trapped thread out of the hook area with tweezers.', 'Toa bobini na kasha lake. Ondoa uzi uliokwama eneo la hook kwa koleo ndogo.'),
  ('F09', 3, 'wheel', 'Gently rock the handwheel towards you (never backwards) until it turns freely.', 'Tikisa gurudumu taratibu kuelekea kwako (kamwe si nyuma) hadi lizunguke huru.'),
  ('F09', 4, 'oil', 'Oil the hook and moving parts, then run slowly on scrap fabric.', 'Weka mafuta kwenye hook na sehemu zinazosogea, kisha endesha polepole kwenye kipande cha kitambaa.'),
  ('F10', 1, 'oil', 'Wipe off extra oil. Use only 1-2 drops per oil point.', 'Futa mafuta ya ziada. Tumia tone 1-2 tu kwa kila sehemu.'),
  ('F10', 2, 'oil', 'Industrial: make sure the oil tank is not above the HIGH mark.', 'Kiwanda: hakikisha mafuta kwenye tangi hayapiti alama ya HIGH.'),
  ('F10', 3, 'fabric', 'After oiling, sew 20-30 cm on scrap fabric before real work.', 'Baada ya kuweka mafuta, shona sm 20-30 kwenye kipande cha kitambaa kabla ya kazi halisi.'),
  ('F10', 4, 'screw', 'Oil dripping from the needle bar means a worn seal or wick. Call a technician.', 'Mafuta yakidondoka kutoka fimbo ya sindano ni sili au utambi uliochakaa. Mwite fundi.'),
  ('F11', 1, 'needle', 'Fit a new needle. Thick thread needs a bigger needle eye.', 'Weka sindano mpya. Uzi mnene unahitaji tundu kubwa la sindano.'),
  ('F11', 2, 'thread', 'Check the thread path for rough guides that catch the thread.', 'Kagua njia ya uzi kama kuna vishikio vikali vinavyokwaruza uzi.'),
  ('F11', 3, 'check', 'Use better thread. Old or dry thread shreds.', 'Tumia uzi bora. Uzi wa zamani au mkavu hutifuka.'),
  ('F11', 4, 'tension', 'Loosen the top tension slightly.', 'Legeza mkazo wa juu kidogo.'),
  ('F12', 1, 'fabric', 'Let the machine move the fabric. Do not pull or hold it back.', 'Acha mashine isogeze kitambaa. Usivute wala kukizuia.'),
  ('F12', 2, 'screw', 'Set presser foot pressure to suit the fabric.', 'Weka shinikizo la kibonyezo kulingana na kitambaa.'),
  ('F12', 3, 'clean', 'Clean lint from the feed dogs.', 'Safisha vumbi kwenye meno ya kusogeza.'),
  ('F12', 4, 'feed', 'Still uneven? Worn feed dogs or a loose stitch regulator. Call a technician.', 'Bado hailingani? Meno yamechakaa au kidhibiti cha mshono kimelegea. Mwite fundi.'),
  ('F13', 1, 'power', 'Unplug first.', 'Chomoa umeme kwanza.'),
  ('F13', 2, 'belt', 'Check the belt. Off, loose or broken? Refit or replace it.', 'Kagua mkanda. Umetoka, umelegea au umekatika? Urudishe au ubadilishe.'),
  ('F13', 3, 'wheel', 'Home machine: the small knob in the handwheel may be loose (bobbin-winding mode). Tighten it.', 'Nyumbani: kifundo kidogo ndani ya gurudumu kinaweza kuwa kimelegea (hali ya kujaza bobini). Kikaze.'),
  ('F13', 4, 'screw', 'Clutch motor: a worn clutch lining slips. Replace the lining or upgrade to a servo motor.', 'Mota ya clutch: lining iliyochakaa huteleza. Badilisha lining au weka mota ya servo.'),
  ('F14', 1, 'bobbin', 'Push the winder spindle fully across until it touches the stopper.', 'Sukuma spindo ya kujazia hadi iguse kizuizi.'),
  ('F14', 2, 'wheel', 'Home machine: loosen the handwheel knob so the needle stays still while winding.', 'Nyumbani: legeza kifundo cha gurudumu ili sindano isisogee unapojaza.'),
  ('F14', 3, 'belt', 'Check the rubber ring on the winder. Replace it if worn smooth.', 'Kagua mpira wa kujazia. Ubadilishe kama umelainika.'),
  ('F14', 4, 'thread', 'Pass the thread through the winding tension disc so it winds tight and even.', 'Pitisha uzi kwenye diski ya mkazo ya kujazia ili ujae kwa nguvu na sawasawa.'),
  ('F15', 1, 'power', 'Check the socket has power (try a phone charger) and the switch is ON.', 'Hakikisha soketi ina umeme (jaribu chaja ya simu) na swichi iko ON.'),
  ('F15', 2, 'power', 'Look at the plug, cable and fuse for damage or a burning smell.', 'Kagua plagi, waya na fyuzi kama zimeharibika au zina harufu ya kuungua.'),
  ('F15', 3, 'screw', 'Push the foot pedal cable firmly into the machine.', 'Chomeka waya wa pedali kwa nguvu ndani ya mashine.'),
  ('F15', 4, 'belt', 'Motor hums but will not turn, or sparks? Worn carbon brushes or a burnt motor. Call a technician.', 'Mota inavuma bila kuzunguka, au inatoa cheche? Kaboni zimeisha au mota imeungua. Mwite fundi.');
insert into fault_parts (fault_id, part_id, rank) values
  ('F01', 'P01', 1),
  ('F01', 'P02', 2),
  ('F01', 'P12', 3),
  ('F01', 'P05', 4),
  ('F02', 'P01', 1),
  ('F02', 'P02', 2),
  ('F02', 'P06', 3),
  ('F03', 'P01', 1),
  ('F03', 'P02', 2),
  ('F03', 'P08', 3),
  ('F03', 'P12', 4),
  ('F04', 'P05', 1),
  ('F04', 'P16', 2),
  ('F05', 'P01', 1),
  ('F05', 'P03', 2),
  ('F06', 'P04', 1),
  ('F06', 'P03', 2),
  ('F07', 'P07', 1),
  ('F07', 'P08', 2),
  ('F08', 'P09', 1),
  ('F08', 'P11', 2),
  ('F08', 'P15', 3),
  ('F08', 'P17', 4),
  ('F09', 'P11', 1),
  ('F09', 'P03', 2),
  ('F10', 'P11', 1),
  ('F11', 'P01', 1),
  ('F11', 'P02', 2),
  ('F11', 'P12', 3),
  ('F12', 'P07', 1),
  ('F12', 'P08', 2),
  ('F13', 'P09', 1),
  ('F13', 'P15', 2),
  ('F14', 'P13', 1),
  ('F14', 'P04', 2),
  ('F15', 'P10', 1),
  ('F15', 'P14', 2);
insert into suppliers (id, name, area, lat, lng, phone, whatsapp, is_sample) values
  ('S01', 'Sample Spares A (Gikomba)', 'Nairobi - Gikomba', -1.2836, 36.837, '+254700000001', true, true),
  ('S02', 'Sample Spares B (River Road)', 'Nairobi - CBD River Road', -1.2833, 36.8282, '+254700000002', true, true),
  ('S03', 'Sample Spares C (Eastleigh)', 'Nairobi - Eastleigh', -1.2741, 36.8516, '+254700000003', true, true),
  ('S04', 'Sample Spares D (Nakuru)', 'Nakuru town', -0.2833, 36.0667, '+254700000004', true, true),
  ('S05', 'Sample Spares E (Mombasa)', 'Mombasa - Old Town', -4.0435, 39.6682, '+254700000005', true, true),
  ('S06', 'Sample Spares F (Kisumu)', 'Kisumu - Kibuye', -0.0917, 34.768, '+254700000006', false, true),
  ('S07', 'Sample Spares G (Kariakoo)', 'Dar es Salaam - Kariakoo', -6.8184, 39.273, '+255700000007', true, true),
  ('S08', 'Sample Spares H (Kampala)', 'Kampala - Owino', 0.3136, 32.575, '+256700000008', true, true);
insert into supplier_parts (supplier_id, part_id) values
  ('S01', 'P01'),
  ('S01', 'P02'),
  ('S01', 'P03'),
  ('S01', 'P04'),
  ('S01', 'P11'),
  ('S01', 'P09'),
  ('S02', 'P02'),
  ('S02', 'P05'),
  ('S02', 'P06'),
  ('S02', 'P07'),
  ('S02', 'P10'),
  ('S02', 'P14'),
  ('S02', 'P15'),
  ('S02', 'P17'),
  ('S03', 'P01'),
  ('S03', 'P03'),
  ('S03', 'P04'),
  ('S03', 'P08'),
  ('S03', 'P12'),
  ('S03', 'P13'),
  ('S03', 'P16'),
  ('S04', 'P01'),
  ('S04', 'P02'),
  ('S04', 'P09'),
  ('S04', 'P11'),
  ('S04', 'P13'),
  ('S05', 'P01'),
  ('S05', 'P02'),
  ('S05', 'P03'),
  ('S05', 'P06'),
  ('S05', 'P10'),
  ('S05', 'P11'),
  ('S05', 'P14'),
  ('S06', 'P01'),
  ('S06', 'P04'),
  ('S06', 'P08'),
  ('S06', 'P09'),
  ('S06', 'P11'),
  ('S07', 'P01'),
  ('S07', 'P02'),
  ('S07', 'P03'),
  ('S07', 'P05'),
  ('S07', 'P06'),
  ('S07', 'P07'),
  ('S07', 'P12'),
  ('S07', 'P17'),
  ('S08', 'P01'),
  ('S08', 'P02'),
  ('S08', 'P04'),
  ('S08', 'P09'),
  ('S08', 'P10'),
  ('S08', 'P15');
