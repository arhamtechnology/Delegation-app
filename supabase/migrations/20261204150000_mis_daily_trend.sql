-- MIS redesign: get_work_report also returns a per-day series for the trend chart.
-- On time now means done by the due time, or by the end of the due day when a checklist item has no time.
-- (Before, a checklist item without a time counted as late unless it was done before midnight at the start of its day.)

create or replace function public.get_work_report(
  p_work_type text default 'all',
  p_status text default 'all',
  p_from date default null,
  p_to date default null,
  p_search text default null,
  p_priority text default 'all',
  p_employee_id uuid default null
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with filtered as materialized (
    select
      work.*,
      (
        work.effective_status = 'completed'
        and work.completed_at is not null
        and work.scheduled_at is not null
        and work.completed_at <= case
          when work.kind = 'checklist' and work.due_at is null
            then (work.scheduled_date + 1)::timestamp at time zone 'Asia/Kolkata'
          else work.scheduled_at
        end
      ) as done_on_time
    from public.work_items work
    where (p_work_type = 'all' or work.kind = p_work_type)
      and (p_status = 'all' or work.effective_status = p_status)
      and (p_priority = 'all' or work.priority = p_priority)
      and (p_employee_id is null or work.employee_id = p_employee_id)
      and (p_from is null or work.scheduled_date >= p_from)
      and (p_to is null or work.scheduled_date <= p_to)
      and (
        nullif(trim(p_search), '') is null
        or concat_ws(' ', work.title, work.description, work.category, work.employee_name, work.employee_email)
          ilike '%' || trim(p_search) || '%'
      )
  ), employee_rows as (
    select
      employee_id,
      max(employee_name) as employee_name,
      max(employee_email) as employee_email,
      count(*)::int as total_work,
      count(*) filter (where effective_status = 'pending')::int as pending_work,
      count(*) filter (where effective_status = 'overdue')::int as overdue_work,
      count(*) filter (where effective_status = 'completed')::int as completed_work,
      count(*) filter (where kind = 'task')::int as tasks_work,
      count(*) filter (where kind = 'checklist')::int as checklist_work,
      count(*) filter (where done_on_time)::int as on_time_work
    from filtered
    group by employee_id
  ), daily_rows as (
    select
      scheduled_date,
      count(*)::int as total,
      count(*) filter (where effective_status = 'completed')::int as completed,
      count(*) filter (where effective_status = 'overdue')::int as overdue,
      count(*) filter (where done_on_time)::int as on_time
    from filtered
    where scheduled_date is not null
    group by scheduled_date
  )
  select jsonb_build_object(
    'summary', jsonb_build_object(
      'total', count(*)::int,
      'pending', count(*) filter (where effective_status = 'pending')::int,
      'overdue', count(*) filter (where effective_status = 'overdue')::int,
      'completed', count(*) filter (where effective_status = 'completed')::int,
      'tasks', count(*) filter (where kind = 'task')::int,
      'checklist', count(*) filter (where kind = 'checklist')::int,
      'onTime', count(*) filter (where done_on_time)::int
    ),
    'employees', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'employee_id', employee_id,
          'employee_name', employee_name,
          'employee_email', employee_email,
          'total_work', total_work,
          'pending_work', pending_work,
          'overdue_work', overdue_work,
          'completed_work', completed_work,
          'tasks_work', tasks_work,
          'checklist_work', checklist_work,
          'on_time_work', on_time_work,
          'on_time_percent', case when completed_work = 0 then 0 else round(100.0 * on_time_work / completed_work)::int end
        ) order by employee_name, employee_id
      )
      from employee_rows
    ), '[]'::jsonb),
    'daily', coalesce((
      select jsonb_agg(
        jsonb_build_object('date', scheduled_date, 'total', total, 'completed', completed, 'overdue', overdue, 'onTime', on_time)
        order by scheduled_date
      )
      from daily_rows
    ), '[]'::jsonb)
  )
  from filtered;
$$;

revoke all on function public.get_work_report(text, text, date, date, text, text, uuid) from public, anon;
grant execute on function public.get_work_report(text, text, date, date, text, text, uuid) to authenticated, service_role;
