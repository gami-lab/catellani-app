import { normalizeText, safeRead, setStatus } from "../../shared/utils.js";

export function waitForGami(timeoutMs = 10000) {
  if (window.__gamiInstance) {
    window.Gami = window.__gamiInstance;
    return Promise.resolve(window.__gamiInstance);
  }

  if (window.Gami) {
    return Promise.resolve(window.Gami);
  }

  if (window.__gamiReady) {
    return Promise.race([
      window.__gamiReady.then((instance) => {
        if (instance) {
          window.Gami = instance;
        }

        return instance;
      }),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error("Le SDK Gamilab ne s'est pas chargé dans les 10 secondes")), timeoutMs);
      }),
    ]);
  }

  return Promise.reject(new Error("Le SDK Gamilab est indisponible"));
}

export function createGamiController({ state, dom, renderer }) {
  function clearListeners() {
    if (!state.gami) return;

    for (const ref of state.listeners) {
      try {
        state.gami.off(ref);
      } catch {}
    }

    state.listeners = [];
  }

  function attachListeners(gami) {
    clearListeners();

    const listeners = [
      [
        "audio",
        (payload) => {
          state.isRecording = safeRead(() => gami.is_recording(), state.isRecording);
          state.isExtracting = safeRead(() => gami.is_extracting(), state.isExtracting);
          renderer.renderRecordingState(payload);
        },
      ],
      [
        "text_history",
        (payload) => {
          state.textHistory = normalizeText(payload);
          renderer.renderTranscript();
        },
      ],
      [
        "text_current",
        (payload) => {
          state.textCurrent = normalizeText(payload);
          renderer.renderTranscript(true);
        },
      ],
      [
        "struct_current",
        (payload) => {
          state.structCurrent = payload || {};
        },
      ],
      [
        "extraction_status",
        (payload) => {
          state.extractionStatus = normalizeText(payload);
          state.isExtracting = safeRead(() => gami.is_extracting(), state.isExtracting);
          renderer.renderRecordingState();
        },
      ],
      [
        "error",
        (payload) => {
          const message = payload instanceof Error ? payload.message : normalizeText(payload) || "Erreur SDK";
          setStatus(dom.sdkStatus, message, "is-error");
        },
      ],
    ];

    for (const [eventName, handler] of listeners) {
      const ref = gami.on(eventName, handler);
      state.listeners.push(ref);
    }
  }

  async function bootSdk() {
    setStatus(dom.sdkStatus, "Chargement du SDK");
    const gami = await waitForGami();
    state.gami = gami;
    attachListeners(gami);
    setStatus(dom.sdkStatus, "", "is-hidden");
    renderer.renderRecordingState();
    return gami;
  }

  return {
    bootSdk,
    clearListeners,
  };
}
