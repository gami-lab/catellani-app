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

export function loadConfirmedMissionEvents() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.confirmedMissionEvents);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(normalizeStoredMissionEvent).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function persistConfirmedMissionEvents(events) {
  localStorage.setItem(STORAGE_KEYS.confirmedMissionEvents, JSON.stringify(events));
}
