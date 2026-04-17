# Data And State Model

## Mission Shape

Missions are local objects created in `src/js/features/mission/demoData.js`.

Mission shape:

```json
{
  "id": "mission-id",
  "rawInstruction": "dispatcher spreadsheet-style text",
  "driverName": "Nicolet",
  "trailerCode": "RSP",
  "truckCode": "C04",
  "licensePlate": "VD 5171",
  "structuredMission": {
    "title": "Structured title",
    "subtitle": "Structured subtitle",
    "summary": "Structured summary",
    "clientName": "GONON",
    "startTime": "07:00",
    "departure": "Romont",
    "destination": "Léchelles",
    "loadDescription": "solo",
    "referenceCode": "C09",
    "steps": []
  }
}
```

Design rule:

- `rawInstruction` is what the driver sees in the carousel
- `structuredMission` is what the app uses for detail screens and roadmap logic

## Mission Step Shape

Mission step shape:

```json
{
  "id": "step-id",
  "status": "pending | en_route | done",
  "stopOrder": 1,
  "missionId": "mission-id",
  "clientName": "GONON",
  "siteFromLabel": "Romont",
  "siteToLabel": "Léchelles",
  "plannedQuantityLabel": "solo",
  "orderNumber": "07:00",
  "progressCurrent": null,
  "progressTotal": null,
  "specialInstructions": "Displayed in roadmap cards",
  "rawText": "Original step fragment",
  "isBillable": true
}
```

Important rendering behavior:

- roadmap cards prefer `specialInstructions`
- `rawText` is still present as a lower-level original fragment

## Mission Event Shape

Mission events are created in `missionEventModel.js`.

Mission event shape:

```json
{
  "id": "local-generated-id",
  "threadId": "gamilab-thread-id",
  "timestamp": "ISO timestamp",
  "source": "voice",
  "missionId": "mission-id",
  "missionStopId": "selected-step-id",
  "eventType": "note | incident | departure | ...",
  "title": "Short extracted title",
  "notes": "Extracted summary",
  "voiceTranscript": "Full transcript",
  "isBillable": false,
  "actionPayload": {
    "intentType": "note | step_completion",
    "actionType": "none | complete",
    "targetScope": "none | current_step",
    "targetStepTitle": "",
    "targetStepReference": "",
    "confirmation": "yes | no | unknown"
  },
  "structuredData": {
    "title": "...",
    "notes": "...",
    "responsible": "...",
    "priority": "...",
    "deadline": "...",
    "trade": "...",
    "status": "...",
    "category": "...",
    "authorRole": "driver"
  },
  "fingerprint": "dedupe-key"
}
```

The active flow uses only:

- `intentType`
- `actionType`
- `targetScope`
- `targetStepTitle`
- `targetStepReference`
- `confirmation`

## App State Shape

Created in `src/js/app/state.js`.

Top-level fields:

```json
{
  "gami": null,
  "listeners": [],
  "activeScreen": "recorder",
  "missions": [],
  "activeMissionId": null,
  "isMissionLocked": false,
  "selectedMissionStopId": null,
  "editingPendingEventId": null,
  "editingConfirmedEventId": null,
  "isRecording": false,
  "isExtracting": false,
  "threadId": null,
  "textHistory": "",
  "textCurrent": "",
  "structCurrent": {},
  "extractionStatus": "",
  "pendingMissionEvents": [],
  "confirmedMissionEvents": [],
  "activeTab": "etapes",
  "skippedFingerprints": "Set",
  "lastConfirmedFingerprint": null,
  "hasCommittedFinalEvent": false,
  "pointerStartX": null,
  "pointerStartY": null,
  "touchStartX": null,
  "touchStartY": null
}
```

## Derived State

Selectors in `missionSelectors.js` provide:

- active mission
- mission structure
- mission title/subtitle
- mission stops
- selected step context
- next step
- mission stats

This keeps rendering logic simpler and avoids repeated direct state traversal.

## Persistence

Persistence is intentionally limited.

Persisted:

- `confirmedMissionEvents`

Not persisted:

- missions
- active mission selection
- selected step
- pending mission events
- live transcript

Storage key:

- `catellani-app:confirmed-mission-events`

## Data Sources

The app pulls data from three sources:

1. Supabase RPC data when runtime config is present
2. static mission fixtures in `demoData.js` as the local fallback
3. Gamilab runtime extraction output

Confirmed mission events are also cached in local storage.
