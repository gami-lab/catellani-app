# Catellani App Supabase

This folder contains the SQL needed to attach Catellani App to Supabase.

Files:

- `sql/001_catellani_app_schema.sql`
  - tables, indexes, triggers, and row-level security setup
- `sql/002_catellani_app_rpc.sql`
  - RPC functions consumed by the mobile app
- `sql/003_mission_event_lifecycle.sql`
  - mission event lifecycle support: `catellani_app_upsert_event` accepts `lifecycleStatus` (`pending`/`confirmed`/`dismissed`) and `catellani_app_load_state` also returns `pendingMissionEvents`
- `functions/wedo-sync-worker/index.ts`
  - worker that consumes `wedo_sync_jobs` and syncs WEDO task/subtasks (out of scope for v1 — the app no longer enqueues WEDO jobs by default)

The current mobile app runtime expects these RPCs:

- `catellani_app_load_state`
- `catellani_app_upsert_event`
- `catellani_app_delete_event`
- `catellani_app_complete_step`
- `catellani_app_enqueue_wedo_mission_sync`
- `catellani_app_enqueue_wedo_step_completion`
- `catellani_app_claim_wedo_jobs`
- `catellani_app_mark_wedo_job_result`

Apply the schema file first, then the RPC file, then the numbered migration files in order (`003_...`, ...).
