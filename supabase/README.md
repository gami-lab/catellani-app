# Catellani App Supabase

This folder contains the SQL needed to attach Catellani App to Supabase.

Files:

- `sql/001_catellani_app_schema.sql`
  - tables, indexes, triggers, and row-level security setup
- `sql/002_catellani_app_rpc.sql`
  - RPC functions consumed by the mobile app

The current mobile app runtime expects these RPCs:

- `catellani_app_load_state`
- `catellani_app_upsert_event`
- `catellani_app_delete_event`
- `catellani_app_complete_step`

Apply the schema file first, then the RPC file.
