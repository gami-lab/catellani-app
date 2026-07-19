-- 003 — Persistance des événements vocaux dès la fin d'enregistrement.
-- La colonne mission_events.lifecycle_status ('pending' | 'confirmed' | 'dismissed')
-- existe depuis 001 mais n'était pas exploitée : catellani_app_upsert_event forçait
-- 'confirmed' et catellani_app_load_state ne renvoyait que les événements confirmés.
-- Cette migration permet à l'app d'upserter un événement 'pending' dès l'arrêt de
-- l'enregistrement, puis de le passer à 'confirmed' (validation chauffeur) ou
-- 'dismissed' (ignoré), et de réhydrater les pending au démarrage.

create or replace function public.catellani_app_upsert_event(p_event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := coalesce(nullif(p_event->>'id', '')::uuid, gen_random_uuid());
  v_lifecycle_status text := coalesce(nullif(p_event->>'lifecycleStatus', ''), 'confirmed');
  v_row public.mission_events;
begin
  if v_lifecycle_status not in ('pending', 'confirmed', 'dismissed') then
    v_lifecycle_status := 'confirmed';
  end if;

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
    v_lifecycle_status,
    coalesce(nullif(p_event->>'eventType', ''), 'note'),
    nullif(p_event->>'title', ''),
    nullif(p_event->>'notes', ''),
    nullif(p_event->>'voiceTranscript', ''),
    coalesce((p_event->>'isBillable')::boolean, false),
    nullif(p_event->>'fingerprint', ''),
    coalesce(p_event->'structuredData', '{}'::jsonb),
    coalesce(p_event->'actionPayload', '{}'::jsonb),
    case
      when v_lifecycle_status = 'confirmed'
        then coalesce(nullif(p_event->>'confirmedAt', '')::timestamptz, timezone('utc', now()))
      else null
    end,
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
    -- Un retry tardif d'un payload 'pending' ne doit jamais rétrograder un événement confirmé.
    lifecycle_status = case
      when e.lifecycle_status = 'confirmed' and excluded.lifecycle_status = 'pending' then e.lifecycle_status
      else excluded.lifecycle_status
    end,
    confirmed_at = coalesce(excluded.confirmed_at, e.confirmed_at),
    updated_at = timezone('utc', now())
  returning * into v_row;

  return jsonb_build_object(
    'id', v_row.id::text,
    'threadId', coalesce(v_row.thread_id, ''),
    'timestamp', v_row.created_at,
    'confirmedAt', v_row.confirmed_at,
    'lifecycleStatus', v_row.lifecycle_status,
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

create or replace function public.catellani_app_load_state(p_service_date date default current_date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  missions_payload jsonb := '[]'::jsonb;
  confirmed_events_payload jsonb := '[]'::jsonb;
  pending_events_payload jsonb := '[]'::jsonb;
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
        'lifecycleStatus', e.lifecycle_status,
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

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', e.id::text,
        'threadId', coalesce(e.thread_id, ''),
        'timestamp', e.created_at,
        'confirmedAt', e.confirmed_at,
        'lifecycleStatus', e.lifecycle_status,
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
      order by e.created_at desc
    ),
    '[]'::jsonb
  )
  into pending_events_payload
  from public.mission_events e
  join public.missions m on m.id = e.mission_id
  where m.service_date = p_service_date
    and e.lifecycle_status = 'pending';

  return jsonb_build_object(
    'missions', missions_payload,
    'confirmedMissionEvents', confirmed_events_payload,
    'pendingMissionEvents', pending_events_payload
  );
end;
$$;

grant execute on function public.catellani_app_upsert_event(jsonb) to anon, authenticated;
grant execute on function public.catellani_app_load_state(date) to anon, authenticated;
