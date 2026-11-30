-- Phone push for app notifications. The Expo mobile app registers its push token after login; every
-- row inserted into notifications (task assigned, checklist and FMS reminders, ...) is then pushed to
-- that employee's phones through Expo's push service. pg_net sends after commit, so a rolled-back
-- event never pushes, and a push failure never blocks the event.

create table if not exists public.push_tokens(
  token text primary key,
  employee_id uuid not null references public.employees(id) on delete cascade,
  platform text,
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_employee_idx on public.push_tokens(employee_id);
alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon, authenticated;

-- The app registers through these, so a login can only add or remove tokens for its own employee.
-- A token moves to whoever logged in last on that phone.
create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_employee uuid;
begin
  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$' then
    raise exception 'Invalid push token' using errcode = '22023';
  end if;
  select id into v_employee from public.employees where auth_user_id = (select auth.uid()) and active limit 1;
  if v_employee is null then
    raise exception 'This login has no active employee' using errcode = '42501';
  end if;
  insert into public.push_tokens(token, employee_id, platform)
  values (p_token, v_employee, left(p_platform, 20))
  on conflict (token) do update set employee_id = excluded.employee_id, platform = excluded.platform, updated_at = now();
end;
$$;

create or replace function public.unregister_push_token(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_tokens
  where token = p_token
    and employee_id in (select id from public.employees where auth_user_id = (select auth.uid()));
$$;

revoke all on function public.register_push_token(text, text), public.unregister_push_token(text) from public, anon;
grant execute on function public.register_push_token(text, text), public.unregister_push_token(text) to authenticated;

-- shortcut: tokens Expo reports as DeviceNotRegistered are not pruned (pushes to them are dropped by Expo);
-- read net._http_response and delete them if the table grows stale.
create or replace function public.push_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tokens jsonb;
begin
  select jsonb_agg(token) into v_tokens from public.push_tokens where employee_id = new.recipient_employee_id;
  if v_tokens is null then
    return null;
  end if;
  perform net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json'),
    body := jsonb_build_object(
      'to', v_tokens,
      'title', new.title,
      'body', coalesce(new.body, ''),
      'sound', 'default',
      'priority', 'high',
      -- Android channels the app creates at login (mobile/src/lib/notifications.ts).
      'channelId', case
        when new.kind like '%overdue' then 'task-overdue'
        when new.kind like '%due_soon' then 'task-due-soon'
        else 'updates'
      end,
      'data', jsonb_build_object('notificationId', new.id, 'kind', new.kind, 'entityType', new.entity_type, 'entityId', new.entity_id, 'taskId', new.task_id)
    )
  );
  return null;
exception when others then
  raise warning 'Push send failed: %', sqlerrm;
  return null;
end;
$$;
revoke all on function public.push_notification() from public, anon, authenticated;

drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push
after insert on public.notifications
for each row execute function public.push_notification();

-- Rollback:
-- drop trigger if exists notifications_push on public.notifications;
-- drop function if exists public.push_notification(), public.register_push_token(text, text), public.unregister_push_token(text);
-- drop table if exists public.push_tokens;
