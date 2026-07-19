-- 004 — Alignement du schéma live sur 001 (colonnes WEDO manquantes).
-- Contexte : la base de production a été créée avec une version de 001 antérieure
-- à l'ajout des champs WEDO (commit "add WEDO subtask sync pipeline", qui a modifié
-- 001 rétroactivement au lieu d'ajouter une migration). Résultat : après application
-- de 003, catellani_app_load_state échoue avec 42703
-- ("column ms.wedo_subtask_id does not exist") et l'app ne charge plus rien.
-- Cette migration est idempotente : ré-exécutable sans effet sur une base déjà à jour.

alter table public.missions
  add column if not exists wedo_task_id text,
  add column if not exists wedo_workspace_id text,
  add column if not exists wedo_sync_status text not null default 'not_synced' check (wedo_sync_status in ('not_synced', 'queued', 'synced', 'failed')),
  add column if not exists wedo_last_sync_at timestamptz,
  add column if not exists wedo_sync_error text;

alter table public.mission_steps
  add column if not exists wedo_subtask_id text,
  add column if not exists wedo_sync_status text not null default 'not_synced' check (wedo_sync_status in ('not_synced', 'queued', 'synced', 'failed')),
  add column if not exists wedo_last_sync_at timestamptz,
  add column if not exists wedo_sync_error text;

alter table public.mission_events
  add column if not exists wedo_event_ref text,
  add column if not exists lifecycle_status text not null default 'confirmed' check (lifecycle_status in ('pending', 'confirmed', 'dismissed'));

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

alter table public.wedo_sync_jobs enable row level security;

create unique index if not exists idx_missions_wedo_task_id_unique on public.missions(wedo_task_id) where wedo_task_id is not null;
create index if not exists idx_mission_steps_wedo_subtask_id on public.mission_steps(wedo_subtask_id) where wedo_subtask_id is not null;
create unique index if not exists idx_wedo_sync_jobs_idempotency_unique on public.wedo_sync_jobs(idempotency_key);
create index if not exists idx_wedo_sync_jobs_status_created_at on public.wedo_sync_jobs(status, created_at);

-- Vérification rapide (à exécuter après la migration) :
-- select table_name, column_name from information_schema.columns
--   where table_name in ('missions','mission_steps','mission_events')
--     and (column_name like 'wedo%' or column_name = 'lifecycle_status')
--   order by table_name, column_name;
