import { STORAGE_KEYS } from "../app/config.js";

function normalizeStoredMissionEvent(item) {
  if (!item || typeof item !== "object" || !item.eventType) return null;

  return {
    ...item,
    structuredData: item.structuredData || {},
    isRead: Boolean(item.isRead),
    isBillable: Boolean(item.isBillable),
  };
}

function loadMissionEvents(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(normalizeStoredMissionEvent).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function loadConfirmedMissionEvents() {
  return loadMissionEvents(STORAGE_KEYS.confirmedMissionEvents);
}

export function persistConfirmedMissionEvents(events) {
  localStorage.setItem(STORAGE_KEYS.confirmedMissionEvents, JSON.stringify(events));
}

export function loadPendingMissionEvents() {
  return loadMissionEvents(STORAGE_KEYS.pendingMissionEvents);
}

export function persistPendingMissionEvents(events) {
  localStorage.setItem(STORAGE_KEYS.pendingMissionEvents, JSON.stringify(events));
}

export function loadSyncOutbox() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.syncOutbox);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item === "object" && item.eventId) : [];
  } catch {
    return [];
  }
}

export function persistSyncOutbox(entries) {
  localStorage.setItem(STORAGE_KEYS.syncOutbox, JSON.stringify(entries));
}
