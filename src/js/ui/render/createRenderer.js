import {
  getActiveMission,
  getMissionStops,
  getMissionSubtitle,
  getMissionTitle,
  getMissions,
} from "../../features/mission/missionSelectors.js";
import {
  renderConfirmedMissionEventsEmptyState,
  renderMissionCarouselCard,
  renderMissionHeaderChips,
  renderMissionStopItem,
  renderPendingMissionEventCard,
  renderTimelineEvent,
} from "./templates.js";
import { safeRead, setStatus } from "../../shared/utils.js";

export function createRenderer({ state, dom, getSyncState = () => null }) {
  function setScreen(screen) {
    state.activeScreen = screen;
    dom.viewport.dataset.activeScreen = screen;

    for (const dot of dom.screenDots) {
      dot.classList.toggle("is-active", dot.dataset.target === screen);
    }
  }

  function setTab(tab) {
    state.activeTab = tab;

    for (const button of dom.segmentedControl.querySelectorAll(".segment-button")) {
      button.classList.toggle("is-active", button.dataset.tab === tab);
    }

    dom.tabEtapes.classList.toggle("is-active", tab === "etapes");
    dom.tabUpdates.classList.toggle("is-active", tab === "updates");
  }

  function flashCurrentTranscript() {
    dom.transcriptCurrent.classList.remove("is-flashing");
    void dom.transcriptCurrent.offsetWidth;
    dom.transcriptCurrent.classList.add("is-flashing");
  }

  function renderRecordingState(audioState = safeRead(() => state.gami?.get_state("audio"), "idle")) {
    state.isRecording = safeRead(() => state.gami?.is_recording(), state.isRecording);
    state.isExtracting = safeRead(() => state.gami?.is_extracting(), state.isExtracting);
    dom.recordButton.classList.toggle("is-recording", state.isRecording);
    dom.recordButton.disabled = !state.isMissionLocked && !state.isRecording;
    setStatus(dom.recordingStatus, "", "is-hidden");

    if (audioState !== "idle" && audioState !== "paused") {
      dom.threadIndicator.textContent = state.threadId ? `#${state.threadId}` : "";
    } else {
      dom.threadIndicator.textContent = "";
    }
  }

  function renderTranscript(shouldFlash = false) {
    dom.transcriptHistory.textContent = state.textHistory;
    dom.transcriptCurrent.textContent = state.textCurrent;
    dom.subtitleLayer.classList.toggle("is-hidden", !state.textHistory && !state.textCurrent);

    if (shouldFlash && state.textCurrent) {
      flashCurrentTranscript();
    }
  }

  function renderMission() {
    const mission = getActiveMission(state);
    const missions = getMissions(state);
    if (!mission) {
      dom.missionCarousel.innerHTML = "";
      dom.missionPickerShell.classList.add("is-awaiting-selection");
      dom.missionCarousel.classList.remove("is-locked");
      dom.missionPickerPrompt.textContent = "Aucune mission n'est disponible pour aujourd'hui.";
      dom.missionPickerPrompt.classList.remove("is-hidden");
      dom.missionLockToggle.classList.add("is-hidden");
      dom.eventsMeta.innerHTML = "";
      dom.eventsTitle.textContent = "Aucune tournée aujourd'hui";
      dom.eventsSubtitle.textContent = "Les missions apparaîtront ici lorsqu'elles existent dans la base de données pour la date du jour.";
      return;
    }

    dom.missionCarousel.innerHTML = missions
      .map((item) => renderMissionCarouselCard(item, item.id === mission.id))
      .join("");
    dom.missionPickerShell.classList.toggle("is-awaiting-selection", !state.isMissionLocked);
    dom.missionCarousel.classList.toggle("is-locked", state.isMissionLocked);
    dom.missionPickerPrompt.textContent = state.isMissionLocked
      ? ""
      : "Sélectionnez votre mission pour démarrer l'enregistrement.";
    dom.missionPickerPrompt.classList.toggle("is-hidden", state.isMissionLocked);
    dom.missionLockToggle.classList.toggle("is-hidden", !state.isMissionLocked);
    dom.eventsMeta.innerHTML = renderMissionHeaderChips(mission);
    dom.eventsTitle.textContent = getMissionTitle(mission);
    dom.eventsSubtitle.textContent = mission.rawInstruction || getMissionSubtitle(mission);
  }

  function renderPendingMissionEvents() {
    const mission = getActiveMission(state);
    const pendingMissionEvents = state.pendingMissionEvents.filter((item) => item.missionId === mission?.id);

    dom.pendingCount.textContent = String(pendingMissionEvents.length);
    dom.pendingCount.style.visibility = pendingMissionEvents.length ? "visible" : "hidden";

    if (!pendingMissionEvents.length) {
      dom.pendingMissionEvents.innerHTML = "";
      return;
    }

    dom.pendingMissionEvents.innerHTML = pendingMissionEvents
      .map((missionEvent) =>
        renderPendingMissionEventCard(
          missionEvent,
          mission,
          state.editingPendingEventId === missionEvent.id,
          getSyncState(missionEvent.id),
        ),
      )
      .join("");
  }

  function renderConfirmedMissionEvents() {
    const mission = getActiveMission(state);
    const timeline = state.confirmedMissionEvents
      .filter((item) => item.missionId === mission?.id)
      .sort((left, right) => {
        const leftTime = new Date(left.confirmedAt || left.timestamp || 0).getTime();
        const rightTime = new Date(right.confirmedAt || right.timestamp || 0).getTime();
        return rightTime - leftTime;
      });

    if (!timeline.length) {
      dom.confirmedMissionEvents.innerHTML = renderConfirmedMissionEventsEmptyState();
      return;
    }

    dom.confirmedMissionEvents.innerHTML = timeline
      .map((missionEvent) =>
        renderTimelineEvent(
          missionEvent,
          mission,
          state.editingConfirmedEventId === missionEvent.id,
          getSyncState(missionEvent.id),
        ),
      )
      .join("");
  }

  function renderMissionStops() {
    const mission = getActiveMission(state);
    const missionStops = getMissionStops(mission);
    dom.missionStopsList.innerHTML = missionStops
      .map((missionStop, index) =>
        renderMissionStopItem(missionStop, state.selectedMissionStopId, {
          index,
          total: missionStops.length,
        }),
      )
      .join("");
  }

  function render() {
    renderMission();
    renderRecordingState();
    renderTranscript();
    renderPendingMissionEvents();
    renderMissionStops();
    renderConfirmedMissionEvents();
    setScreen(state.activeScreen);
    setTab(state.activeTab);
  }

  function syncMissionCarousel() {
    const activeCard = dom.missionCarousel.querySelector(".mission-carousel-card.is-active");
    activeCard?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }

  return {
    setScreen,
    setTab,
    render,
    renderConfirmedMissionEvents,
    renderPendingMissionEvents,
    renderRecordingState,
    renderTranscript,
    syncMissionCarousel,
  };
}
