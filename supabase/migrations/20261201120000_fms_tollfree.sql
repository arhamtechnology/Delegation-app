-- Toll-Free FMS: ERP toll-free job cards, same tables and alerts as Order FMS (20261126120000_fms_sales.sql).
-- The job card is created (Khushbu) before the first step. Steps and ETAs, from the moment the step starts:
--   assign                2 h    card created -> technician assigned
--   parts                 24 h   -> parts issued (order made)
--   dispatch              24 h   -> parts dispatched
--   resolution_inhouse    2 days -> resolved (in-house technician)
--   resolution_outstate   4 days -> resolved (job card outside Chhattisgarh)
--   resolution_outsource  4 days -> resolved (outsourced technician)
--   cust_call             24 h   resolved -> the customer is called (Khushbu, "Call to customer" on the ERP card)
--   return_inhouse        24 h   -> parts returned (in-house)
--   return_outside        4 days -> parts inward (out of state / outsource)
--   claim                 24 h   -> payment claimed (after the parts return)
--   payment               24 h   -> technician paid (HR)
-- Doers are not set: they are picked on the FMS page, where the ETAs can change too.
-- The ERP (fms_service_feed via fms-feed, process 'service_tollfree') decides which resolution / return step applies.

insert into public.fms_processes(code, name) values ('service_tollfree', 'Toll-free service') on conflict (code) do nothing;

insert into public.fms_steps(process, code, name, seq, eta_minutes)
values
  ('service_tollfree', 'assign', 'Technician assign', 1, 120),
  ('service_tollfree', 'parts', 'Parts issue', 2, 1440),
  ('service_tollfree', 'dispatch', 'Parts dispatch', 3, 1440),
  ('service_tollfree', 'resolution_inhouse', 'Resolution (in-house)', 4, 2880),
  ('service_tollfree', 'resolution_outstate', 'Resolution (out of state)', 5, 5760),
  ('service_tollfree', 'resolution_outsource', 'Resolution (outsource)', 6, 5760),
  ('service_tollfree', 'cust_call', 'Customer call after resolution', 7, 1440),
  ('service_tollfree', 'return_inhouse', 'Parts return (in-house)', 8, 1440),
  ('service_tollfree', 'return_outside', 'Parts inward (out of state / outsource)', 9, 5760),
  ('service_tollfree', 'claim', 'Payment claim', 10, 1440),
  ('service_tollfree', 'payment', 'Technician payment (HR)', 11, 1440)
on conflict (process, code) do nothing;

-- Rollback:
-- delete from public.fms_processes where code = 'service_tollfree';
