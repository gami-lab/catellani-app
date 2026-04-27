create extension if not exists pgcrypto;

create or replace function public.set_current_timestamp_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,
  role text not null check (role in ('driver', 'dispatcher', 'client', 'admin')),
  display_name text not null,
  legal_name text,
  client_code text,
  email text,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  truck_code text,
  trailer_code text,
  license_plate text,
  label text,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.places (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.profiles(id) on delete set null,
  code text,
  label text not null,
  address_line_1 text,
  address_line_2 text,
  postal_code text,
  city text,
  canton text,
  country_code text default 'CH',
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  service_category text,
  unit_label text,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.missions (
  id uuid primary key default gen_random_uuid(),
  service_date date not null,
  raw_instruction text not null,
  title text,
  subtitle text,
  summary text,
  client_id uuid references public.profiles(id) on delete set null,
  client_name text,
  planned_start_time time,
  departure text,
  destination text,
  departure_place_id uuid references public.places(id) on delete set null,
  destination_place_id uuid references public.places(id) on delete set null,
  load_description text,
  reference_code text,
  service_id uuid references public.services(id) on delete set null,
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'completed', 'blocked', 'cancelled')),
  driver_id uuid references public.profiles(id) on delete set null,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  driver_name_snapshot text,
  truck_code_snapshot text,
  trailer_code_snapshot text,
  license_plate_snapshot text,
  source text not null default 'dispatcher_manual' check (source in ('dispatcher_manual', 'spreadsheet_import')),
  source_payload jsonb not null default '{}'::jsonb,
  wedo_task_id text,
  wedo_workspace_id text,
  wedo_sync_status text not null default 'not_synced' check (wedo_sync_status in ('not_synced', 'queued', 'synced', 'failed')),
  wedo_last_sync_at timestamptz,
  wedo_sync_error text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.mission_steps (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions(id) on delete cascade,
  stop_order integer not null,
  title text not null,
  status text not null default 'pending' check (status in ('pending', 'en_route', 'arrived', 'loading', 'delivering', 'incident', 'done')),
  client_id uuid references public.profiles(id) on delete set null,
  client_name text,
  from_place_id uuid references public.places(id) on delete set null,
  to_place_id uuid references public.places(id) on delete set null,
  site_from_label text,
  site_to_label text,
  service_id uuid references public.services(id) on delete set null,
  planned_quantity_label text,
  order_number text,
  progress_current integer,
  progress_total integer,
  special_instructions text,
  raw_text text,
  is_billable boolean not null default false,
  wedo_subtask_id text,
  wedo_sync_status text not null default 'not_synced' check (wedo_sync_status in ('not_synced', 'queued', 'synced', 'failed')),
  wedo_last_sync_at timestamptz,
  wedo_sync_error text,
  completed_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.mission_events (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions(id) on delete cascade,
  mission_step_id uuid references public.mission_steps(id) on delete set null,
  thread_id text,
  source text not null default 'voice' check (source in ('voice', 'manual')),
  author_role text not null default 'driver' check (author_role in ('driver', 'dispatcher', 'system')),
  author_user_id uuid references public.profiles(id) on delete set null,
  lifecycle_status text not null default 'confirmed' check (lifecycle_status in ('pending', 'confirmed', 'dismissed')),
  event_type text not null default 'note' check (event_type in ('departure', 'arrival_site', 'loading_start', 'loading_done', 'delivery', 'signature', 'incident', 'note', 'photo')),
  title text,
  notes text,
  voice_transcript text,
  is_billable boolean not null default false,
  fingerprint text,
  wedo_event_ref text,
  structured_data jsonb not null default '{}'::jsonb,
  action_payload jsonb not null default '{}'::jsonb,
  confirmed_at timestamptz,
  dismissed_at timestamptz,
  applied_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.wedo_sync_jobs (
  id uuid primary key default gen_random_uuid(),
  operation text not null check (operation in ('upsert_mission', 'complete_step', 'delete_event')),
  status text not null default 'pending' check (status in ('pending', 'processing', 'done', 'failed')),
  mission_id uuid references public.missions(id) on delete cascade,
  mission_step_id uuid references public.mission_steps(id) on delete cascade,
  mission_event_id uuid references public.mission_events(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  idempotency_key text not null,
  attempts integer not null default 0,
  last_error text,
  processed_at timestamptz,
  last_attempt_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_places_client_id on public.places(client_id);
create index if not exists idx_missions_service_date on public.missions(service_date);
create index if not exists idx_missions_driver_id on public.missions(driver_id);
create index if not exists idx_mission_steps_mission_id on public.mission_steps(mission_id, stop_order);
create unique index if not exists idx_mission_steps_order_unique on public.mission_steps(mission_id, stop_order) where deleted_at is null;
create index if not exists idx_mission_events_mission_id on public.mission_events(mission_id, confirmed_at desc);
create index if not exists idx_mission_events_mission_step_id on public.mission_events(mission_step_id);
create unique index if not exists idx_missions_wedo_task_id_unique on public.missions(wedo_task_id) where wedo_task_id is not null;
create index if not exists idx_mission_steps_wedo_subtask_id on public.mission_steps(wedo_subtask_id) where wedo_subtask_id is not null;
create unique index if not exists idx_wedo_sync_jobs_idempotency_unique on public.wedo_sync_jobs(idempotency_key);
create index if not exists idx_wedo_sync_jobs_status_created_at on public.wedo_sync_jobs(status, created_at);

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
before update on public.profiles
for each row execute procedure public.set_current_timestamp_updated_at();

drop trigger if exists set_vehicles_updated_at on public.vehicles;
create trigger set_vehicles_updated_at
before update on public.vehicles
for each row execute procedure public.set_current_timestamp_updated_at();

drop trigger if exists set_places_updated_at on public.places;
create trigger set_places_updated_at
before update on public.places
for each row execute procedure public.set_current_timestamp_updated_at();

drop trigger if exists set_services_updated_at on public.services;
create trigger set_services_updated_at
before update on public.services
for each row execute procedure public.set_current_timestamp_updated_at();

drop trigger if exists set_missions_updated_at on public.missions;
create trigger set_missions_updated_at
before update on public.missions
for each row execute procedure public.set_current_timestamp_updated_at();

drop trigger if exists set_mission_steps_updated_at on public.mission_steps;
create trigger set_mission_steps_updated_at
before update on public.mission_steps
for each row execute procedure public.set_current_timestamp_updated_at();

drop trigger if exists set_mission_events_updated_at on public.mission_events;
create trigger set_mission_events_updated_at
before update on public.mission_events
for each row execute procedure public.set_current_timestamp_updated_at();

drop trigger if exists set_wedo_sync_jobs_updated_at on public.wedo_sync_jobs;
create trigger set_wedo_sync_jobs_updated_at
before update on public.wedo_sync_jobs
for each row execute procedure public.set_current_timestamp_updated_at();

alter table public.profiles enable row level security;
alter table public.vehicles enable row level security;
alter table public.places enable row level security;
alter table public.services enable row level security;
alter table public.missions enable row level security;
alter table public.mission_steps enable row level security;
alter table public.mission_events enable row level security;
alter table public.wedo_sync_jobs enable row level security;
