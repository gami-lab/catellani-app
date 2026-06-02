import { getSelectedContext } from "./missionSelectors.js";
import { createClientId, normalizeText } from "../../shared/utils.js";

export const EVENT_TYPES = [
  "departure",
  "arrival_site",
  "loading_start",
  "loading_done",
  "delivery",
  "signature",
  "incident",
  "note",
  "photo",
];

const INTENT_TYPES = ["note", "step_completion"];
const ACTION_TYPES = ["none", "complete"];
const TARGET_SCOPES = ["none", "current_step"];
const NEXT_STEP_COMPLETION_PATTERNS = [
  /passer [àa] la prochaine [ée]tape/,
  /passer [àa] l['’]?[ée]tape suivante/,
  /prochaine [ée]tape/,
  /[ée]tape suivante/,
  /on peut passer/,
  /[ée]tape termin[ée]e/,
  /c['’]est bon/,
];

function normalizePortalValue(value) {
  const normalized = normalizeText(value);
  if (!normalized) return "";

  const lowered = normalized.toLowerCase();
  return lowered === "null" || lowered === "undefined" ? "" : normalized;
}

function normalizeEnum(value, allowedValues, fallback = "") {
  const normalized = normalizePortalValue(value).toLowerCase();
  if (!normalized) return fallback;
  return allowedValues.includes(normalized) ? normalized : fallback;
}

function normalizeConfirmation(value) {
  const normalized = normalizePortalValue(value).toLowerCase();
  if (!normalized) return "unknown";
  if (["yes", "oui", "true"].includes(normalized)) return "yes";
  if (["no", "non", "false"].includes(normalized)) return "no";
  return "unknown";
}

export function normalizeExtractedStructuredData(raw) {
  const source = raw && typeof raw === "object" ? raw : {};

  return {
    title: normalizePortalValue(source.title),
    notes: normalizePortalValue(source.notes),
    responsible: normalizePortalValue(source.responsible),
    priority: normalizePortalValue(source.priority),
    deadline: normalizePortalValue(source.deadline),
    trade: normalizePortalValue(source.trade),
    status: normalizePortalValue(source.status),
    category: normalizePortalValue(source.category),
  };
}

export function normalizePortalAction(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const rawIntentType = normalizeEnum(source.intent_type, INTENT_TYPES, "");
  const rawActionType = normalizeEnum(source.action_type, ACTION_TYPES, "");
  const targetStepTitle = normalizePortalValue(source.target_step_title);
  const targetStepReference = normalizePortalValue(source.target_step_reference);
  const confirmation = normalizeConfirmation(source.confirmation);
  const hasTarget = Boolean(targetStepTitle || targetStepReference);
  const hasExplicitActionSignals = hasTarget || confirmation !== "unknown";
  const shouldHonorRawIntent = rawIntentType && (rawActionType || hasExplicitActionSignals || rawIntentType === "note");
  const actionType = normalizeEnum(rawActionType || (rawIntentType === "step_completion" ? "complete" : "none"), ACTION_TYPES, "none");
  const inferredIntentType = actionType === "complete" ? "step_completion" : "note";
  const targetScope =
    normalizeEnum(source.target_scope, TARGET_SCOPES, "") || (actionType === "complete" ? "current_step" : "none");

  return {
    intentType: shouldHonorRawIntent ? rawIntentType : inferredIntentType,
    actionType,
    targetScope,
    targetStepId: "",
    targetStepTitle,
    targetStepReference,
    confirmation,
    updatedStep: {},
    newStep: {
      insertMode: "none",
      insertIndex: 0,
    },
    missionEdit: {
      field: "",
      value: "",
    },
  };
}

export function hasPortalAction(portalAction) {
  if (!portalAction) return false;

  return (
    portalAction.actionType !== "none" ||
    portalAction.intentType !== "note" ||
    portalAction.targetScope !== "none" ||
    portalAction.confirmation !== "unknown"
  );
}

function hasNextStepCompletionCue(...values) {
  const haystack = normalizePortalValue(values.filter(Boolean).join(" ")).toLowerCase();
  if (!haystack) return false;
  return NEXT_STEP_COMPLETION_PATTERNS.some((pattern) => pattern.test(haystack));
}

function coercePortalActionFromTranscript(portalAction, structuredData, voiceTranscript) {
  if (!portalAction) return portalAction;
  if (portalAction.actionType !== "none") return portalAction;
  if (portalAction.intentType !== "note") return portalAction;
  if (portalAction.targetScope !== "none") return portalAction;
  if (portalAction.confirmation === "no") return portalAction;
  if (!hasNextStepCompletionCue(voiceTranscript, structuredData?.title, structuredData?.notes)) return portalAction;

  return {
    ...portalAction,
    intentType: "step_completion",
    actionType: "complete",
    targetScope: "current_step",
    targetStepReference: portalAction.targetStepReference || "étape courante",
  };
}

function buildActionTitle(portalAction) {
  const target = portalAction.targetStepTitle || portalAction.targetStepReference || "étape courante";
  return portalAction.actionType === "complete" ? `Valider ${target}` : "";
}

function buildActionNotes(portalAction, voiceTranscript) {
  if (portalAction.actionType === "complete") {
    return voiceTranscript || [portalAction.targetStepTitle, portalAction.targetStepReference].filter(Boolean).join(" · ");
  }

  return voiceTranscript;
}

export function buildFingerprint(event) {
  const structuredData = event.structuredData || {};
  const action = event.actionPayload || {};

  return [
    event.title,
    event.notes,
    event.eventType,
    event.missionStopId,
    structuredData.responsible,
    structuredData.priority,
    structuredData.deadline,
    structuredData.trade,
    structuredData.status,
    action.intentType,
    action.actionType,
    action.targetScope,
    action.targetStepTitle,
    action.targetStepReference,
    action.confirmation,
  ]
    .join("|")
    .toLowerCase();
}

function inferEventType(structuredData, voiceTranscript) {
  const haystack = normalizePortalValue([structuredData.title, structuredData.notes, voiceTranscript].filter(Boolean).join(" ")).toLowerCase();

  if (/(incident|probleme|probl[eè]me|bloqu|route coup[eé]e|attends? les instructions)/.test(haystack)) {
    return "incident";
  }

  if (/(bon sign|signature)/.test(haystack)) {
    return "signature";
  }

  if (/(livr|bon sign|depose|d[ée]charg)/.test(haystack)) {
    return "delivery";
  }

  if (/(chargement termin[eé]|charg[eé]|on part|direction)/.test(haystack)) {
    return "loading_done";
  }

  if (/(charg|charge)/.test(haystack)) {
    return "loading_start";
  }

  if (/(arriv|chez)/.test(haystack)) {
    return "arrival_site";
  }

  if (/(d[eé]part|en route)/.test(haystack)) {
    return "departure";
  }

  if (/(photo|bon de livraison)/.test(haystack)) {
    return "photo";
  }

  return "note";
}

function inferIsBillable(eventType, structuredData, voiceTranscript) {
  if (eventType === "delivery" || eventType === "signature") return true;

  const haystack = normalizePortalValue([structuredData.notes, voiceTranscript].filter(Boolean).join(" ")).toLowerCase();
  return /(tonne|m3|m[èe]tre|palette|bon sign|quantit)/.test(haystack);
}

export function buildCandidateMissionEvent(state, { finalOnly = false } = {}) {
  const structuredData = normalizeExtractedStructuredData(state.structCurrent);
  const voiceTranscript = normalizePortalValue([state.textHistory, state.textCurrent].filter(Boolean).join(" "));
  const portalAction = coercePortalActionFromTranscript(normalizePortalAction(state.structCurrent), structuredData, voiceTranscript);
  const extractionSettled = !state.isRecording;
  const context = getSelectedContext(state);
  const mission = context.mission;

  if (finalOnly && !extractionSettled) return null;
  if (!mission) return null;

  const hasStructuredFields = Object.values(structuredData).some(Boolean);
  const hasAction = hasPortalAction(portalAction);
  const hasTranscript = Boolean(voiceTranscript);

  if (!hasStructuredFields && !hasAction && !hasTranscript) return null;

  const actionTitle = buildActionTitle(portalAction);
  const actionNotes = buildActionNotes(portalAction, voiceTranscript);
  const shouldPreferActionText = portalAction.intentType !== "note" || portalAction.actionType !== "none";
  const title = shouldPreferActionText
    ? actionTitle || structuredData.title || "Message vocal"
    : structuredData.title || actionTitle || "Message vocal";
  const notes = shouldPreferActionText ? structuredData.notes || actionNotes : structuredData.notes || actionNotes;

  if (!title && !notes) return null;

  const eventType = inferEventType({ ...structuredData, title, notes }, voiceTranscript);
  const isBillable = inferIsBillable(eventType, structuredData, voiceTranscript);
  const missionEvent = {
    id: createClientId(),
    threadId: state.threadId,
    timestamp: new Date().toISOString(),
    source: "voice",
    missionId: mission.id,
    missionStopId: context.missionStop?.id || null,
    eventType,
    title,
    notes,
    voiceTranscript,
    isBillable,
    actionPayload: portalAction,
    structuredData: {
      ...structuredData,
      authorRole: "driver",
    },
  };
  const fingerprint = buildFingerprint(missionEvent);

  if (!fingerprint.replace(/\|/g, "")) return null;

  return {
    ...missionEvent,
    fingerprint,
  };
}
