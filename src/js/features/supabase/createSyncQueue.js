import { loadSyncOutbox, persistSyncOutbox } from "../../shared/storage.js";

const RETRY_DELAY_MS = 30000;

// Outbox côté client : chaque écriture Supabase (upsert/suppression d'événement)
// passe par cette file persistée en localStorage. Une entrée n'est retirée qu'après
// un succès distant, ce qui garantit un retry au redémarrage, au retour du réseau
// et à intervalle régulier. Les upserts sont idempotents par id côté RPC.
export function createSyncQueue({ remoteSync, onChange }) {
  let entries = loadSyncOutbox();
  let retryTimer = null;
  let isFlushing = false;

  function persist() {
    persistSyncOutbox(entries);
  }

  function notify() {
    onChange?.();
  }

  function getSyncState(eventId) {
    const entry = entries.find((item) => item.eventId === eventId);
    if (!entry) return null;
    return entry.attempts > 0 ? "failed" : "queued";
  }

  function getPendingCount() {
    return entries.length;
  }

  function scheduleRetry() {
    if (retryTimer || !entries.length) return;

    retryTimer = setTimeout(() => {
      retryTimer = null;
      void flush();
    }, RETRY_DELAY_MS);
  }

  function upsertEntry(entry) {
    entries = entries.filter((item) => item.eventId !== entry.eventId);
    entries.push(entry);
    persist();
    notify();
    void flush();
  }

  function pushUpsert(missionEvent) {
    upsertEntry({
      eventId: missionEvent.id,
      operation: "upsert",
      payload: missionEvent,
      attempts: 0,
      queuedAt: new Date().toISOString(),
    });
  }

  function pushDelete(eventId) {
    upsertEntry({
      eventId,
      operation: "delete",
      payload: null,
      attempts: 0,
      queuedAt: new Date().toISOString(),
    });
  }

  async function processEntry(entry) {
    if (entry.operation === "delete") {
      await remoteSync.deleteConfirmedMissionEvent(entry.eventId);
      return;
    }

    await remoteSync.syncMissionEvent(entry.payload);
  }

  async function flush() {
    if (isFlushing || !remoteSync?.isEnabled || !entries.length) return;
    isFlushing = true;

    let didChange = false;

    try {
      for (const entry of [...entries]) {
        try {
          await processEntry(entry);
          entries = entries.filter((item) => item !== entry);
          didChange = true;
        } catch (error) {
          console.error(`[supabase] sync ${entry.operation} ${entry.eventId}`, error);
          entry.attempts += 1;
          didChange = true;
        }
      }
    } finally {
      isFlushing = false;
      if (didChange) {
        persist();
        notify();
      }
      scheduleRetry();
    }
  }

  window.addEventListener("online", () => {
    void flush();
  });

  return {
    flush,
    getPendingCount,
    getSyncState,
    pushDelete,
    pushUpsert,
  };
}
