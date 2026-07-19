import { findMissionStop, getActiveMission, getMissionStops, getNextMissionStop } from "./missionSelectors.js";
import { buildCandidateMissionEvent, buildFingerprint } from "./missionEventModel.js";
import { persistConfirmedMissionEvents, persistPendingMissionEvents } from "../../shared/storage.js";
import { normalizeText, safeRead, wait } from "../../shared/utils.js";

export function createMissionEventQueue({ state, renderer, remoteSync, syncQueue }) {
  function logSyncError(label, error) {
    console.error(`[supabase] ${label}`, error);
  }

  function syncMissionEventRemote(missionEvent, lifecycleStatus) {
    syncQueue.pushUpsert({ ...missionEvent, lifecycleStatus });
  }

  function enqueueWedoMissionSyncRemote(missionId, missionEventId, reason = "mission_event_confirmed") {
    if (!remoteSync?.isEnabled || !missionId || !remoteSync.enqueueWedoMissionSync) return;
    void remoteSync
      .enqueueWedoMissionSync({ missionId, missionEventId, reason })
      .catch((error) => logSyncError("enqueueWedoMissionSync", error));
  }

  function syncMissionStopCompletionRemote(missionStopId) {
    if (!remoteSync?.isEnabled || !missionStopId) return;
    void remoteSync.completeMissionStop(missionStopId).catch((error) => logSyncError("completeMissionStop", error));
  }

  function enqueueWedoStepCompletionRemote(missionStopId, missionEventId) {
    if (!remoteSync?.isEnabled || !missionStopId || !remoteSync.enqueueWedoStepCompletion) return;
    void remoteSync
      .enqueueWedoStepCompletion({ missionStopId, missionEventId })
      .catch((error) => logSyncError("enqueueWedoStepCompletion", error));
  }

  function persistPendingState() {
    persistPendingMissionEvents(state.pendingMissionEvents);
  }

  function withFreshFingerprint(missionEvent) {
    return {
      ...missionEvent,
      fingerprint: buildFingerprint(missionEvent),
    };
  }

  function applyPendingMissionStop(missionEvent, missionStopId) {
    const mission = getActiveMission(state);
    const missionStop = findMissionStop(mission, missionStopId);
    if (!missionStop) return missionEvent;

    return withFreshFingerprint({
      ...missionEvent,
      missionStopId: missionStop.id,
    });
  }

  function updateMissionEventField(collectionKey, eventId, field, value) {
    state[collectionKey] = state[collectionKey].map((missionEvent) => {
      if (missionEvent.id !== eventId) return missionEvent;

      if (field === "isBillable") {
        return withFreshFingerprint({ ...missionEvent, isBillable: Boolean(value) });
      }

      if (field === "missionStopId") {
        return applyPendingMissionStop(missionEvent, value);
      }

      return withFreshFingerprint({ ...missionEvent, [field]: value });
    });
  }

  function renumberMissionStops(mission) {
    getMissionStops(mission).forEach((missionStop, index) => {
      missionStop.stopOrder = index + 1;
    });
  }

  function findMissionStopByNormalizedTitle(mission, title) {
    const normalizedTarget = normalizeText(title).toLowerCase();
    if (!normalizedTarget) return null;

    const missionStops = getMissionStops(mission);
    return (
      missionStops.find((missionStop) => normalizeText(missionStop.title).toLowerCase() === normalizedTarget) ||
      missionStops.find((missionStop) => normalizeText(missionStop.title).toLowerCase().includes(normalizedTarget)) ||
      missionStops.find((missionStop) => normalizedTarget.includes(normalizeText(missionStop.title).toLowerCase())) ||
      null
    );
  }

  function resolveMissionStopReference(mission, reference, fallbackMissionStopId) {
    const missionStops = getMissionStops(mission);
    if (!missionStops.length) return null;

    const fallbackMissionStop =
      findMissionStop(mission, fallbackMissionStopId) ||
      findMissionStop(mission, state.selectedMissionStopId) ||
      missionStops[0] ||
      null;

    const normalizedReference = normalizeText(reference).toLowerCase();
    if (!normalizedReference) return fallbackMissionStop;

    const fallbackIndex = fallbackMissionStop ? missionStops.findIndex((missionStop) => missionStop.id === fallbackMissionStop.id) : -1;

    if (/(current|courant|actuel|cette étape|cette etape)/.test(normalizedReference)) {
      return fallbackMissionStop;
    }

    if (/(next|suivante|prochaine)/.test(normalizedReference)) {
      return missionStops[fallbackIndex + 1] || fallbackMissionStop;
    }

    if (/(previous|precedente|précédente|avant)/.test(normalizedReference)) {
      return missionStops[fallbackIndex - 1] || fallbackMissionStop;
    }

    if (/(first|premiere|première|debut|début)/.test(normalizedReference)) {
      return missionStops[0];
    }

    if (/(last|derniere|dernière|fin)/.test(normalizedReference)) {
      return missionStops[missionStops.length - 1];
    }

    return findMissionStopByNormalizedTitle(mission, normalizedReference) || fallbackMissionStop;
  }

  function resolveTargetMissionStop(mission, missionEvent) {
    const actionPayload = missionEvent.actionPayload || {};
    const missionStops = getMissionStops(mission);
    if (!missionStops.length) return null;

    const fallbackMissionStop =
      findMissionStop(mission, missionEvent.missionStopId) ||
      findMissionStop(mission, state.selectedMissionStopId) ||
      missionStops[0] ||
      null;

    if (actionPayload.targetScope === "current_step") {
      return fallbackMissionStop;
    }

    if (actionPayload.targetStepId) {
      return findMissionStop(mission, actionPayload.targetStepId) || fallbackMissionStop;
    }

    if (actionPayload.targetStepTitle) {
      return findMissionStopByNormalizedTitle(mission, actionPayload.targetStepTitle) || fallbackMissionStop;
    }

    if (actionPayload.targetStepReference) {
      return resolveMissionStopReference(mission, actionPayload.targetStepReference, fallbackMissionStop?.id);
    }

    if (actionPayload.targetScope === "mission_step") {
      return fallbackMissionStop;
    }

    return fallbackMissionStop;
  }

  function selectMissionStopId(missionStopId) {
    state.selectedMissionStopId = missionStopId || null;
  }

  function completeMissionStopById(missionStopId) {
    const mission = getActiveMission(state);
    const missionStop = findMissionStop(mission, missionStopId);
    if (!mission || !missionStop) return false;

    const missionStops = getMissionStops(mission);
    const currentIndex = missionStops.findIndex((item) => item.id === missionStopId);
    const nextMissionStop = currentIndex >= 0 ? missionStops[currentIndex + 1] || null : null;

    missionStop.status = "done";

    if (nextMissionStop) {
      if (nextMissionStop.status === "pending") {
        nextMissionStop.status = "en_route";
      }
      selectMissionStopId(nextMissionStop.id);
    } else {
      selectMissionStopId(missionStop.id);
    }

    return true;
  }

  function reopenMissionStopById(missionStopId) {
    const mission = getActiveMission(state);
    const missionStop = findMissionStop(mission, missionStopId);
    if (!missionStop) return false;

    missionStop.status = "pending";
    selectMissionStopId(missionStop.id);
    return true;
  }

  function applyMissionStopUpdates(missionStop, updates = {}) {
    const fieldMap = {
      title: "title",
      notes: "specialInstructions",
      status: "status",
      deadline: "deadline",
      priority: "priority",
      responsible: "responsible",
      trade: "trade",
      siteFrom: "siteFromLabel",
      siteTo: "siteToLabel",
      quantity: "plannedQuantityLabel",
      orderNumber: "orderNumber",
    };

    for (const [sourceField, targetField] of Object.entries(fieldMap)) {
      const value = normalizeText(updates[sourceField]);
      if (!value) continue;
      missionStop[targetField] = value;
    }

    if (normalizeText(updates.notes)) {
      missionStop.rawText = missionStop.specialInstructions;
    }
  }

  function buildMissionStopFromAction(mission, missionEvent) {
    const actionPayload = missionEvent.actionPayload || {};
    const newStep = actionPayload.newStep || {};
    const title = normalizeText(newStep.title) || normalizeText(missionEvent.title) || "Nouvelle étape";
    const notes = normalizeText(newStep.notes) || normalizeText(missionEvent.notes);

    return {
      id: `stop-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
      missionId: mission.id,
      stopOrder: 0,
      status: "pending",
      title,
      clientName: mission?.structuredMission?.clientName || "",
      siteFromLabel: normalizeText(newStep.siteFrom),
      siteToLabel: normalizeText(newStep.siteTo),
      plannedQuantityLabel: normalizeText(newStep.quantity),
      orderNumber: normalizeText(newStep.orderNumber),
      progressCurrent: null,
      progressTotal: null,
      specialInstructions: notes,
      rawText: notes || title,
      isBillable: Boolean(missionEvent.isBillable),
    };
  }

  function resolveInsertIndex(mission, missionEvent, targetMissionStop) {
    const missionStops = getMissionStops(mission);
    const actionPayload = missionEvent.actionPayload || {};
    const insertMode = actionPayload.newStep?.insertMode || "none";
    const explicitIndex = actionPayload.newStep?.insertIndex || 0;
    const targetIndex = targetMissionStop ? missionStops.findIndex((missionStop) => missionStop.id === targetMissionStop.id) : -1;

    if (insertMode === "explicit_position" && explicitIndex > 0) {
      return Math.min(Math.max(explicitIndex - 1, 0), missionStops.length);
    }

    if (insertMode === "before_current" && targetIndex >= 0) {
      return targetIndex;
    }

    if (insertMode === "after_current" && targetIndex >= 0) {
      return targetIndex + 1;
    }

    if (insertMode === "end_of_route") {
      return missionStops.length;
    }

    if (targetIndex >= 0) {
      return targetIndex + 1;
    }

    return missionStops.length;
  }

  function applyMissionLevelEdit(missionEvent) {
    const mission = getActiveMission(state);
    const field = normalizeText(missionEvent.actionPayload?.missionEdit?.field).toLowerCase();
    const value = normalizeText(missionEvent.actionPayload?.missionEdit?.value);

    if (!mission || !field || !value) return false;

    const structuredMission = mission.structuredMission || (mission.structuredMission = { steps: [] });

    if (field === "title") {
      structuredMission.title = value;
      return true;
    }

    if (field === "notes") {
      structuredMission.summary = value;
      return true;
    }

    structuredMission[field] = value;
    return true;
  }

  function applyMissionEventAction(missionEvent) {
    const actionPayload = missionEvent.actionPayload || {};
    if (actionPayload.actionType === "none" && actionPayload.intentType === "note") {
      return false;
    }

    const mission = getActiveMission(state);
    if (!mission) return false;

    if (actionPayload.intentType === "mission_edit") {
      return applyMissionLevelEdit(missionEvent);
    }

    const targetMissionStop = resolveTargetMissionStop(mission, missionEvent);

    if (actionPayload.actionType === "complete" && targetMissionStop) {
      missionEvent.missionStopId = targetMissionStop.id;
      missionEvent.structuredData = {
        ...(missionEvent.structuredData || {}),
        targetStepTitle: targetMissionStop.title,
      };
      return completeMissionStopById(targetMissionStop.id);
    }

    if (actionPayload.actionType === "reopen" && targetMissionStop) {
      missionEvent.missionStopId = targetMissionStop.id;
      missionEvent.structuredData = {
        ...(missionEvent.structuredData || {}),
        targetStepTitle: targetMissionStop.title,
      };
      return reopenMissionStopById(targetMissionStop.id);
    }

    if (actionPayload.actionType === "update" && targetMissionStop) {
      applyMissionStopUpdates(targetMissionStop, actionPayload.updatedStep);
      missionEvent.missionStopId = targetMissionStop.id;
      missionEvent.structuredData = {
        ...(missionEvent.structuredData || {}),
        targetStepTitle: targetMissionStop.title,
      };
      selectMissionStopId(targetMissionStop.id);
      return true;
    }

    if (actionPayload.actionType === "remove" && targetMissionStop) {
      const missionStops = getMissionStops(mission);
      const targetIndex = missionStops.findIndex((missionStop) => missionStop.id === targetMissionStop.id);
      if (targetIndex === -1) return false;

      missionEvent.structuredData = {
        ...(missionEvent.structuredData || {}),
        targetStepTitle: targetMissionStop.title,
      };
      missionStops.splice(targetIndex, 1);
      renumberMissionStops(mission);

      const replacementMissionStop = missionStops[targetIndex] || missionStops[targetIndex - 1] || missionStops[0] || null;
      selectMissionStopId(replacementMissionStop?.id || null);
      return true;
    }

    if (actionPayload.actionType === "add") {
      const missionStops = getMissionStops(mission);
      const newMissionStop = buildMissionStopFromAction(mission, missionEvent);
      const insertIndex = resolveInsertIndex(mission, missionEvent, targetMissionStop);
      missionStops.splice(insertIndex, 0, newMissionStop);
      renumberMissionStops(mission);
      missionEvent.missionStopId = newMissionStop.id;
      missionEvent.structuredData = {
        ...(missionEvent.structuredData || {}),
        targetStepTitle: newMissionStop.title,
      };
      selectMissionStopId(newMissionStop.id);
      return true;
    }

    return false;
  }

  function hasParsedMissionEventData(missionEvent) {
    const actionPayload = missionEvent.actionPayload || {};
    const structuredData = missionEvent.structuredData || {};
    const hasStructuredFields = Object.entries(structuredData).some(
      ([key, value]) => key !== "authorRole" && Boolean(normalizeText(value)),
    );

    return (
      hasStructuredFields ||
      actionPayload.actionType !== "none" ||
      actionPayload.intentType !== "note" ||
      actionPayload.targetScope !== "none" ||
      actionPayload.confirmation !== "unknown"
    );
  }

  function commitConfirmedMissionEvent(missionEvent) {
    applyMissionEventAction(missionEvent);

    const confirmedMissionEvent = {
      ...withFreshFingerprint(missionEvent),
      lifecycleStatus: "confirmed",
      confirmedAt: new Date().toISOString(),
    };

    state.confirmedMissionEvents.unshift(confirmedMissionEvent);
    state.lastConfirmedFingerprint = confirmedMissionEvent.fingerprint;
    state.activeTab = "updates";
    persistConfirmedMissionEvents(state.confirmedMissionEvents);
    syncMissionEventRemote(confirmedMissionEvent, "confirmed");

    if (confirmedMissionEvent.missionId) {
      enqueueWedoMissionSyncRemote(confirmedMissionEvent.missionId, confirmedMissionEvent.id, "mission_event_confirmed");
    }

    if (confirmedMissionEvent.actionPayload?.actionType === "complete" && confirmedMissionEvent.missionStopId) {
      syncMissionStopCompletionRemote(confirmedMissionEvent.missionStopId);
      enqueueWedoStepCompletionRemote(confirmedMissionEvent.missionStopId, confirmedMissionEvent.id);
    }

    return confirmedMissionEvent;
  }

  function commitFinalMissionEvent(candidateMissionEvent = null) {
    if (state.hasCommittedFinalEvent) return;

    const missionEvent = candidateMissionEvent || buildCandidateMissionEvent(state, { finalOnly: true });
    if (!missionEvent) return;
    if (missionEvent.fingerprint === state.lastConfirmedFingerprint) return;
    if (state.skippedFingerprints.has(missionEvent.fingerprint)) return;

    const existingIndex = state.pendingMissionEvents.findIndex((item) => item.threadId === state.threadId);

    if (existingIndex >= 0) {
      const existing = state.pendingMissionEvents[existingIndex];

      if (existing.fingerprint === missionEvent.fingerprint || existing.threadId === state.threadId) {
        const updatedMissionEvent = {
          ...existing,
          ...missionEvent,
          id: existing.id,
          timestamp: existing.timestamp,
        };
        state.pendingMissionEvents[existingIndex] = updatedMissionEvent;
        state.hasCommittedFinalEvent = true;
        persistPendingState();
        syncMissionEventRemote(updatedMissionEvent, "pending");
        renderer.render();
        return;
      }
    }

    state.pendingMissionEvents.unshift(missionEvent);
    state.hasCommittedFinalEvent = true;
    persistPendingState();
    syncMissionEventRemote(missionEvent, "pending");
    renderer.render();
  }

  async function captureFinalMissionEvent(gami) {
    const attempts = 6;

    for (let index = 0; index < attempts; index += 1) {
      await wait(index > 0 ? 250 : 350);

      state.textHistory = safeRead(() => gami.get_state("text_history"), state.textHistory);
      state.textCurrent = safeRead(() => gami.get_state("text_current"), state.textCurrent);
      state.structCurrent = safeRead(() => gami.get_state("struct_current"), state.structCurrent);
      state.extractionStatus = normalizeText(safeRead(() => gami.get_state("extraction_status"), state.extractionStatus));
      state.isExtracting = safeRead(() => gami.is_extracting(), state.isExtracting);

      const missionEvent = buildCandidateMissionEvent(state, { finalOnly: true });
      const canUseTranscriptFallback = index === attempts - 1 || (!state.isExtracting && index >= 2);

      if (missionEvent && (hasParsedMissionEventData(missionEvent) || canUseTranscriptFallback)) {
        commitFinalMissionEvent(missionEvent);
        return true;
      }
    }

    return false;
  }

  function confirmMissionEvent(eventId) {
    const missionEvent = state.pendingMissionEvents.find((item) => item.id === eventId);
    if (!missionEvent) return;

    state.pendingMissionEvents = state.pendingMissionEvents.filter((item) => item.id !== eventId);
    persistPendingState();
    commitConfirmedMissionEvent(missionEvent);
    renderer.render();
  }

  function dismissMissionEvent(eventId) {
    const missionEvent = state.pendingMissionEvents.find((item) => item.id === eventId);
    if (!missionEvent) return;

    state.skippedFingerprints.add(missionEvent.fingerprint);
    state.pendingMissionEvents = state.pendingMissionEvents.filter((item) => item.id !== eventId);
    if (state.editingPendingEventId === eventId) {
      state.editingPendingEventId = null;
    }
    persistPendingState();
    syncMissionEventRemote(missionEvent, "dismissed");
    renderer.render();
  }

  function setEditingPendingEvent(eventId) {
    state.editingPendingEventId = eventId;
    renderer.renderPendingMissionEvents();
  }

  function closeEditingPendingEvent() {
    state.editingPendingEventId = null;
    renderer.renderPendingMissionEvents();
  }

  function updatePendingField(eventId, field, value) {
    updateMissionEventField("pendingMissionEvents", eventId, field, value);
    persistPendingState();
    const missionEvent = state.pendingMissionEvents.find((item) => item.id === eventId);
    if (missionEvent) {
      syncMissionEventRemote(missionEvent, "pending");
    }
    renderer.renderPendingMissionEvents();
  }

  function cyclePendingMissionStop(eventId) {
    const mission = getActiveMission(state);
    state.pendingMissionEvents = state.pendingMissionEvents.map((missionEvent) => {
      if (missionEvent.id !== eventId) return missionEvent;

      const nextMissionStop = getNextMissionStop(mission, missionEvent.missionStopId);
      return nextMissionStop ? applyPendingMissionStop(missionEvent, nextMissionStop.missionStopId) : missionEvent;
    });

    persistPendingState();
    const missionEvent = state.pendingMissionEvents.find((item) => item.id === eventId);
    if (missionEvent) {
      syncMissionEventRemote(missionEvent, "pending");
    }
    renderer.renderPendingMissionEvents();
  }

  function selectMissionStop(missionStopId) {
    const mission = getActiveMission(state);
    const missionStop = findMissionStop(mission, missionStopId);
    if (!missionStop) return;

    state.selectedMissionStopId = missionStop.id;
    renderer.render();
  }

  function selectMission(missionId) {
    const mission = state.missions.find((item) => item.id === missionId);
    if (!mission || state.activeMissionId === mission.id) return;

    state.activeMissionId = mission.id;
    state.selectedMissionStopId = getMissionStops(mission)[0]?.id || null;
    state.editingPendingEventId = null;
    renderer.render();
    renderer.syncMissionCarousel?.();
  }

  function lockMissionSelection(missionId) {
    if (missionId) {
      const mission = state.missions.find((item) => item.id === missionId);
      if (mission && state.activeMissionId !== mission.id) {
        state.activeMissionId = mission.id;
        state.selectedMissionStopId = getMissionStops(mission)[0]?.id || null;
      }
    }

    state.isMissionLocked = true;
    renderer.render();
    renderer.syncMissionCarousel?.();
  }

  function unlockMissionSelection() {
    state.isMissionLocked = false;
    renderer.render();
    renderer.syncMissionCarousel?.();
  }

  function completeMissionStop(missionStopId) {
    const didComplete = completeMissionStopById(missionStopId);
    if (didComplete) {
      syncMissionStopCompletionRemote(missionStopId);
      enqueueWedoStepCompletionRemote(missionStopId, null);
    }
    renderer.render();
  }

  function deleteConfirmedMissionEvent(eventId) {
    state.confirmedMissionEvents = state.confirmedMissionEvents.filter((item) => item.id !== eventId);
    if (state.editingConfirmedEventId === eventId) {
      state.editingConfirmedEventId = null;
    }
    persistConfirmedMissionEvents(state.confirmedMissionEvents);
    syncQueue.pushDelete(eventId);
    renderer.renderConfirmedMissionEvents();
  }

  function setEditingConfirmedEvent(eventId) {
    state.editingConfirmedEventId = eventId;
    renderer.renderConfirmedMissionEvents();
  }

  function closeEditingConfirmedEvent() {
    state.editingConfirmedEventId = null;
    renderer.renderConfirmedMissionEvents();
  }

  function updateConfirmedField(eventId, field, value) {
    updateMissionEventField("confirmedMissionEvents", eventId, field, value);
    persistConfirmedMissionEvents(state.confirmedMissionEvents);
    const missionEvent = state.confirmedMissionEvents.find((item) => item.id === eventId);
    if (missionEvent) {
      syncMissionEventRemote(missionEvent, "confirmed");
    }
    renderer.renderConfirmedMissionEvents();
  }

  return {
    captureFinalMissionEvent,
    closeEditingPendingEvent,
    confirmMissionEvent,
    cyclePendingMissionStop,
    deleteConfirmedMissionEvent,
    dismissMissionEvent,
    completeMissionStop,
    closeEditingConfirmedEvent,
    lockMissionSelection,
    selectMission,
    selectMissionStop,
    setEditingConfirmedEvent,
    setEditingPendingEvent,
    unlockMissionSelection,
    updateConfirmedField,
    updatePendingField,
  };
}
