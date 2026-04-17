# Dispatcher Interface

## Goal

The dispatcher app is the desktop-first companion to Catellani App.

Its job is to:

- let dispatch work in a spreadsheet-like workflow close to current Excel habits
- preserve the raw operational wording exactly as typed
- run a parser on that raw wording
- let the dispatcher validate the structured mission and step breakdown
- publish missions to drivers
- observe mission execution and driver notes during the day

## Current Role Split

The current product direction is:

- dispatcher owns mission structure
- driver owns field notes and step validation

That means the dispatcher interface should own:

- mission creation
- mission editing
- step creation
- step deletion
- step reordering
- step corrections
- assignment changes

The driver app should only send back:

- notes
- current-step completion

## Interaction Flow

```mermaid
flowchart LR
  dispatcher["Dispatcher Interface"]
  parser["Parsing / extraction script"]
  db["Supabase"]
  driver["Driver App"]
  gami["Gamilab Voice Extraction"]

  dispatcher -->|raw spreadsheet-style rows| db
  db -->|raw mission text| parser
  parser -->|structured mission + steps| db
  db -->|reviewable mission draft| dispatcher
  dispatcher -->|validate / edit / publish| db
  db -->|mission + steps| driver
  driver -->|voice note or step completion| gami
  gami -->|structured extraction| driver
  driver -->|confirmed mission event| db
  db -->|live mission activity| dispatcher
```

## Main Dispatcher Workflow

### 1. Enter raw missions

The dispatcher should be able to work in a spreadsheet/table surface that resembles the current Excel process.

The primary input is still:

- `raw_instruction`

The dispatcher should also assign:

- service date
- driver
- truck / remorque / plate

### 2. Run parsing

A backend process should parse each raw line into:

- structured mission-level fields
- ordered mission steps
- parse confidence / review status

The parser should never overwrite the raw wording.

### 3. Validate parsed output

The dispatcher reviews:

- original raw instruction
- parsed mission fields
- generated roadmap steps

The dispatcher can then:

- accept as-is
- fix mission fields
- edit step details
- add/remove/reorder steps
- republish an updated mission if needed

### 4. Publish to driver

Published missions should include both:

- the raw instruction for the carousel
- the validated structured mission for the roadmap

### 5. Monitor field execution

Once the mission is live, the dispatcher should see:

- step completion progress
- driver notes
- incidents / route changes / delays
- the latest confirmed activity for each mission

## Data The Dispatcher Needs To Send

### Raw input payload

```json
{
  "service_date": "2026-04-17",
  "raw_instruction": "GONON : 07:00 Romont p. Léchelles ( solo ) puis GONON : Charger puis C09",
  "driver_id": "uuid",
  "vehicle_id": "uuid",
  "source": "dispatcher_manual"
}
```

Optional snapshots at entry time:

```json
{
  "driver_name_snapshot": "Nicolet",
  "truck_code_snapshot": "C04",
  "trailer_code_snapshot": "RSP",
  "license_plate_snapshot": "VD 5171"
}
```

### Parsed mission payload

```json
{
  "title": "GONON - Romont vers Léchelles",
  "subtitle": "07:00 · Romont -> Léchelles · solo",
  "summary": "Course solo matinale avec retour chargement GONON puis remise finale au C09.",
  "client_name": "GONON",
  "planned_start_time": "07:00",
  "departure": "Romont",
  "destination": "Léchelles",
  "load_description": "solo",
  "reference_code": "C09",
  "steps": [
    {
      "stop_order": 1,
      "title": "Départ de Romont",
      "status": "en_route",
      "site_from_label": "Romont",
      "site_to_label": "Léchelles",
      "special_instructions": "Départ planifié à 07:00 depuis Romont en direction de Léchelles."
    }
  ]
}
```

## Data The Dispatcher Needs To See Coming Back

### Confirmed driver note

```json
{
  "mission_id": "uuid",
  "mission_step_id": "uuid",
  "source": "voice",
  "author_role": "driver",
  "event_type": "note",
  "title": "Accident sur la route",
  "notes": "Un accident provoque un retard et un détour.",
  "voice_transcript": "...",
  "created_at": "timestamp"
}
```

### Step completion

```json
{
  "mission_id": "uuid",
  "mission_step_id": "uuid",
  "source": "voice",
  "author_role": "driver",
  "event_type": "departure",
  "action_payload": {
    "intentType": "step_completion",
    "actionType": "complete",
    "targetScope": "current_step",
    "confirmation": "yes"
  },
  "created_at": "timestamp"
}
```

## Recommended Desktop Layout

The dispatcher UI should be desktop-first and three-pane.

### Left: mission table

- one row per mission
- keyboard-friendly
- paste-friendly
- filterable
- sortable

Recommended columns:

- service date
- raw instruction
- driver
- truck
- remorque
- plate
- parse status
- publication status
- mission status
- latest update

### Center: mission review/editor

- raw instruction
- parsed mission metadata
- editable roadmap steps
- publish actions

This is where dispatcher-side structural control should live.

### Right: live activity panel

- latest driver notes
- incidents
- route changes
- step validations
- dispatcher-to-driver operational thread

## Functional Requirements

The dispatcher app should support:

- spreadsheet-style entry
- parser review
- mission edit and republish
- step add/remove/reorder/edit
- driver/vehicle reassignment
- live mission monitoring
- mission timeline per mission

## Static Sketch

A static handoff sketch lives at:

- [dispatcher-interface-sketch.html](dispatcher-interface-sketch.html)

It is not connected to data. It only shows the intended layout direction for a real desktop implementation.
