# Supabase Edge Functions

## `wedo-sync-worker`

Consumes `wedo_sync_jobs` and pushes Catellani mission/stop changes to WEDO.

### Required secrets

Set these on Supabase (or in local function env):

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `WEDO_API_TOKEN`

Optional overrides:

- `WEDO_API_BASE_URL` (default: `https://api.wedo.app`)
- `WEDO_TASKS_ENDPOINT` (default: `/tasks`)
- `WEDO_SUBTASKS_ENDPOINT_TEMPLATE` (default: `/tasks/{taskId}/subtasks`)
- `WEDO_AUTH_HEADER` (default: `Authorization`)
- `WEDO_AUTH_SCHEME` (default: `Bearer`)

### Deploy

```bash
supabase functions deploy wedo-sync-worker
```

### Invoke manually

```bash
supabase functions invoke wedo-sync-worker --body '{"limit":20}'
```

### Suggested scheduling

Trigger every 1-2 minutes using a scheduler (or HTTP cron) with:

```json
{"limit":20}
```
