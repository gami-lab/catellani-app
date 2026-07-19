import { findMissionStop, getMissionStopOptions, getMissionTitle } from "../../features/mission/missionSelectors.js";
import { EVENT_TYPES } from "../../features/mission/missionEventModel.js";
import { escapeHtml, formatTime } from "../../shared/utils.js";

function formatEventType(value, category = "") {
  if (category === "route_change") return "changement de route";

  const labels = {
    departure: "départ",
    arrival_site: "arrivée",
    loading_start: "chargement",
    loading_done: "chargement terminé",
    delivery: "livraison",
    signature: "bon signé",
    incident: "incident",
    note: "note",
    photo: "photo",
  };

  return labels[value] || value.replace(/_/g, " ");
}

function isActiveMissionStopStatus(value) {
  return ["en_route", "arrived", "loading", "delivering", "incident"].includes(value);
}

export function renderMissionCarouselCard(mission, isActive) {
  const topChips = renderMissionHeaderChips(mission);

  return `
    <article class="mission-carousel-card${isActive ? " is-active" : ""}" data-action="select-mission" data-mission-id="${mission.id}">
      <div class="mission-carousel-card-top">${topChips}</div>
      <p class="mission-carousel-raw">${escapeHtml(mission.rawInstruction || getMissionTitle(mission))}</p>
    </article>
  `;
}

export function renderMissionHeaderChips(mission) {
  return [
    { value: mission.driverName || "Chauffeur", strong: true },
    { value: mission.trailerCode, strong: false },
    { value: mission.truckCode, strong: false },
    { value: mission.licensePlate, strong: false },
  ]
    .filter((item) => item.value)
    .map((item) => `<span class="task-chip${item.strong ? " task-chip-strong" : ""}">${escapeHtml(item.value)}</span>`)
    .join("");
}

function renderSyncChip(syncState) {
  if (syncState === "queued") {
    return `<span class="task-chip sync-chip-queued">Sync en attente</span>`;
  }

  if (syncState === "failed") {
    return `<span class="task-chip sync-chip-failed">Sync en échec — nouvel essai automatique</span>`;
  }

  return "";
}

export function renderPendingMissionEventCard(missionEvent, mission, isEditing, syncState = null) {
  return `
    <article class="task-card" data-event-id="${missionEvent.id}">
      <h3>${escapeHtml(missionEvent.title || "Événement vocal")}</h3>
      <p>${escapeHtml(missionEvent.notes || "Événement mission structuré détecté par Gamilab.")}</p>
      ${renderSyncChip(syncState)}
      ${isEditing ? renderPendingEventEditor(missionEvent, mission) : ""}
      <div class="task-actions">
        <button class="approve-button" type="button" data-action="confirm" data-event-id="${missionEvent.id}">Valider</button>
        ${!isEditing ? `<button class="skip-button" type="button" data-action="edit" data-event-id="${missionEvent.id}">Modifier</button>` : ""}
        <button class="skip-button" type="button" data-action="skip" data-event-id="${missionEvent.id}">Ignorer</button>
      </div>
    </article>
  `;
}

function renderPendingEventEditor(missionEvent, mission) {
  const missionStopOptions = renderMissionStopOptions(mission, missionEvent.missionStopId);
  const eventTypeOptions = renderEventTypeOptions(missionEvent.eventType);

  return `
    <div class="pending-editor">
      <label class="field-label">
        <span>Titre</span>
        <input class="field-input" type="text" data-field="title" data-event-id="${missionEvent.id}" value="${escapeHtml(missionEvent.title || "")}" />
      </label>
      <label class="field-label">
        <span>Type d'événement</span>
        <select class="field-input" data-field="eventType" data-event-id="${missionEvent.id}">${eventTypeOptions}</select>
      </label>
      <label class="field-label">
        <span>Mission stop cible</span>
        <select class="field-input" data-field="missionStopId" data-event-id="${missionEvent.id}">${missionStopOptions}</select>
      </label>
      <label class="field-label">
        <span>Notes</span>
        <textarea class="field-input field-input-area" data-field="notes" data-event-id="${missionEvent.id}">${escapeHtml(missionEvent.notes || "")}</textarea>
      </label>
      <label class="field-toggle">
        <input type="checkbox" data-field="isBillable" data-event-id="${missionEvent.id}"${missionEvent.isBillable ? " checked" : ""} />
        <span>Utile pour la facturation et le suivi chantier</span>
      </label>
    </div>
  `;
}

function renderMissionStopOptions(mission, selectedMissionStopId) {
  return getMissionStopOptions(mission)
    .map((option) => {
      const selected = option.missionStopId === selectedMissionStopId ? " selected" : "";
      return `<option value="${option.missionStopId}"${selected}>${escapeHtml(option.label)}</option>`;
    })
    .join("");
}

function renderEventTypeOptions(selectedEventType) {
  return EVENT_TYPES.map((eventType) => {
    const selected = eventType === selectedEventType ? " selected" : "";
    return `<option value="${eventType}"${selected}>${escapeHtml(formatEventType(eventType))}</option>`;
  }).join("");
}

function renderConfirmedEventEditor(missionEvent, mission) {
  const missionStopOptions = renderMissionStopOptions(mission, missionEvent.missionStopId);

  return `
    <div class="pending-editor pending-editor-confirmed">
      <label class="field-label">
        <span>Titre</span>
        <input class="field-input" type="text" data-field="title" data-event-id="${missionEvent.id}" value="${escapeHtml(missionEvent.title || "")}" />
      </label>
      <label class="field-label">
        <span>Étape liée</span>
        <select class="field-input" data-field="missionStopId" data-event-id="${missionEvent.id}">${missionStopOptions}</select>
      </label>
      <label class="field-label">
        <span>Notes</span>
        <textarea class="field-input field-input-area" data-field="notes" data-event-id="${missionEvent.id}">${escapeHtml(missionEvent.notes || "")}</textarea>
      </label>
      <div class="task-actions">
        <button class="approve-button" type="button" data-action="close-confirmed-edit" data-event-id="${missionEvent.id}">Terminer</button>
      </div>
    </div>
  `;
}

export function renderTimelineEvent(missionEvent, mission, isEditing, syncState = null) {
  const structuredData = missionEvent.structuredData || {};
  const missionStop = findMissionStop(mission, missionEvent.missionStopId);
  const stepTitle = missionStop?.title || structuredData.targetStepTitle || missionEvent.actionPayload?.targetStepTitle || "";
  const driverName = missionEvent.authorName || mission?.driverName || "Chauffeur";

  return `
    <article class="approved-item">
      <div class="approved-item-header">
        <div class="approved-item-main">
          <span class="source-label">${escapeHtml(driverName)}</span>
          <h3>${escapeHtml(missionEvent.title || "Événement mission")}</h3>
          ${stepTitle ? `<p class="approved-step-title">${escapeHtml(stepTitle)}</p>` : ""}
        </div>
        <div class="approved-item-actions">
          <button class="icon-button" type="button" data-action="edit-confirmed-event" data-event-id="${missionEvent.id}" aria-label="Modifier">✎</button>
          <button class="delete-button" type="button" data-action="delete-confirmed-event" data-event-id="${missionEvent.id}" aria-label="Supprimer">×</button>
        </div>
      </div>
      <p class="approved-time approved-time-inline">${formatTime(missionEvent.confirmedAt || missionEvent.timestamp)}</p>
      <p>${escapeHtml(missionEvent.notes || "")}</p>
      <div class="task-meta">
        <span class="task-chip task-chip-strong">${escapeHtml(formatEventType(missionEvent.eventType || "note", structuredData.category || ""))}</span>
        ${renderSyncChip(syncState)}
      </div>
      ${isEditing ? renderConfirmedEventEditor(missionEvent, mission) : ""}
    </article>
  `;
}

export function renderConfirmedMissionEventsEmptyState() {
  return `<div class="empty-state">Aucune mise à jour n'a encore été validée pour cette mission.</div>`;
}

export function renderMissionStopItem(missionStop, selectedMissionStopId, { index = 0, total = 1 } = {}) {
  const isSelected = selectedMissionStopId === missionStop.id;
  const isDone = missionStop.status === "done";
  const isActive = isActiveMissionStopStatus(missionStop.status);
  const detailText = missionStop.specialInstructions || missionStop.rawText || "";
  const stepClasses = [
    "roadmap-step",
    isSelected ? "is-selected" : "",
    isDone ? "is-done" : "",
    isActive ? "is-active-step" : "",
    index === 0 ? "is-first" : "",
    index === total - 1 ? "is-last" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return `
    <article class="${stepClasses}" data-action="select-mission-stop" data-mission-stop-id="${missionStop.id}">
      <div class="roadmap-step-rail" aria-hidden="true">
        <span class="roadmap-step-line"></span>
        <span class="roadmap-step-node"></span>
      </div>
      <div class="roadmap-step-body">
        <div class="roadmap-step-content">
          <h3 class="roadmap-step-title">${escapeHtml(missionStop.title)}</h3>
          ${detailText ? `<p class="roadmap-step-note">${escapeHtml(detailText)}</p>` : ""}
          ${
            isSelected && !isDone
              ? `
                <div class="roadmap-step-actions">
                  <button
                    class="roadmap-check-button"
                    type="button"
                    data-action="complete-mission-stop"
                    data-mission-stop-id="${missionStop.id}"
                  >
                    Valider cette étape
                  </button>
                </div>
              `
              : ""
          }
        </div>
      </div>
    </article>
  `;
}
