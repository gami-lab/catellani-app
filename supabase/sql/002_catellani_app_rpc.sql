create or replace function public.catellani_app_load_state(p_service_date date default current_date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  missions_payload jsonb := '[]'::jsonb;
  confirmed_events_payload jsonb := '[]'::jsonb;
begin
  select coalesce(jsonb_agg(mission_item order by planned_start_sort nulls last, created_at_sort), '[]'::jsonb)
  into missions_payload
  from (
    select
      jsonb_build_object(
        'id', m.id::text,
        'wedoTaskId', coalesce(m.wedo_task_id, ''),
        'wedoSyncStatus', coalesce(m.wedo_sync_status, 'not_synced'),
        'wedoLastSyncAt', m.wedo_last_sync_at,
        'wedoSyncError', coalesce(m.wedo_sync_error, ''),
        'rawInstruction', coalesce(m.raw_instruction, ''),
        'driverName', coalesce(m.driver_name_snapshot, driver.display_name, ''),
        'trailerCode', coalesce(m.trailer_code_snapshot, vehicle.trailer_code, ''),
        'truckCode', coalesce(m.truck_code_snapshot, vehicle.truck_code, ''),
        'licensePlate', coalesce(m.license_plate_snapshot, vehicle.license_plate, ''),
        'structuredMission', jsonb_build_object(
          'title', coalesce(m.title, ''),
          'subtitle', coalesce(m.subtitle, ''),
          'summary', coalesce(m.summary, ''),
          'clientName', coalesce(client.display_name, m.client_name, ''),
          'startTime', coalesce(to_char(m.planned_start_time, 'HH24:MI'), ''),
          'departure', coalesce(m.departure, departure_place.label, ''),
          'destination', coalesce(m.destination, destination_place.label, ''),
          'loadDescription', coalesce(m.load_description, ''),
          'referenceCode', coalesce(m.reference_code, ''),
          'steps', coalesce(step_payload.steps, '[]'::jsonb)
        )
      ) as mission_item,
      m.planned_start_time as planned_start_sort,
      m.created_at as created_at_sort
    from public.missions m
    left join public.profiles driver on driver.id = m.driver_id
    left join public.profiles client on client.id = m.client_id
    left join public.vehicles vehicle on vehicle.id = m.vehicle_id
    left join public.places departure_place on departure_place.id = m.departure_place_id
    left join public.places destination_place on destination_place.id = m.destination_place_id
    left join lateral (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', ms.id::text,
            'wedoSubtaskId', coalesce(ms.wedo_subtask_id, ''),
            'wedoSyncStatus', coalesce(ms.wedo_sync_status, 'not_synced'),
            'wedoLastSyncAt', ms.wedo_last_sync_at,
            'wedoSyncError', coalesce(ms.wedo_sync_error, ''),
            'status', ms.status,
            'stopOrder', ms.stop_order,
            'missionId', ms.mission_id::text,
            'title', ms.title,
            'clientName', coalesce(step_client.display_name, ms.client_name, ''),
            'siteFromLabel', coalesce(ms.site_from_label, from_place.label, ''),
            'siteToLabel', coalesce(ms.site_to_label, to_place.label, ''),
            'plannedQuantityLabel', coalesce(ms.planned_quantity_label, ''),
            'orderNumber', coalesce(ms.order_number, ''),
            'progressCurrent', ms.progress_current,
            'progressTotal', ms.progress_total,
            'specialInstructions', coalesce(ms.special_instructions, ''),
            'rawText', coalesce(ms.raw_text, ''),
            'isBillable', coalesce(ms.is_billable, false)
          )
          order by ms.stop_order
        ),
        '[]'::jsonb
      ) as steps
      from public.mission_steps ms
      left join public.profiles step_client on step_client.id = ms.client_id
      left join public.places from_place on from_place.id = ms.from_place_id
      left join public.places to_place on to_place.id = ms.to_place_id
      where ms.mission_id = m.id
        and ms.deleted_at is null
    ) as step_payload on true
    where m.service_date = p_service_date
  ) as missions_source;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', e.id::text,
        'threadId', coalesce(e.thread_id, ''),
        'timestamp', e.created_at,
        'confirmedAt', e.confirmed_at,
        'source', e.source,
        'missionId', e.mission_id::text,
        'missionStopId', coalesce(e.mission_step_id::text, ''),
        'eventType', e.event_type,
        'title', coalesce(e.title, ''),
        'notes', coalesce(e.notes, ''),
        'voiceTranscript', coalesce(e.voice_transcript, ''),
        'isBillable', coalesce(e.is_billable, false),
        'wedoEventRef', coalesce(e.wedo_event_ref, ''),
        'actionPayload', coalesce(e.action_payload, '{}'::jsonb),
        'structuredData', coalesce(e.structured_data, '{}'::jsonb),
        'fingerprint', coalesce(e.fingerprint, '')
      )
      order by coalesce(e.confirmed_at, e.created_at) desc, e.created_at desc
    ),
    '[]'::jsonb
  )
  into confirmed_events_payload
  from public.mission_events e
  join public.missions m on m.id = e.mission_id
  where m.service_date = p_service_date
    and e.lifecycle_status = 'confirmed';

  return jsonb_build_object(
    'missions', missions_payload,
    'confirmedMissionEvents', confirmed_events_payload
  );
end;
$$;

create or replace function public.catellani_app_upsert_event(p_event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := coalesce(nullif(p_event->>'id', '')::uuid, gen_random_uuid());
  v_row public.mission_events;
begin
  insert into public.mission_events as e (
    id,
    mission_id,
    mission_step_id,
    thread_id,
    source,
    author_role,
    lifecycle_status,
    event_type,
    title,
    notes,
    voice_transcript,
    is_billable,
    fingerprint,
    structured_data,
    action_payload,
    confirmed_at,
    created_at
  )
  values (
    v_id,
    nullif(p_event->>'missionId', '')::uuid,
    nullif(p_event->>'missionStopId', '')::uuid,
    nullif(p_event->>'threadId', ''),
    coalesce(nullif(p_event->>'source', ''), 'voice'),
    coalesce(nullif(p_event->'structuredData'->>'authorRole', ''), 'driver'),
    'confirmed',
    coalesce(nullif(p_event->>'eventType', ''), 'note'),
    nullif(p_event->>'title', ''),
    nullif(p_event->>'notes', ''),
    nullif(p_event->>'voiceTranscript', ''),
    coalesce((p_event->>'isBillable')::boolean, false),
    nullif(p_event->>'fingerprint', ''),
    coalesce(p_event->'structuredData', '{}'::jsonb),
    coalesce(p_event->'actionPayload', '{}'::jsonb),
    coalesce(nullif(p_event->>'confirmedAt', '')::timestamptz, timezone('utc', now())),
    coalesce(nullif(p_event->>'timestamp', '')::timestamptz, timezone('utc', now()))
  )
  on conflict (id) do update
  set
    mission_step_id = excluded.mission_step_id,
    thread_id = excluded.thread_id,
    source = excluded.source,
    event_type = excluded.event_type,
    title = excluded.title,
    notes = excluded.notes,
    voice_transcript = excluded.voice_transcript,
    is_billable = excluded.is_billable,
    fingerprint = excluded.fingerprint,
    structured_data = excluded.structured_data,
    action_payload = excluded.action_payload,
    confirmed_at = coalesce(excluded.confirmed_at, e.confirmed_at),
    updated_at = timezone('utc', now())
  returning * into v_row;

  return jsonb_build_object(
    'id', v_row.id::text,
    'threadId', coalesce(v_row.thread_id, ''),
    'timestamp', v_row.created_at,
    'confirmedAt', v_row.confirmed_at,
    'source', v_row.source,
    'missionId', v_row.mission_id::text,
    'missionStopId', coalesce(v_row.mission_step_id::text, ''),
    'eventType', v_row.event_type,
    'title', coalesce(v_row.title, ''),
    'notes', coalesce(v_row.notes, ''),
    'voiceTranscript', coalesce(v_row.voice_transcript, ''),
    'isBillable', coalesce(v_row.is_billable, false),
    'actionPayload', coalesce(v_row.action_payload, '{}'::jsonb),
    'structuredData', coalesce(v_row.structured_data, '{}'::jsonb),
    'fingerprint', coalesce(v_row.fingerprint, '')
  );
end;
$$;

create or replace function public.catellani_app_enqueue_wedo_mission_sync(
  p_mission_id uuid,
  p_mission_event_id uuid default null,
  p_reason text default 'mission_event_confirmed'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job_id uuid;
  v_idempotency_key text;
begin
  if p_mission_id is null then
    raise exception 'p_mission_id is required';
  end if;

  v_idempotency_key := format('mission:%s:upsert', p_mission_id::text);

  insert into public.wedo_sync_jobs (
    operation,
    status,
    mission_id,
    mission_event_id,
    payload,
    idempotency_key
  )
  values (
    'upsert_mission',
    'pending',
    p_mission_id,
    p_mission_event_id,
    jsonb_build_object('reason', coalesce(nullif(p_reason, ''), 'mission_event_confirmed')),
    v_idempotency_key
  )
  on conflict (idempotency_key) do update
  set
    status = case
      when public.wedo_sync_jobs.status = 'done' then public.wedo_sync_jobs.status
      else 'pending'
    end,
    payload = excluded.payload,
    mission_event_id = coalesce(excluded.mission_event_id, public.wedo_sync_jobs.mission_event_id),
    attempts = case
      when public.wedo_sync_jobs.status = 'done' then public.wedo_sync_jobs.attempts
      else 0
    end,
    last_error = null,
    processed_at = case
      when public.wedo_sync_jobs.status = 'done' then public.wedo_sync_jobs.processed_at
      else null
    end,
    last_attempt_at = null,
    updated_at = timezone('utc', now())
  returning id into v_job_id;

  update public.missions
  set
    wedo_sync_status = 'queued',
    wedo_sync_error = null,
    updated_at = timezone('utc', now())
  where id = p_mission_id;

  return v_job_id;
end;
$$;

create or replace function public.catellani_app_enqueue_wedo_step_completion(
  p_mission_step_id uuid,
  p_mission_event_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_step public.mission_steps;
  v_job_id uuid;
  v_idempotency_key text;
begin
  if p_mission_step_id is null then
    raise exception 'p_mission_step_id is required';
  end if;

  select *
  into v_step
  from public.mission_steps
  where id = p_mission_step_id;

  if not found then
    raise exception 'mission_step % not found', p_mission_step_id;
  end if;

  v_idempotency_key := format('step:%s:complete', p_mission_step_id::text);

  insert into public.wedo_sync_jobs (
    operation,
    status,
    mission_id,
    mission_step_id,
    mission_event_id,
    payload,
    idempotency_key
  )
  values (
    'complete_step',
    'pending',
    v_step.mission_id,
    p_mission_step_id,
    p_mission_event_id,
    jsonb_build_object('stepStatus', v_step.status, 'completedAt', v_step.completed_at),
    v_idempotency_key
  )
  on conflict (idempotency_key) do update
  set
    status = case
      when public.wedo_sync_jobs.status = 'done' then public.wedo_sync_jobs.status
      else 'pending'
    end,
    payload = excluded.payload,
    mission_event_id = coalesce(excluded.mission_event_id, public.wedo_sync_jobs.mission_event_id),
    attempts = case
      when public.wedo_sync_jobs.status = 'done' then public.wedo_sync_jobs.attempts
      else 0
    end,
    last_error = null,
    processed_at = case
      when public.wedo_sync_jobs.status = 'done' then public.wedo_sync_jobs.processed_at
      else null
    end,
    last_attempt_at = null,
    updated_at = timezone('utc', now())
  returning id into v_job_id;

  update public.mission_steps
  set
    wedo_sync_status = 'queued',
    wedo_sync_error = null,
    updated_at = timezone('utc', now())
  where id = p_mission_step_id;

  update public.missions
  set
    wedo_sync_status = 'queued',
    wedo_sync_error = null,
    updated_at = timezone('utc', now())
  where id = v_step.mission_id;

  return v_job_id;
end;
$$;

create or replace function public.catellani_app_mark_wedo_job_result(
  p_job_id uuid,
  p_status text,
  p_wedo_task_id text default null,
  p_wedo_subtask_id text default null,
  p_wedo_event_ref text default null,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.wedo_sync_jobs;
begin
  if p_job_id is null then
    raise exception 'p_job_id is required';
  end if;

  if p_status not in ('processing', 'done', 'failed') then
    raise exception 'invalid p_status: %', p_status;
  end if;

  select *
  into v_job
  from public.wedo_sync_jobs
  where id = p_job_id
  for update;

  if not found then
    raise exception 'wedo_sync_job % not found', p_job_id;
  end if;

  update public.wedo_sync_jobs
  set
    status = p_status,
    attempts = case when p_status in ('done', 'failed') then attempts + 1 else attempts end,
    last_error = case when p_status = 'failed' then nullif(p_error, '') else null end,
    processed_at = case when p_status in ('done', 'failed') then timezone('utc', now()) else processed_at end,
    last_attempt_at = timezone('utc', now()),
    updated_at = timezone('utc', now())
  where id = p_job_id;

  if v_job.mission_id is not null then
    update public.missions
    set
      wedo_task_id = coalesce(nullif(p_wedo_task_id, ''), wedo_task_id),
      wedo_sync_status = case when p_status = 'done' then 'synced' when p_status = 'failed' then 'failed' else 'queued' end,
      wedo_last_sync_at = case when p_status = 'done' then timezone('utc', now()) else wedo_last_sync_at end,
      wedo_sync_error = case when p_status = 'failed' then nullif(p_error, '') else null end,
      updated_at = timezone('utc', now())
    where id = v_job.mission_id;
  end if;

  if v_job.mission_step_id is not null then
    update public.mission_steps
    set
      wedo_subtask_id = coalesce(nullif(p_wedo_subtask_id, ''), wedo_subtask_id),
      wedo_sync_status = case when p_status = 'done' then 'synced' when p_status = 'failed' then 'failed' else 'queued' end,
      wedo_last_sync_at = case when p_status = 'done' then timezone('utc', now()) else wedo_last_sync_at end,
      wedo_sync_error = case when p_status = 'failed' then nullif(p_error, '') else null end,
      updated_at = timezone('utc', now())
    where id = v_job.mission_step_id;
  end if;

  if v_job.mission_event_id is not null and nullif(p_wedo_event_ref, '') is not null then
    update public.mission_events
    set
      wedo_event_ref = p_wedo_event_ref,
      updated_at = timezone('utc', now())
    where id = v_job.mission_event_id;
  end if;
end;
$$;

create or replace function public.catellani_app_claim_wedo_jobs(
  p_limit integer default 20
)
returns setof public.wedo_sync_jobs
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with candidate as (
    select j.id
    from public.wedo_sync_jobs j
    where j.status in ('pending', 'failed')
      and (j.status = 'pending' or coalesce(j.attempts, 0) < 5)
    order by j.created_at asc
    limit greatest(coalesce(p_limit, 20), 1)
    for update skip locked
  )
  update public.wedo_sync_jobs as j
  set
    status = 'processing',
    last_attempt_at = timezone('utc', now()),
    updated_at = timezone('utc', now())
  from candidate
  where j.id = candidate.id
  returning j.*;
end;
$$;

create or replace function public.catellani_app_seed_test_mission(
  p_service_date date default current_date
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mission_id uuid := gen_random_uuid();
  v_step_1_id uuid := gen_random_uuid();
  v_step_2_id uuid := gen_random_uuid();
  v_step_3_id uuid := gen_random_uuid();
  v_reference_code text := 'TEST-WEDO-' || to_char(timezone('utc', now()), 'YYYYMMDD-HH24MISS');
begin
  insert into public.missions (
    id,
    service_date,
    raw_instruction,
    title,
    subtitle,
    summary,
    client_name,
    planned_start_time,
    departure,
    destination,
    load_description,
    reference_code,
    status,
    driver_name_snapshot,
    truck_code_snapshot,
    trailer_code_snapshot,
    license_plate_snapshot,
    source,
    source_payload
  )
  values (
    v_mission_id,
    p_service_date,
    'Mission de test WEDO générée automatiquement',
    'Mission test WEDO',
    'Validation sync mission/stops',
    'Mission fictive pour tester la création task + 3 subtasks WEDO.',
    'Client Test WEDO',
    '08:00'::time,
    'Dépôt Genève',
    'Hub Lausanne',
    'Palette test',
    v_reference_code,
    'in_progress',
    'Chauffeur Test',
    'TRK-TEST-01',
    'TRL-TEST-01',
    'GE-123456',
    'dispatcher_manual',
    jsonb_build_object('kind', 'wedo_sync_test', 'createdAt', timezone('utc', now()))
  );

  insert into public.mission_steps (
    id, mission_id, stop_order, title, status, client_name, site_from_label, site_to_label, planned_quantity_label, order_number, special_instructions, raw_text, is_billable
  )
  values
    (v_step_1_id, v_mission_id, 1, 'Stop 1 - Chargement', 'done', 'Client Test WEDO', 'Dépôt Genève', 'Plateforme Nyon', '10 palettes', 'ORD-TEST-001', 'Charger et sécuriser', 'Stop 1 test', true),
    (v_step_2_id, v_mission_id, 2, 'Stop 2 - Livraison', 'en_route', 'Client Test WEDO', 'Plateforme Nyon', 'Entrepôt Lausanne', '6 palettes', 'ORD-TEST-002', 'Confirmer signature client', 'Stop 2 test', true),
    (v_step_3_id, v_mission_id, 3, 'Stop 3 - Retour', 'pending', 'Client Test WEDO', 'Entrepôt Lausanne', 'Dépôt Genève', '4 palettes', 'ORD-TEST-003', 'Retour matériel vide', 'Stop 3 test', false);

  return jsonb_build_object(
    'missionId', v_mission_id::text,
    'referenceCode', v_reference_code,
    'serviceDate', p_service_date,
    'stepIds', jsonb_build_array(v_step_1_id::text, v_step_2_id::text, v_step_3_id::text)
  );
end;
$$;

create or replace function public.catellani_app_delete_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.mission_events
  where id = p_event_id;
end;
$$;

create or replace function public.catellani_app_complete_step(
  p_mission_step_id uuid,
  p_completed_at timestamptz default timezone('utc', now())
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_step public.mission_steps;
  v_next_step public.mission_steps;
begin
  select *
  into v_step
  from public.mission_steps
  where id = p_mission_step_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'Mission step % not found', p_mission_step_id;
  end if;

  update public.mission_steps
  set
    status = 'done',
    completed_at = coalesce(p_completed_at, timezone('utc', now())),
    updated_at = timezone('utc', now())
  where id = v_step.id;

  select *
  into v_next_step
  from public.mission_steps
  where mission_id = v_step.mission_id
    and deleted_at is null
    and stop_order > v_step.stop_order
  order by stop_order asc
  limit 1
  for update;

  if found and v_next_step.status = 'pending' then
    update public.mission_steps
    set
      status = 'en_route',
      updated_at = timezone('utc', now())
    where id = v_next_step.id;
  end if;

  return jsonb_build_object(
    'completedStepId', v_step.id::text,
    'nextStepId', coalesce(v_next_step.id::text, ''),
    'completedAt', coalesce(p_completed_at, timezone('utc', now()))
  );
end;
$$;

grant execute on function public.catellani_app_load_state(date) to anon, authenticated;
grant execute on function public.catellani_app_upsert_event(jsonb) to anon, authenticated;
grant execute on function public.catellani_app_delete_event(uuid) to anon, authenticated;
grant execute on function public.catellani_app_complete_step(uuid, timestamptz) to anon, authenticated;
grant execute on function public.catellani_app_enqueue_wedo_mission_sync(uuid, uuid, text) to anon, authenticated;
grant execute on function public.catellani_app_enqueue_wedo_step_completion(uuid, uuid) to anon, authenticated;
grant execute on function public.catellani_app_mark_wedo_job_result(uuid, text, text, text, text, text) to anon, authenticated;
grant execute on function public.catellani_app_claim_wedo_jobs(integer) to anon, authenticated;
grant execute on function public.catellani_app_seed_test_mission(date) to anon, authenticated;
