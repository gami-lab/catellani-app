# Gamilab Integration

## Current Portal Setup

The app points to:

- `portal_id`: `56`
- linked workspace: `18`
- linked model: `182`
- model name: `Catellani Unified Mission Actions v1`

The default values live in:

- `src/js/app/config.js`

The runtime portal can still be overridden through:

- `window.GAMILAB_DEBUG_CONFIG.catellaniApp.portal`
- or `window.GAMILAB_DEBUG_CONFIG.portal`

## SDK Loading

The browser SDK is loaded from:

- `https://gamilab.ch/js/sdk.js`

This happens in `index.html`.

The app waits for the custom `gami:init` event and converts it into a usable SDK instance through:

- `src/js/features/gami/createGamiController.js`

## Recording Sequence

When recording starts, the app performs:

1. `gami.disconnect()` defensively
2. session state reset
3. `gami.connect()`
4. `gami.use_portal({ portal_id, token })`
5. `gami.create_thread()`
6. `gami.set_auto_extract(true)`
7. `gami.start_recording()`

When recording stops:

1. `gami.pause_recording()`
2. several polling attempts read:
  - `text_history`
  - `text_current`
  - `struct_current`
  - `extraction_status`
3. a final candidate mission event is built
4. the SDK disconnects again

## SDK Outputs Used By The App

The app listens to:

- `audio`
- `text_history`
- `text_current`
- `struct_current`
- `extraction_status`
- `error`

Current use:

- transcript rendering
- extraction status UI
- pending mission-event construction
- error display

## Current Accepted Extraction Schema

The frontend now accepts only the current reduced schema.

Structured note fields:

```json
{
  "title": "string",
  "notes": "string",
  "responsible": "string",
  "priority": "string",
  "deadline": "string",
  "trade": "string",
  "status": "string",
  "category": "string"
}
```

Routing/action fields:

```json
{
  "intent_type": "note | step_completion",
  "action_type": "none | complete",
  "target_scope": "none | current_step",
  "target_step_title": "string",
  "target_step_reference": "string",
  "confirmation": "yes | no | unknown"
}
```

## Important Constraint

Removed structural action fields are no longer part of the portal contract:

- `updated_step_*`
- `new_step_*`
- `mission_edit_*`

## Current Voice Semantics

The current chauffeur portal supports only:

- note creation
- current-step completion

### Normal note

Expected routing:

```json
{
  "intent_type": "note",
  "action_type": "none",
  "target_scope": "none"
}
```

### Step completion

For phrasing like:

- `c'est bon`
- `je suis parti`
- `on peut passer à la prochaine étape`

Expected routing:

```json
{
  "intent_type": "step_completion",
  "action_type": "complete",
  "target_scope": "current_step",
  "confirmation": "yes"
}
```

## Frontend Completion Fallback

The app adds one extra safety layer in `missionEventModel.js`.

If Gamilab returns:

- `confirmation = yes`
- `intent_type = note`
- `action_type = none`
- `target_scope = none`

but the transcript clearly contains phrases like:

- `prochaine étape`
- `étape suivante`
- `on peut passer`
- `c'est bon`

the app upgrades that event to:

- `intentType = step_completion`
- `actionType = complete`
- `targetScope = current_step`

This is intentionally narrow and only exists to stabilize real driver phrasing.

## What The App Does With The Extraction

The normalized extraction becomes a `missionEvent` candidate containing:

- mission linkage
- selected step linkage
- transcript
- extracted title/notes
- event type
- billable hint
- action payload
- fingerprint

That event enters the pending-review UI first. Nothing is auto-applied without driver validation.
