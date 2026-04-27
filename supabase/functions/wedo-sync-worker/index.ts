import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type WedoSyncJob = {
  id: string;
  operation: "upsert_mission" | "complete_step" | "delete_event";
  mission_id: string | null;
  mission_step_id: string | null;
  mission_event_id: string | null;
  payload: Record<string, unknown> | null;
};

type MissionRow = {
  id: string;
  title: string | null;
  subtitle: string | null;
  summary: string | null;
  raw_instruction: string | null;
  service_date: string | null;
  status: string;
  reference_code: string | null;
  driver_name_snapshot: string | null;
  truck_code_snapshot: string | null;
  trailer_code_snapshot: string | null;
  license_plate_snapshot: string | null;
  wedo_task_id: string | null;
};

type MissionStepRow = {
  id: string;
  mission_id: string;
  stop_order: number;
  title: string;
  status: string;
  special_instructions: string | null;
  site_from_label: string | null;
  site_to_label: string | null;
  planned_quantity_label: string | null;
  order_number: string | null;
  wedo_subtask_id: string | null;
};

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const wedoApiToken = Deno.env.get("WEDO_API_TOKEN") ?? "";

const wedoApiBaseUrl = (Deno.env.get("WEDO_API_BASE_URL") ?? "https://api.wedo.app").replace(/\/+$/, "");
const wedoTasksEndpoint = Deno.env.get("WEDO_TASKS_ENDPOINT") ?? "/tasks";
const wedoSubtasksEndpointTemplate = Deno.env.get("WEDO_SUBTASKS_ENDPOINT_TEMPLATE") ?? "/tasks/{taskId}/subtasks";
const wedoAuthHeader = Deno.env.get("WEDO_AUTH_HEADER") ?? "Authorization";
const wedoAuthScheme = Deno.env.get("WEDO_AUTH_SCHEME") ?? "Bearer";

if (!supabaseUrl || !supabaseServiceRoleKey) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
}

const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const jsonHeaders: HeadersInit = { "Content-Type": "application/json" };

function buildWedoHeaders(): HeadersInit {
  if (!wedoApiToken) return jsonHeaders;
  return {
    ...jsonHeaders,
    [wedoAuthHeader]: wedoAuthScheme ? `${wedoAuthScheme} ${wedoApiToken}` : wedoApiToken,
  };
}

function endpoint(path: string) {
  return `${wedoApiBaseUrl}${path.startsWith("/") ? path : `/${path}`}`;
}

async function wedoRequest(path: string, init: RequestInit): Promise<unknown> {
  const response = await fetch(endpoint(path), {
    ...init,
    headers: buildWedoHeaders(),
  });

  const text = await response.text();
  const data = text ? safeJsonParse(text) : null;

  if (!response.ok) {
    throw new Error(`WEDO ${response.status} ${response.statusText}: ${text || "<empty>"}`);
  }

  return data;
}

function safeJsonParse(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return { raw: value };
  }
}

function extractId(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const source = payload as Record<string, unknown>;
  const direct = source.id;
  if (typeof direct === "string" && direct) return direct;
  if (typeof direct === "number") return String(direct);
  const nestedTask = source.task as Record<string, unknown> | undefined;
  if (nestedTask?.id != null) return String(nestedTask.id);
  const nestedData = source.data as Record<string, unknown> | undefined;
  if (nestedData?.id != null) return String(nestedData.id);
  return null;
}

function missionPayload(mission: MissionRow) {
  const vehicleLabel = [mission.truck_code_snapshot, mission.trailer_code_snapshot, mission.license_plate_snapshot]
    .filter(Boolean)
    .join(" / ");

  return {
    title: mission.title || mission.reference_code || `Mission ${mission.id.slice(0, 8)}`,
    description: mission.summary || mission.raw_instruction || "",
    external_id: mission.id,
    metadata: {
      mission_id: mission.id,
      service_date: mission.service_date,
      mission_status: mission.status,
      driver_label: mission.driver_name_snapshot,
      vehicle_label: vehicleLabel,
      source_system: "catellani_app",
    },
  };
}

function subtaskPayload(step: MissionStepRow) {
  return {
    title: step.title,
    description: step.special_instructions || "",
    external_id: step.id,
    completed: step.status === "done",
    position: step.stop_order,
    metadata: {
      mission_step_id: step.id,
      stop_order: step.stop_order,
      status: step.status,
      site_from: step.site_from_label,
      site_to: step.site_to_label,
      quantity: step.planned_quantity_label,
      order_number: step.order_number,
    },
  };
}

async function loadMission(missionId: string): Promise<MissionRow> {
  const { data, error } = await supabase
    .from("missions")
    .select(
      "id,title,subtitle,summary,raw_instruction,service_date,status,reference_code,driver_name_snapshot,truck_code_snapshot,trailer_code_snapshot,license_plate_snapshot,wedo_task_id",
    )
    .eq("id", missionId)
    .single();
  if (error) throw error;
  return data as MissionRow;
}

async function loadMissionSteps(missionId: string): Promise<MissionStepRow[]> {
  const { data, error } = await supabase
    .from("mission_steps")
    .select(
      "id,mission_id,stop_order,title,status,special_instructions,site_from_label,site_to_label,planned_quantity_label,order_number,wedo_subtask_id",
    )
    .eq("mission_id", missionId)
    .is("deleted_at", null)
    .order("stop_order", { ascending: true });
  if (error) throw error;
  return (data || []) as MissionStepRow[];
}

async function updateMissionStepWedoSubtask(stepId: string, wedoSubtaskId: string) {
  const { error } = await supabase
    .from("mission_steps")
    .update({
      wedo_subtask_id: wedoSubtaskId,
      wedo_sync_status: "synced",
      wedo_last_sync_at: new Date().toISOString(),
      wedo_sync_error: null,
    })
    .eq("id", stepId);
  if (error) throw error;
}

async function markJob(
  job: WedoSyncJob,
  status: "done" | "failed",
  values?: { wedoTaskId?: string | null; wedoSubtaskId?: string | null; wedoEventRef?: string | null; error?: string | null },
) {
  const { error } = await supabase.rpc("catellani_app_mark_wedo_job_result", {
    p_job_id: job.id,
    p_status: status,
    p_wedo_task_id: values?.wedoTaskId ?? null,
    p_wedo_subtask_id: values?.wedoSubtaskId ?? null,
    p_wedo_event_ref: values?.wedoEventRef ?? null,
    p_error: values?.error ?? null,
  });
  if (error) throw error;
}

async function upsertMissionTask(job: WedoSyncJob): Promise<void> {
  if (!job.mission_id) throw new Error("mission_id missing on upsert_mission job");

  const mission = await loadMission(job.mission_id);
  const payload = missionPayload(mission);

  let taskId = mission.wedo_task_id;

  if (taskId) {
    await wedoRequest(`${wedoTasksEndpoint}/${encodeURIComponent(taskId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  } else {
    const created = await wedoRequest(wedoTasksEndpoint, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    taskId = extractId(created);
  }

  if (!taskId) throw new Error("WEDO task id missing after upsert_mission");

  const steps = await loadMissionSteps(mission.id);
  for (const step of steps) {
    const stepPayload = subtaskPayload(step);
    let subtaskId = step.wedo_subtask_id;

    if (subtaskId) {
      await wedoRequest(`${wedoTasksEndpoint}/${encodeURIComponent(taskId)}/subtasks/${encodeURIComponent(subtaskId)}`, {
        method: "PATCH",
        body: JSON.stringify(stepPayload),
      });
    } else {
      const subtasksPath = wedoSubtasksEndpointTemplate.replace("{taskId}", encodeURIComponent(taskId));
      const created = await wedoRequest(subtasksPath, {
        method: "POST",
        body: JSON.stringify(stepPayload),
      });
      subtaskId = extractId(created);
    }

    if (subtaskId) {
      await updateMissionStepWedoSubtask(step.id, subtaskId);
    }
  }

  await markJob(job, "done", { wedoTaskId: taskId });
}

async function syncCompletedStep(job: WedoSyncJob): Promise<void> {
  if (!job.mission_step_id) throw new Error("mission_step_id missing on complete_step job");

  const { data: stepRaw, error: stepError } = await supabase
    .from("mission_steps")
    .select(
      "id,mission_id,stop_order,title,status,special_instructions,site_from_label,site_to_label,planned_quantity_label,order_number,wedo_subtask_id",
    )
    .eq("id", job.mission_step_id)
    .single();
  if (stepError) throw stepError;
  const step = stepRaw as MissionStepRow;

  const mission = await loadMission(step.mission_id);
  let taskId = mission.wedo_task_id;
  if (!taskId) {
    const created = await wedoRequest(wedoTasksEndpoint, {
      method: "POST",
      body: JSON.stringify(missionPayload(mission)),
    });
    taskId = extractId(created);
  }
  if (!taskId) throw new Error("WEDO task id missing while syncing completed step");

  const payload = subtaskPayload(step);
  let subtaskId = step.wedo_subtask_id;

  if (subtaskId) {
    await wedoRequest(`${wedoTasksEndpoint}/${encodeURIComponent(taskId)}/subtasks/${encodeURIComponent(subtaskId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  } else {
    const subtasksPath = wedoSubtasksEndpointTemplate.replace("{taskId}", encodeURIComponent(taskId));
    const created = await wedoRequest(subtasksPath, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    subtaskId = extractId(created);
  }

  await markJob(job, "done", {
    wedoTaskId: taskId,
    wedoSubtaskId: subtaskId,
  });
}

async function processJob(job: WedoSyncJob): Promise<void> {
  if (!wedoApiToken) throw new Error("WEDO_API_TOKEN is not configured");

  if (job.operation === "upsert_mission") {
    await upsertMissionTask(job);
    return;
  }

  if (job.operation === "complete_step") {
    await syncCompletedStep(job);
    return;
  }

  if (job.operation === "delete_event") {
    await markJob(job, "done");
    return;
  }

  throw new Error(`Unsupported operation: ${job.operation}`);
}

async function claimJobs(limit: number): Promise<WedoSyncJob[]> {
  const { data, error } = await supabase.rpc("catellani_app_claim_wedo_jobs", {
    p_limit: limit,
  });
  if (error) throw error;
  return (data || []) as WedoSyncJob[];
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: jsonHeaders });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const limit = Math.min(Math.max(Number(body?.limit || 20), 1), 100);

    const jobs = await claimJobs(limit);
    const results: Array<{ id: string; operation: string; status: string; error?: string }> = [];

    for (const job of jobs) {
      try {
        await processJob(job);
        results.push({ id: job.id, operation: job.operation, status: "done" });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await markJob(job, "failed", { error: message });
        results.push({ id: job.id, operation: job.operation, status: "failed", error: message });
      }
    }

    return new Response(
      JSON.stringify({
        claimed: jobs.length,
        processed: results.length,
        results,
      }),
      { status: 200, headers: jsonHeaders },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return new Response(JSON.stringify({ error: message }), { status: 500, headers: jsonHeaders });
  }
});
