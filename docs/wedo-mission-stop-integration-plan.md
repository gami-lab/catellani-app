# WEDO Integration Plan: Missions and Stops

## Objective

Connect Catellani missions to WEDO with this model:

- one Catellani mission = one WEDO task
- Catellani stops = WEDO subtasks
- synchronization is app -> WEDO only for v1
- full traceability is available in Catellani database and in WEDO custom fields

## Target Mapping

### Mission -> WEDO Task

- `missions.id` -> WEDO custom field `mission_id`
- `missions.service_date` -> WEDO custom field `service_date`
- mission title/subtitle/summary -> WEDO task title/description
- driver/vehicle snapshots -> WEDO custom fields for operational context

### Stop -> WEDO Subtask

- `mission_steps.id` -> WEDO subtask external reference
- `mission_steps.stop_order` -> subtask execution order
- `mission_steps.title`, `special_instructions`, `status` -> subtask label/state

### Mission Event -> WEDO Audit Trail

- `mission_events.id` and `event_type` are linked to WEDO update references
- note-like events can be appended as WEDO comments on the mission task

## WEDO Custom Fields

Create these custom fields on WEDO task objects used for Catellani missions:

- `mission_id` (text, required)
- `service_date` (date)
- `mission_status` (text or enum)
- `driver_label` (text)
- `vehicle_label` (text)
- `source_system` (text, default `catellani_app`)
- `source_env` (text, dev/staging/prod)
- `external_deeplink` (url to Catellani mission screen)

## Architecture (v1)

```mermaid
flowchart LR
  appUi[CatellaniAppUI] --> missionQueue[MissionEventQueue]
  missionQueue --> supabaseRpc[SupabaseRPC]
  supabaseRpc --> wedoOutbox[WedoSyncJobsOutbox]
  wedoOutbox --> syncWorker[WedoWorkerEdgeFunction]
  syncWorker --> wedoApi[WedoRESTAPI]
  wedoApi --> syncState[MissionAndStopWedoIds]
  syncState --> adminTrace[DispatcherTraceabilityView]
```

## Data Model Extensions

### `missions`

- `wedo_task_id`
- `wedo_workspace_id`
- `wedo_sync_status`
- `wedo_last_sync_at`
- `wedo_sync_error`

### `mission_steps`

- `wedo_subtask_id`
- `wedo_sync_status`
- `wedo_last_sync_at`
- `wedo_sync_error`

### `mission_events`

- `wedo_event_ref`

### New table: `wedo_sync_jobs`

Tracks every outbound synchronization action with:

- operation type (`upsert_mission`, `complete_step`, `delete_event`)
- reference IDs (mission/step/event)
- idempotency key
- payload snapshot
- attempt count
- status and error details
- timestamps (`created_at`, `processed_at`, `last_attempt_at`)

## Sync Strategy

1. Catellani confirms an event or completes a stop.
2. Existing Supabase RPC writes Catellani state.
3. A second RPC enqueues a WEDO sync job in `wedo_sync_jobs`.
4. A backend worker (Edge Function) pulls pending jobs and calls WEDO API.
5. Worker updates mappings (`wedo_task_id`, `wedo_subtask_id`) and marks job done/failed.

## Idempotency and Reliability

- unique idempotency key per logical action:
  - mission upsert: `mission:{mission_id}:upsert`
  - step completion: `step:{step_id}:complete`
  - event deletion: `event:{event_id}:delete`
- retries with exponential backoff handled by worker
- duplicate jobs are avoided with unique index on idempotency key

## Implementation Scope in This Iteration

- SQL schema additions for WEDO fields and outbox table
- new RPC functions to enqueue jobs from frontend flow
- frontend sync hooks to trigger these RPC functions after mission event sync and stop completion
- documentation update in `docs/README.md`

## Next Steps (after this iteration)

- implement Edge Function worker to consume `wedo_sync_jobs`
- connect WEDO API key through secure server-side env vars
- build dispatcher/admin traceability panel with sync statuses and direct WEDO links

## References

- WEDO API documentation: [https://api.wedo.app/documentation](https://api.wedo.app/documentation)
- WEDO public API overview: [https://help.wedo.com/en/articles/47737-use-our-public-api](https://help.wedo.com/en/articles/47737-use-our-public-api)
