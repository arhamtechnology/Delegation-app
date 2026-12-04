-- Leads FMS: ERP lead follow-up calls (fms_lead_feed via fms-feed, process 'lead_follow_up').
-- One step. Unlike the other flows, each item carries its own due time (the date and time the BDM picked;
-- date only = 10:00 IST) and its own doer (the lead's BDM, matched to an employee by first name at sync).
-- The doer gets app notifications 5 minutes before the call is due and while it is overdue (reminders);
-- the flow sends no WhatsApp. Directors and EAs see it on /fms/leads.

alter table public.fms_items add column if not exists due_at timestamptz;
alter table public.fms_items add column if not exists doer_id uuid references public.employees(id) on delete set null;
create index if not exists fms_items_doer_idx on public.fms_items(doer_id) where doer_id is not null;

-- A doer also reads the items they are doer on themselves, for their dashboard.
drop policy if exists "fms items read own" on public.fms_items;
create policy "fms items read own" on public.fms_items for select to authenticated using (
  public.is_manager()
  or exists (select 1 from public.employees e where e.id = fms_items.doer_id and e.auth_user_id = (select auth.uid()))
  or (fms_items.doer_id is null and exists (
    select 1 from public.fms_steps s join public.employees e on e.id = s.doer_id
    where s.process = fms_items.process and s.code = fms_items.step and e.auth_user_id = (select auth.uid())
  ))
);

insert into public.fms_processes(code, name) values ('lead_follow_up', 'Lead follow-up') on conflict (code) do nothing;

-- eta_minutes is not used here (items bring due_at); 1 day keeps the check constraint happy.
insert into public.fms_steps(process, code, name, seq, eta_minutes)
values ('lead_follow_up', 'follow_up', 'Lead follow-up call', 1, 1440)
on conflict (process, code) do nothing;

-- Rollback:
-- delete from public.fms_processes where code = 'lead_follow_up';
-- re-create "fms items read own" from 20261126120000_fms_sales.sql;
-- alter table public.fms_items drop column if exists doer_id, drop column if exists due_at;
