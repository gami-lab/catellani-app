# Archived Product Plan

## Goal

This archived plan explores how to expand the Catellani App product surface without losing what already works:

- keep the mobile-first, low-friction, voice-first experience
- keep the visual simplicity and the current design language
- keep the core interaction of "speak -> extract -> human validate"
- evolve it from a generic memo capture tool into a task-aware field operations assistant for Catellani

This plan is based primarily on `feedback.md`, with the legacy architecture note used only as supporting context. WEDO and Microsoft 365 integrations are explicitly out of scope for this plan.

## What Must Stay True

- The recording screen should remain extremely simple.
- The app should still feel fast, direct, and usable in the field.
- Voice remains the main input method.
- Human-in-the-loop validation remains central before anything important is committed.
- The product should support operational communication and billing/project traceability at the same time.

## What Changed From The Feedback

The app proves one narrow operational loop well:

1. record a voice memo
2. extract a structured task
3. approve or defer it

The feedback makes the target product broader and more operational:

- the app should show tasks and subtasks, not just isolated extracted cards
- voice updates should attach to the right task or subtask
- the app should support asynchronous operational communication, effectively replacing a large part of WhatsApp usage
- updates must be useful both for dispatcher awareness and later billing / project administration
- the dispatcher can also update the job, so drivers need notifications about meaningful changes
- only exceptions, issues, changes, confirmations, and billable details need to be captured continuously

The product direction is therefore not "more generic notes". It is "contextual voice updates on active jobs".

## Product Direction

The current app should evolve into a focused operational companion with three connected capabilities:

### 1. Task-aware daily execution

The driver sees today's mission broken into tasks and subtasks derived from the paper route sheet or dispatcher input.

### 2. Voice updates in context

The driver records updates against a selected task, subtask, or the current active stop instead of speaking into an unscoped void.

### 3. Human review before commit

The app continues to surface extracted content as pending cards, but the cards now represent:

- status changes
- task/subtask updates
- issues and incidents
- destination changes
- load / delivery / quantity information
- notes relevant for invoicing or project follow-up

## Proposed Product Shape

The simplest way to respect the feedback while preserving the app's essence is to keep the current two-screen logic and strengthen each side:

### Screen A: Recorder / Active Context

Keep:

- big central record button
- live transcript flash
- floating pending review cards
- minimal visual complexity

Add:

- current mission summary at the top
- current active task or stop
- quick context chips such as client, site, load, destination, trailer, truck
- an explicit target for the voice update:
  - current stop
  - selected task
  - selected subtask
  - general mission update

### Screen B: Tasks / Timeline

Evolve the current approved task list into a combined operational screen:

- today's task and subtask list
- status progression per item
- recent approved updates
- recent dispatcher changes
- lightweight notification markers

This keeps the existing swipe pattern and does not force a totally new information architecture.

## Core Feature Plan

## Phase 1 — Turn The Prototype Into A Task-Aware Field App

### Objective

Move from "voice memo to extracted task" to "voice memo attached to a real operational context".

### Changes

- Introduce a mission model for the day:
  - mission
  - tasks
  - subtasks / stops
- Load a mocked or seeded daily route into the app
- Show the active task / stop on the recorder screen
- Allow the user to choose where the next memo should attach
- Convert approved cards into structured updates linked to a task or subtask

### Why this phase matters

This addresses the biggest product gap in the feedback: voice capture without context is too ambiguous for a real operations workflow.

### Deliverables

- task/subtask UI integrated into the current app
- context-aware pending cards
- approved updates stored with mission/task/subtask linkage
- seeded demo data matching Catellani-style jobs

## Phase 2 — Make Human-In-The-Loop Actually Useful

### Objective

Strengthen the validation layer so the app helps the driver correct and complete updates before they are committed.

### Changes

- Expand pending review cards to show:
  - detected action type
  - linked task/subtask
  - extracted fields
  - confidence gaps or missing values
- Add lightweight correction flows:
  - confirm as-is
  - edit a field
  - re-assign to a different task/subtask
  - mark as not useful
- Support partial extraction states such as:
  - "issue detected but site unclear"
  - "delivery confirmed but quantity missing"
  - "change requested but destination unclear"
- Preserve a fast tap-first correction flow rather than introducing a heavy form

### Why this phase matters

The feedback explicitly calls out HITL as important. The product will fail operationally if validation is too weak, but it will also fail if correction becomes too cumbersome.

### Deliverables

- richer pending-card schema
- minimal edit UI
- missing-field prompts
- rejected / deferred update handling

## Phase 3 — Support WhatsApp-Replacement Communication

### Objective

Support asynchronous operational communication, not only structured task extraction.

### Changes

- Introduce update types:
  - progress update
  - issue / blocker
  - route or destination change
  - dispatcher instruction
  - billing-relevant note
  - general mission note
- Add an updates timeline inside the tasks screen
- Distinguish updates by source:
  - driver
  - dispatcher
  - system
- Add notification badges and unread states for new dispatcher updates
- Add a compact summary card for "what changed since your last interaction"

### Why this phase matters

The app is meant to replace much of the team's WhatsApp usage. That means it must support operational updates as a conversation stream, not just one-off structured form extraction.

### Deliverables

- event timeline model
- unread / seen state
- source-aware message cards
- dispatcher-to-driver update display

## Phase 4 — Capture What Billing And Operations Actually Need

### Objective

Ensure the information captured in the field is useful downstream, especially for invoicing and project follow-up.

### Changes

- Add structured fields that matter operationally:
  - client
  - site
  - source / destination
  - quantity
  - unit
  - material / prestation
  - issue type
  - status change
  - timestamps
- Distinguish clearly between:
  - operational update
  - billable data point
  - both
- Add a simple "billing relevance" indicator to approved updates
- Add end-of-day summary generation from approved updates

### Why this phase matters

The feedback makes it clear that the app is not only about dispatcher awareness. It also needs to reduce manual re-entry for billing and project management.

### Deliverables

- structured event schema for field updates
- billing-ready extraction fields
- daily summary concept
- clearer approved-update taxonomy

## Phase 5 — Add Real Dispatcher Workflow Support

### Objective

Reflect the fact that Thierry or another dispatcher can modify jobs during the day.

### Changes

- model incoming dispatcher changes as first-class events
- show high-priority changes prominently on the recorder screen when relevant
- support task/subtask reassignment or reordering
- support "new destination", "reload", and "instruction change" events
- add acknowledgment actions for driver-facing dispatcher updates

### Why this phase matters

The product is not just a reporting tool. It is part of an operational loop where the dispatcher can change the job while the driver is in the field.

### Deliverables

- dispatcher update UI
- acknowledgment states
- high-priority change handling
- revised task list refresh logic

## Recommended Information Model

To stay close to the current app while supporting the feedback, the app should move to a small, explicit data model:

### Mission

- one day of work for one driver and vehicle

### Task

- a meaningful operational unit within the mission

### Subtask / Stop

- the smallest field-execution context for a voice update

### Update Event

- one approved voice or dispatcher update attached to a mission, task, or subtask

### Pending Extraction

- one not-yet-approved interpretation of a voice input

This is a better foundation than treating everything as a flat "task card".

## UX Principles For The Next Version

- Keep one dominant action per screen.
- Do not turn the recorder screen into a dashboard.
- Put context above the record button, not around it.
- Keep validation card-based, not form-heavy.
- Make task selection fast and obvious before recording.
- Surface only meaningful changes and exceptions.
- Use timeline/history on the second screen instead of adding many new screens.

## Suggested Near-Term Implementation Order

## Step 1

Refactor the current local state into explicit models for:

- mission
- tasks
- subtasks
- pending updates
- approved updates
- notifications

## Step 2

Seed the app with realistic Catellani demo data:

- one mission
- multiple stops
- a few subtasks
- a few dispatcher update examples

## Step 3

Update the recorder screen so each recording is attached to:

- current stop by default
- another selected task/subtask when needed

## Step 4

Upgrade the pending-card review flow to support:

- confirm
- edit
- re-assign
- discard

## Step 5

Convert the approved list into a task-plus-timeline screen with:

- current task tree
- recent approved updates
- dispatcher-originated notifications

## Step 6

Add explicit update types and billing-relevant structured fields.

## Step 7

Add end-of-day summary logic for dispatcher/admin review.

## Out Of Scope For This Plan

- WEDO integration
- Microsoft 365 / Business Central integration
- replacing the desktop dispatcher workstation end-to-end
- full ERP workflow implementation
- complex offline sync architecture
- full real-time GPS tracking

These can be revisited later, but they should not shape the immediate evolution of this app.

## Success Criteria

The next version should be considered successful if it can demonstrate the following in one coherent flow:

1. A driver sees today's mission as tasks and subtasks.
2. The driver records a voice update in the context of a selected task or stop.
3. The app extracts a structured operational update and presents it for review.
4. The driver corrects or confirms it quickly.
5. The approved update appears in a clear operational timeline.
6. Dispatcher-originated changes are visible and acknowledgeable.
7. The approved data is clearly useful for both operations and later billing/admin work.

## Final Product Thesis

The app should not evolve into a complicated field management suite. Its strength is the current simplicity:

- one clear recording action
- one lightweight validation step
- one compact operational overview

The right next step is to make that simple interaction context-aware and operationally meaningful, not to replace it with a heavier system.
