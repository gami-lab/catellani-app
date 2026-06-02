import { APP_CONFIG } from "../app/config.js";
import { queryDom } from "../app/dom.js";
import { createAppState } from "../app/state.js";
import { createGamiController } from "../features/gami/createGamiController.js";
import { createMissionEventQueue } from "../features/mission/missionEventQueue.js";
import { createNavigation } from "../features/navigation/createNavigation.js";
import { getMissionStops } from "../features/mission/missionSelectors.js";
import { createSupabaseSync } from "../features/supabase/createSupabaseSync.js";
import { createRenderer } from "../ui/render/createRenderer.js";
import { formatLocalDateForApi, setStatus } from "../shared/utils.js";

function resetRecordingSession(state) {
  state.threadId = null;
  state.textHistory = "";
  state.textCurrent = "";
  state.structCurrent = {};
  state.extractionStatus = "";
  state.skippedFingerprints.clear();
  state.lastConfirmedFingerprint = null;
  state.hasCommittedFinalEvent = false;
  state.editingPendingEventId = null;
  state.editingConfirmedEventId = null;
}

function reconcileMissionSelection(state) {
  const activeMission = state.missions.find((mission) => mission.id === state.activeMissionId) || state.missions[0] || null;
  const missionStops = getMissionStops(activeMission);
  const selectedMissionStop = missionStops.find((missionStop) => missionStop.id === state.selectedMissionStopId) || missionStops[0] || null;

  state.activeMissionId = activeMission?.id || null;
  state.selectedMissionStopId = selectedMissionStop?.id || null;

  if (!activeMission) {
    state.isMissionLocked = false;
  }
}

export function startApp() {
  const dom = queryDom();
  const state = createAppState();
  const renderer = createRenderer({ state, dom });
  const remoteSync = createSupabaseSync({ config: APP_CONFIG.supabase });
  const missionEventQueue = createMissionEventQueue({ state, renderer, remoteSync });
  const gamiController = createGamiController({ state, dom, renderer });
  const navigation = createNavigation({ state, setScreen: renderer.setScreen });
  let missionScrollTimer = null;

  async function hydrateRemoteData() {
    if (!remoteSync.isEnabled) return;

    try {
      const payload = await remoteSync.loadDayState({ serviceDate: formatLocalDateForApi() });
      if (!payload) return;

      if (Array.isArray(payload.missions)) {
        state.missions = payload.missions;
      }

      if (Array.isArray(payload.confirmedMissionEvents)) {
        state.confirmedMissionEvents = payload.confirmedMissionEvents;
      }

      reconcileMissionSelection(state);
      renderer.render();
      renderer.syncMissionCarousel();
    } catch (error) {
      console.error("[supabase] hydrateRemoteData", error);
    }
  }

  async function startRecording() {
    const gami = state.gami || (await gamiController.bootSdk());
    const portal = APP_CONFIG.portal;

    if (!portal?.portal_id || !portal?.token) {
      throw new Error("La configuration du portail est manquante");
    }

    try {
      await gami.disconnect();
    } catch {}

    resetRecordingSession(state);
    renderer.render();

    await gami.connect();
    await gami.use_portal(portal);
    const thread = await gami.create_thread();
    state.threadId = thread?.thread_id || null;
    await gami.set_auto_extract(true);
    await gami.start_recording();
    renderer.render();
  }

  async function stopRecording() {
    const gami = state.gami;
    if (!gami) return;

    try {
      await gami.pause_recording();
    } catch {}

    state.isRecording = false;
    await missionEventQueue.captureFinalMissionEvent(gami);

    try {
      await gami.disconnect();
    } catch {}

    renderer.render();
  }

  async function toggleRecording() {
    if (!state.isMissionLocked) {
      setStatus(dom.sdkStatus, "Sélectionnez et verrouillez d'abord une mission.", "is-error");
      return;
    }

    dom.recordButton.disabled = true;

    try {
      if (state.isRecording) {
        await stopRecording();
      } else {
        await startRecording();
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setStatus(dom.sdkStatus, message, "is-error");
    } finally {
      dom.recordButton.disabled = false;
    }
  }

  function bindActionButtons() {
    dom.recordButton.addEventListener("click", toggleRecording);

    for (const dot of dom.screenDots) {
      dot.addEventListener("click", () => renderer.setScreen(dot.dataset.target));
    }

    dom.missionCarousel.addEventListener("click", (event) => {
      const missionCard = event.target.closest("[data-action='select-mission']");
      if (!missionCard) return;

      if (state.isMissionLocked) return;

      missionEventQueue.lockMissionSelection(missionCard.dataset.missionId);
    });

    dom.missionCarousel.addEventListener("scroll", () => {
      if (state.isMissionLocked) return;

      clearTimeout(missionScrollTimer);
      missionScrollTimer = setTimeout(() => {
        const cards = Array.from(dom.missionCarousel.querySelectorAll(".mission-carousel-card"));
        if (!cards.length) return;

        const containerRect = dom.missionCarousel.getBoundingClientRect();
        const containerCenter = containerRect.left + containerRect.width / 2;
        let closestCard = null;
        let closestDistance = Infinity;

        for (const card of cards) {
          const rect = card.getBoundingClientRect();
          const cardCenter = rect.left + rect.width / 2;
          const distance = Math.abs(containerCenter - cardCenter);

          if (distance < closestDistance) {
            closestDistance = distance;
            closestCard = card;
          }
        }

        if (closestCard?.dataset.missionId) {
          missionEventQueue.selectMission(closestCard.dataset.missionId);
        }
      }, 90);
    });

    dom.missionLockToggle.addEventListener("click", () => {
      missionEventQueue.unlockMissionSelection();
    });

    dom.pendingMissionEvents.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-action]");
      if (!button) return;

      const { action, eventId } = button.dataset;

      if (action === "confirm") missionEventQueue.confirmMissionEvent(eventId);
      if (action === "edit") missionEventQueue.setEditingPendingEvent(eventId);
      if (action === "skip") missionEventQueue.dismissMissionEvent(eventId);
    });

    dom.pendingMissionEvents.addEventListener("change", (event) => {
      const field = event.target.dataset.field;
      const eventId = event.target.dataset.eventId;
      if (!field || !eventId) return;

      const value = event.target.type === "checkbox" ? event.target.checked : event.target.value;
      missionEventQueue.updatePendingField(eventId, field, value);
    });

    dom.segmentedControl.addEventListener("click", (event) => {
      const button = event.target.closest(".segment-button");
      if (!button) return;

      renderer.setTab(button.dataset.tab);
    });

    dom.missionStopsList.addEventListener("click", (event) => {
      const actionButton = event.target.closest("button[data-action='complete-mission-stop']");
      if (actionButton) {
        missionEventQueue.completeMissionStop(actionButton.dataset.missionStopId);
        return;
      }

      const missionStopCard = event.target.closest("[data-action='select-mission-stop']");
      if (!missionStopCard) return;

      missionEventQueue.selectMissionStop(missionStopCard.dataset.missionStopId);
      renderer.setScreen("recorder");
    });

    dom.confirmedMissionEvents.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-action]");
      if (!button) return;

      const { action, eventId } = button.dataset;

      if (action === "delete-confirmed-event") missionEventQueue.deleteConfirmedMissionEvent(eventId);
      if (action === "edit-confirmed-event") missionEventQueue.setEditingConfirmedEvent(eventId);
      if (action === "close-confirmed-edit") missionEventQueue.closeEditingConfirmedEvent();
    });

    dom.confirmedMissionEvents.addEventListener("change", (event) => {
      const field = event.target.dataset.field;
      const eventId = event.target.dataset.eventId;
      if (!field || !eventId) return;

      const value = event.target.type === "checkbox" ? event.target.checked : event.target.value;
      missionEventQueue.updateConfirmedField(eventId, field, value);
    });
  }

  function bindNavigation() {
    dom.viewport.addEventListener("pointerdown", navigation.onPointerDown, { passive: true });
    dom.viewport.addEventListener("pointercancel", navigation.onPointerCancel, { passive: true });
    dom.viewport.addEventListener("pointerup", navigation.onPointerUp, { passive: true });
    dom.viewport.addEventListener("touchstart", navigation.onTouchStart, { passive: true });
    dom.viewport.addEventListener("touchcancel", navigation.onTouchCancel, { passive: true });
    dom.viewport.addEventListener("touchend", navigation.onTouchEnd, { passive: true });
  }

  async function init() {
    bindActionButtons();
    bindNavigation();
    renderer.render();
    renderer.syncMissionCarousel();
    await hydrateRemoteData();

    try {
      await gamiController.bootSdk();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setStatus(dom.sdkStatus, message, "is-error");
    }
  }

  init();
}
