-- Updated Android installs register after creating the New assignments channel.
-- Older installs keep the notification channels they already have.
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
    select channel_id, jsonb_agg(token) as tokens
    from (
      select token, case
        when platform = 'android-assignments' and new.kind in ('task_created', 'checklist_created', 'assignment')
          then 'new-assignments'
        when platform in ('android-assignments', 'android-alerts') then v_channel || '-alerts'
        else v_channel
      end as channel_id
      from public.push_tokens
      where employee_id = new.recipient_employee_id
    ) routed
    group by channel_id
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
        'channelId', v_devices.channel_id,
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
