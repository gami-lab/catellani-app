import { createClient } from "@supabase/supabase-js";
import { normalizeText } from "../../shared/utils.js";

function normalizeMissionStep(step, missionId) {
  const source = step && typeof step === "object" ? step : {};

  return {
    id: normalizeText(source.id),
    wedoSubtaskId: normalizeText(source.wedoSubtaskId),
    wedoSyncStatus: normalizeText(source.wedoSyncStatus) || "not_synced",
    wedoLastSyncAt: source.wedoLastSyncAt || null,
    wedoSyncError: normalizeText(source.wedoSyncError),
    status: normalizeText(source.status) || "pending",
    stopOrder: Number(source.stopOrder || 0),
    missionId: normalizeText(source.missionId) || missionId,
    title: normalizeText(source.title),
    clientName: normalizeText(source.clientName),
    siteFromLabel: normalizeText(source.siteFromLabel),
    siteToLabel: normalizeText(source.siteToLabel),
    plannedQuantityLabel: normalizeText(source.plannedQuantityLabel),
    orderNumber: normalizeText(source.orderNumber),
    progressCurrent: source.progressCurrent ?? null,
    progressTotal: source.progressTotal ?? null,
    specialInstructions: normalizeText(source.specialInstructions),
    rawText: normalizeText(source.rawText),
    isBillable: Boolean(source.isBillable),
  };
}

function normalizeMission(mission) {
  const source = mission && typeof mission === "object" ? mission : {};
  const structuredMission = source.structuredMission && typeof source.structuredMission === "object" ? source.structuredMission : {};
  const missionId = normalizeText(source.id);

  return {
    id: missionId,
    wedoTaskId: normalizeText(source.wedoTaskId),
    wedoSyncStatus: normalizeText(source.wedoSyncStatus) || "not_synced",
    wedoLastSyncAt: source.wedoLastSyncAt || null,
    wedoSyncError: normalizeText(source.wedoSyncError),
    rawInstruction: normalizeText(source.rawInstruction),
    driverId: normalizeText(source.driverId),
    driverName: normalizeText(source.driverName),
    trailerCode: normalizeText(source.trailerCode),
    truckCode: normalizeText(source.truckCode),
    licensePlate: normalizeText(source.licensePlate),
    structuredMission: {
      title: normalizeText(structuredMission.title),
      subtitle: normalizeText(structuredMission.subtitle),
      summary: normalizeText(structuredMission.summary),
      clientName: normalizeText(structuredMission.clientName),
      startTime: normalizeText(structuredMission.startTime),
      departure: normalizeText(structuredMission.departure),
      destination: normalizeText(structuredMission.destination),
      loadDescription: normalizeText(structuredMission.loadDescription),
      referenceCode: normalizeText(structuredMission.referenceCode),
      steps: Array.isArray(structuredMission.steps)
        ? structuredMission.steps.map((step) => normalizeMissionStep(step, missionId))
        : [],
    },
  };
}

function normalizeMissionEvent(event) {
  const source = event && typeof event === "object" ? event : {};

  return {
    ...source,
    id: normalizeText(source.id),
    threadId: normalizeText(source.threadId),
    source: normalizeText(source.source) || "voice",
    missionId: normalizeText(source.missionId),
    missionStopId: normalizeText(source.missionStopId) || null,
    eventType: normalizeText(source.eventType) || "note",
    lifecycleStatus: normalizeText(source.lifecycleStatus) || "confirmed",
    title: normalizeText(source.title),
    notes: normalizeText(source.notes),
    voiceTranscript: normalizeText(source.voiceTranscript),
    isBillable: Boolean(source.isBillable),
    wedoEventRef: normalizeText(source.wedoEventRef),
    actionPayload: source.actionPayload && typeof source.actionPayload === "object" ? source.actionPayload : {},
    structuredData: source.structuredData && typeof source.structuredData === "object" ? source.structuredData : {},
    fingerprint: normalizeText(source.fingerprint),
    confirmedAt: source.confirmedAt || source.confirmed_at || null,
    timestamp: source.timestamp || source.created_at || null,
  };
}

function buildMissionEventPayload(missionEvent) {
  return {
    id: missionEvent.id || null,
    threadId: missionEvent.threadId || null,
    timestamp: missionEvent.timestamp || null,
    confirmedAt: missionEvent.confirmedAt || null,
    source: missionEvent.source || "voice",
    missionId: missionEvent.missionId || null,
    missionStopId: missionEvent.missionStopId || null,
    eventType: missionEvent.eventType || "note",
    lifecycleStatus: missionEvent.lifecycleStatus || "confirmed",
    title: missionEvent.title || "",
    notes: missionEvent.notes || "",
    voiceTranscript: missionEvent.voiceTranscript || "",
    isBillable: Boolean(missionEvent.isBillable),
    fingerprint: missionEvent.fingerprint || "",
    actionPayload: missionEvent.actionPayload || {},
    structuredData: missionEvent.structuredData || {},
  };
}

function isSupabaseConfigured(config) {
  return Boolean(config?.url && config?.publishableKey && !String(config.publishableKey).startsWith("PASTE_"));
}

export function createSupabaseSync({ config, wedoSyncEnabled = false }) {
  if (!isSupabaseConfigured(config)) {
    return {
      isEnabled: false,
      async loadDayState() {
        return null;
      },
      async syncMissionEvent() {},
      async deleteConfirmedMissionEvent() {},
      async completeMissionStop() {},
    };
  }

  const client = createClient(config.url, config.publishableKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });

  return {
    isEnabled: true,

    async loadDayState({ serviceDate }) {
      const { data, error } = await client.rpc("catellani_app_load_state", {
        p_service_date: serviceDate,
      });

      if (error) throw error;

      const payload = data && typeof data === "object" ? data : {};

      return {
        missions: Array.isArray(payload.missions) ? payload.missions.map(normalizeMission) : [],
        confirmedMissionEvents: Array.isArray(payload.confirmedMissionEvents)
          ? payload.confirmedMissionEvents.map(normalizeMissionEvent)
          : [],
        pendingMissionEvents: Array.isArray(payload.pendingMissionEvents)
          ? payload.pendingMissionEvents.map(normalizeMissionEvent)
          : [],
      };
    },

    async syncMissionEvent(missionEvent) {
      const { error } = await client.rpc("catellani_app_upsert_event", {
        p_event: buildMissionEventPayload(missionEvent),
      });

      if (error) throw error;
    },

    async enqueueWedoMissionSync({ missionId, missionEventId = null, reason = "mission_event_confirmed" }) {
      if (!wedoSyncEnabled) return;

      const { error } = await client.rpc("catellani_app_enqueue_wedo_mission_sync", {
        p_mission_id: missionId,
        p_mission_event_id: missionEventId,
        p_reason: reason,
      });

      if (error) throw error;
    },

    async deleteConfirmedMissionEvent(eventId) {
      const { error } = await client.rpc("catellani_app_delete_event", {
        p_event_id: eventId,
      });

      if (error) throw error;
    },

    async completeMissionStop(missionStopId) {
      const { error } = await client.rpc("catellani_app_complete_step", {
        p_mission_step_id: missionStopId,
      });

      if (error) throw error;
    },

    async enqueueWedoStepCompletion({ missionStopId, missionEventId = null }) {
      if (!wedoSyncEnabled) return;

      const { error } = await client.rpc("catellani_app_enqueue_wedo_step_completion", {
        p_mission_step_id: missionStopId,
        p_mission_event_id: missionEventId,
      });

      if (error) throw error;
    },
  };
}
