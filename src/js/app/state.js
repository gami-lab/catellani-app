import { loadConfirmedMissionEvents } from "../shared/storage.js";

export function createAppState() {
  return {
    gami: null,
    listeners: [],
    activeScreen: "recorder",
    missions: [],
    activeMissionId: null,
    isMissionLocked: false,
    selectedMissionStopId: null,
    editingPendingEventId: null,
    editingConfirmedEventId: null,
    isRecording: false,
    isExtracting: false,
    threadId: null,
    textHistory: "",
    textCurrent: "",
    structCurrent: {},
    extractionStatus: "",
    pendingMissionEvents: [],
    confirmedMissionEvents: loadConfirmedMissionEvents(),
    activeTab: "etapes",
    skippedFingerprints: new Set(),
    lastConfirmedFingerprint: null,
    hasCommittedFinalEvent: false,
    pointerStartX: null,
    pointerStartY: null,
    touchStartX: null,
    touchStartY: null,
  };
}
