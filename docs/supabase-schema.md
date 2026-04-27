# Supabase Schema

## Goal

This schema is the minimum clean backend model for replacing the current local-only browser storage with a persistent multi-user system.

It is designed to support:

- dispatcher-created missions
- driver mission selection and execution
- structured mission steps
- confirmed mission notes
- driver step completion
- dispatcher-side mission and step edits

The current chauffeur voice workflow is intentionally narrow:

- notes
- current-step completion

So the schema below reflects that current product direction, while still leaving room for dispatcher-side structural editing later.

## Recommended Tables

1. `profiles`
2. `vehicles`
3. `places`
4. `services`
5. `missions`
6. `mission_steps`
7. `mission_events`

## Relationship Flowchart

```mermaid
flowchart LR
  profiles["profiles"]
  vehicles["vehicles"]
  places["places"]
  services["services"]
  missions["missions"]
  mission_steps["mission_steps"]
  mission_events["mission_events"]

  profiles -->|driver_id / created_by / client_id| missions
  vehicles -->|vehicle_id| missions
  profiles -->|client_id| places
  places -->|departure_place_id / destination_place_id| missions
  services -->|service_id| missions
  missions -->|mission_id| mission_steps
  missions -->|mission_id| mission_events
  profiles -->|client_id| mission_steps
  places -->|from_place_id / to_place_id| mission_steps
  services -->|service_id| mission_steps
  mission_steps -->|mission_step_id| mission_events
  profiles -->|author_user_id| mission_events
```

## `profiles`

Purpose:

- drivers
- dispatchers
- clients
- optional admin users

Suggested columns:

- `id uuid primary key`
- `role text not null`
  - `driver`, `dispatcher`, `client`, `admin`
- `display_name text not null`
- `legal_name text`
- `client_code text`
- `email text`
- `phone text`
- `is_active boolean default true`
- `created_at timestamptz not null`
- `updated_at timestamptz not null`

## `vehicles`

Purpose:

- reusable assignment data for truck / remorque / plate

Suggested columns:

- `id uuid primary key`
- `truck_code text`
- `trailer_code text`
- `license_plate text`
- `label text`
- `is_active boolean default true`
- `created_at timestamptz not null`
- `updated_at timestamptz not null`

## `places`

Purpose:

- reusable pickup, delivery, depot, and client-site records

Suggested columns:

- `id uuid primary key`
- `client_id uuid references profiles(id)`
- `code text`
- `label text not null`
- `address_line_1 text`
- `address_line_2 text`
- `postal_code text`
- `city text`
- `canton text`
- `country_code text`
- `latitude numeric`
- `longitude numeric`
- `is_active boolean default true`
- `created_at timestamptz not null`
- `updated_at timestamptz not null`

## `services`

Purpose:

- reusable service definitions for dispatcher planning and mission classification

Suggested columns:

- `id uuid primary key`
- `code text unique not null`
- `name text not null`
- `description text`
- `service_category text`
- `unit_label text`
- `is_active boolean default true`
- `created_at timestamptz not null`
- `updated_at timestamptz not null`

## `missions`

Purpose:

- one row per dispatcher mission
- stores both original dispatcher wording and structured mission fields

Suggested columns:

- `id uuid primary key`
- `service_date date not null`
- `raw_instruction text not null`
- `title text`
- `subtitle text`
- `summary text`
- `client_id uuid references profiles(id)`
- `client_name text`
- `planned_start_time time`
- `departure text`
- `destination text`
- `departure_place_id uuid references places(id)`
- `destination_place_id uuid references places(id)`
- `load_description text`
- `reference_code text`
- `service_id uuid references services(id)`
- `status text not null`
  - `planned`, `in_progress`, `completed`, `blocked`, `cancelled`
- `driver_id uuid references profiles(id)`
- `vehicle_id uuid references vehicles(id)`
- `driver_name_snapshot text`
- `truck_code_snapshot text`
- `trailer_code_snapshot text`
- `license_plate_snapshot text`
- `source text not null`
  - `dispatcher_manual`, `spreadsheet_import`
- `source_payload jsonb default '{}'`
- `created_by uuid references profiles(id)`
- `created_at timestamptz not null`
- `updated_at timestamptz not null`

Notes:

- `raw_instruction` powers the carousel card
- structured fields power the roadmap/detail screens
- snapshots preserve what the driver saw at assignment time

## `mission_steps`

Purpose:

- ordered roadmap for each mission

Suggested columns:

- `id uuid primary key`
- `mission_id uuid not null references missions(id) on delete cascade`
- `stop_order integer not null`
- `title text not null`
- `status text not null`
  - `pending`, `en_route`, `arrived`, `loading`, `delivering`, `incident`, `done`
- `client_id uuid references profiles(id)`
- `client_name text`
- `from_place_id uuid references places(id)`
- `to_place_id uuid references places(id)`
- `site_from_label text`
- `site_to_label text`
- `service_id uuid references services(id)`
- `planned_quantity_label text`
- `order_number text`
- `progress_current integer`
- `progress_total integer`
- `special_instructions text`
- `raw_text text`
- `is_billable boolean default false`
- `created_at timestamptz not null`
- `updated_at timestamptz not null`
- `deleted_at timestamptz`

Recommended constraint:

- unique `(mission_id, stop_order)` for non-deleted rows

## `mission_events`

Purpose:

- driver notes
- dispatcher notes
- step-completion confirmations
- timeline/audit stream for a mission

Suggested columns:

- `id uuid primary key`
- `mission_id uuid not null references missions(id) on delete cascade`
- `mission_step_id uuid references mission_steps(id) on delete set null`
- `thread_id text`
- `source text not null`
  - `voice`, `manual`
- `author_role text not null`
  - `driver`, `dispatcher`
- `author_user_id uuid references profiles(id)`
- `lifecycle_status text not null`
  - `pending`, `confirmed`, `dismissed`
- `event_type text not null`
  - `departure`, `arrival_site`, `loading_start`, `loading_done`, `delivery`, `signature`, `incident`, `note`, `photo`
- `title text`
- `notes text`
- `voice_transcript text`
- `is_billable boolean default false`
- `fingerprint text`
- `structured_data jsonb default '{}'`
- `action_payload jsonb default '{}'`
- `confirmed_at timestamptz`
- `dismissed_at timestamptz`
- `applied_at timestamptz`
- `created_at timestamptz not null`
- `updated_at timestamptz not null`

### Current expected `action_payload`

Because the chauffeur voice contract is now reduced, the useful active shape is:

```json
{
  "intentType": "note | step_completion",
  "actionType": "none | complete",
  "targetScope": "none | current_step",
  "targetStepTitle": "string",
  "targetStepReference": "string",
  "confirmation": "yes | no | unknown"
}
```

## App RPCs

The app runtime is wired to these Supabase RPC functions:

- `catellani_app_load_state`
- `catellani_app_upsert_event`
- `catellani_app_delete_event`
- `catellani_app_complete_step`
- `catellani_app_enqueue_wedo_mission_sync`
- `catellani_app_enqueue_wedo_step_completion`

## WEDO Sync Outbox

To keep WEDO API calls server-side and traceable, the schema now includes `wedo_sync_jobs`.

Purpose:

- queue outbound WEDO operations (`upsert_mission`, `complete_step`, `delete_event`)
- enforce idempotency via `idempotency_key`
- track retries/errors (`attempts`, `last_error`)
- expose delivery state for admin traceability (`pending`, `processing`, `done`, `failed`)

This allows frontend flows to remain simple while a backend worker handles WEDO API execution securely with retries.

The SQL for these functions lives in:

- `supabase/sql/001_catellani_app_schema.sql`
- `supabase/sql/002_catellani_app_rpc.sql`

## Why These Tables Are Enough

- `profiles`
  - who is involved
- `vehicles`
  - what equipment is assigned
- `places`
  - where missions start and end
- `services`
  - what type of work is being performed
- `missions`
  - what work exists
- `mission_steps`
  - how the work is broken down
- `mission_events`
  - what happened during execution

That is enough to model the current app without overbuilding.

## Optional Future Tables

If the project becomes multi-user and operationally critical, these are sensible additions:

### `mission_step_revisions`

Purpose:

- audit trail for dispatcher-side step edits

### `dispatcher_import_batches`

Purpose:

- track spreadsheet imports and parsing runs

### `gamilab_sessions`

Purpose:

- track recording sessions and debug extraction issues

## What Not To Store Yet

Do not create tables yet for:

- selected mission lock state
- current screen/tab state
- transcript-in-progress UI fragments
- portal prompt configuration inside the app backend

Those are either UI concerns or external configuration concerns, not core operational data.
