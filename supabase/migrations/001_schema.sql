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
