-- Android registers as android-alerts only after creating the new channels.
-- Old app versions still register as android and continue using the original channels.
create or replace function public.push_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_devices record;
  v_channel text;
begin
  v_channel := case
    when new.kind like '%overdue' then 'task-overdue'
    when new.kind like '%due_soon' then 'task-due-soon'
    else 'updates'
  end;

  for v_devices in
    select jsonb_agg(token) as tokens, coalesce(platform = 'android-alerts', false) as alert_channels
    from public.push_tokens
    where employee_id = new.recipient_employee_id
    group by coalesce(platform = 'android-alerts', false)
  loop
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json'),
      body := jsonb_build_object(
        'to', v_devices.tokens,
        'title', new.title,
        'body', coalesce(new.body, ''),
        'sound', 'default',
        'priority', 'high',
        'channelId', v_channel || case when v_devices.alert_channels then '-alerts' else '' end,
        'data', jsonb_build_object('notificationId', new.id, 'kind', new.kind, 'entityType', new.entity_type, 'entityId', new.entity_id, 'taskId', new.task_id)
      )
    );
  end loop;
  return null;
exception when others then
  raise warning 'Push send failed: %', sqlerrm;
  return null;
end;
$$;
revoke all on function public.push_notification() from public, anon, authenticated;
