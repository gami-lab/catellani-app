import { createDemoMissions } from "../features/mission/demoData.js";
import { getMissionStops } from "../features/mission/missionSelectors.js";
import { loadConfirmedMissionEvents } from "../shared/storage.js";

export function createAppState() {
  const missions = createDemoMissions();
  const activeMission = missions[0] || null;
  const activeMissionStop = getMissionStops(activeMission)[0] || null;

  return {
    gami: null,
    listeners: [],
    activeScreen: "recorder",
    missions,
    activeMissionId: activeMission?.id || null,
    isMissionLocked: false,
    selectedMissionStopId: activeMissionStop?.id || null,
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
