# Application Overview

## Purpose

Catellani App is a focused mobile-first mission execution app for Catellani drivers.

The app is designed around one operational loop:

1. the driver selects and locks the mission they are currently executing
2. the driver records a voice update in that mission context
3. Gamilab extracts structured information from the speech
4. the app shows a pending review card
5. the driver validates or dismisses the result
6. the confirmed update is attached to the mission and displayed in its timeline

## Current Product Scope

The app supports two voice outcomes:

- `note`
  - a normal operational update, delay, incident, route change, or freeform field note
- `step_completion`
  - a confirmation that the current mission step has been completed and the workflow can move forward

The driver does not change mission structure by voice.

Specifically, the active Gamilab portal and the frontend both reject voice-driven:

- step creation
- step deletion
- step editing
- mission editing

Those operations are dispatcher-side responsibilities.

## Screen Model

The app has two screens inside a horizontal viewport.

### Screen 1: Recorder

Main responsibilities:

- mission selection and mission locking
- live voice recording
- transcript display
- pending extraction review

Key UI elements:

- mission carousel
- mission lock/unlock control
- live transcript block
- floating pending cards above the record button
- central record button
- small status/meta row at the bottom

Behavior:

- if no mission is locked, recording is blocked
- once a mission is locked, all new voice events attach to that mission
- pending cards can be validated, edited, or dismissed

### Screen 2: Mission Detail

Main responsibilities:

- show the active mission context
- show the mission roadmap
- show validated updates for the active mission

Tabs:

- `Étapes`
  - roadmap / timeline of mission steps
  - the selected step can be manually marked complete
- `Mises à jour`
  - mission-scoped stream of confirmed driver updates

## Mission Context Model

The app assumes:

- multiple missions can exist in one day
- one mission is active at a time
- one step is selected inside the active mission

The driver first locks a mission, then speaks within that mission.

This solves the main operational ambiguity: voice notes are never unscoped.

## Current Behavior For Voice Extraction

When the driver records a message:

- Gamilab provides:
  - transcript fragments
  - structured extraction
  - extraction status
- the app converts the extraction into a pending mission event
- on confirmation:
  - notes become confirmed timeline events
  - completion events mark the selected/current step as done and advance to the next step

## Completion Heuristic

Even if the portal slightly under-classifies a completion utterance, the frontend contains a narrow French heuristic for phrases like:

- `c'est bon`
- `on peut passer à la prochaine étape`
- `étape suivante`

If the model returns a positive confirmation with note-like routing but the transcript clearly indicates step completion, the app upgrades the event to `step_completion`.

## Storage Model

The app reads mission data from Supabase when runtime config is present and falls back to local mission fixtures otherwise.

Persistence:

- missions and steps come from Supabase RPCs or local mission data
- confirmed mission events are stored in browser local storage
- confirmed mission events are also synced to Supabase when the backend is configured
- pending mission events remain in-memory only

## Constraints

- mobile-first layout
- no authentication flow
- no dispatcher backend in this repo
- no real-time collaboration layer

The app is intentionally narrow and interaction-focused.
