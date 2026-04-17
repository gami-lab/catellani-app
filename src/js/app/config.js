export const STORAGE_KEYS = {
  confirmedMissionEvents: "catellani-app:confirmed-mission-events",
};

export const DEFAULT_PORTAL = {
  portal_id: 56,
  token:
    "SFMyNTY.g2gDdAAAAAF3CXBvcnRhbF9pZGE4bgYA9TkpnJ0BYgABUYA.C2rTOf4DcEO3vJpWTuHg7vA5jLkuqv7ZKSbCXiMDwr8",
};

export const APP_CONFIG = {
  portal:
    window.GAMILAB_DEBUG_CONFIG?.catellaniApp?.portal ||
    window.GAMILAB_DEBUG_CONFIG?.portal ||
    DEFAULT_PORTAL,
  supabase: (() => {
    const scoped =
      window.GAMILAB_DEBUG_CONFIG?.catellaniApp?.supabase ||
      window.GAMILAB_DEBUG_CONFIG?.supabase ||
      {};
    const projectId = scoped.projectId || window.GAMILAB_DEBUG_CONFIG?.supabaseProjectId || "";
    const publishableKey = scoped.publishableKey || window.GAMILAB_DEBUG_CONFIG?.supabasePublishableKey || "";
    const url = scoped.url || (projectId ? `https://${projectId}.supabase.co` : "");

    return {
      projectId,
      publishableKey,
      url,
    };
  })(),
};

export const SWIPE_THRESHOLD = 56;
