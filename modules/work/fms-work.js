import { localDateTimeToIso } from '../../lib/business-time';
import { supabaseBrowser } from '../../lib/supabase-browser';
import { fmsFlowTitle, fmsRefLabel, isScheduledLater } from '../work-model/fms-flows.mjs';

// A doer's FMS steps (ERP sales orders, toll-free job cards, lead follow-ups) as dashboard work items: open ones from any day, plus those
// done today. A follow-up scheduled for a later day waits for that day. Read only: the ERP closes them. Any failure returns none, so tasks and checklists still load.
export async function getFmsWorkItems({ employeeId, today, client, signal }) {
  const db = client || supabaseBrowser();
  const startOfToday = new Date(localDateTimeToIso(today, '00:00')).toISOString();
  let steps = db.from('fms_steps').select('process,code,name,eta_minutes,doer_id');
  let items = db.from('fms_items').select('key,process,step,order_no,customer,ref,started_at,due_at,follow_up_due_at,doer_id,done_at')
    .eq('cancelled', false).or(`done_at.is.null,done_at.gte.${startOfToday}`).order('started_at').limit(500);
  if (signal) {
    steps = steps.abortSignal(signal);
    items = items.abortSignal(signal);
  }
  const [stepResponse, itemResponse] = await Promise.all([steps, items]);
  if (stepResponse.error || itemResponse.error) return [];
  const byKey = new Map(stepResponse.data.map((step) => [`${step.process}|${step.code}`, step]));
  return itemResponse.data.flatMap((item) => {
    const step = byKey.get(`${item.process}|${item.step}`);
    // An item's own doer (lead follow-ups: the BDM) wins over the step's, as in modules/fms/fms.mjs doerOf.
    if (!step || (item.doer_id || step.doer_id) !== employeeId || isScheduledLater(item, today)) return [];
    const refLabel = fmsRefLabel(item.process, item.step);
    // As in modules/fms/fms.mjs dueAt: a follow-up's date is the deadline.
    const originalDue = item.due_at ? new Date(item.due_at).toISOString() : new Date(Date.parse(item.started_at) + step.eta_minutes * 60000).toISOString();
    const eta = item.follow_up_due_at ? new Date(item.follow_up_due_at).toISOString() : originalDue;
    return [{
      id: item.key,
      kind: 'fms',
      sourceType: 'fms',
      title: `${step.name} · ${item.order_no}${item.customer ? ` · ${item.customer}` : ''}`,
      description: item.ref && refLabel ? `${refLabel} ${item.ref}` : null,
      category: fmsFlowTitle(item.process),
      priority: 'normal',
      status: item.done_at ? 'completed' : 'pending',
      eta,
      dueDate: eta,
      originalDue,
      completed_at: item.done_at,
      completedAt: item.done_at,
      assignee_id: employeeId,
      employeeId,
    }];
  });
}
