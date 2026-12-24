import { supabase } from './supabase';

// Mirrors the web's fmsFlowTitle (modules/work-model/fms-flows.mjs).
const flowTitles: Record<string, string> = { sales_order: 'Order FMS', service_tollfree: 'Toll-Free FMS', service_walkin: 'Walk-In FMS', lead_follow_up: 'Leads FMS', purchase: 'Purchase FMS', production: 'Production FMS' };

export interface FmsWorkItem {
  id: string;
  kind: 'fms';
  title: string;
  category: string;
  priority: 'normal';
  status: 'pending' | 'completed';
  eta: string;
  /** The due time before any follow-up moved it. */
  originalDue: string;
  moved: boolean;
  completed_at: string | null;
}

// A doer's FMS steps (ERP sales orders, toll-free job cards, lead follow-ups), as on the web dashboard
// (modules/work/fms-work.js): open ones from any day, plus those done today. A follow-up scheduled for a
// later day waits for that day. The ERP closes them; the doer can only follow up. Failures return none.
export async function getFmsWorkItems(employeeId: string): Promise<FmsWorkItem[]> {
  // Workspace day is Asia/Kolkata (UTC+05:30, no DST).
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const startOfToday = new Date(`${today}T00:00:00+05:30`).toISOString();
  const [steps, items] = await Promise.all([
    supabase.from('fms_steps').select('process,code,name,eta_minutes,doer_id'),
    supabase.from('fms_items').select('key,process,step,order_no,customer,started_at,due_at,follow_up_due_at,doer_id,done_at')
      .eq('cancelled', false).or(`done_at.is.null,done_at.gte.${startOfToday}`).order('started_at').limit(500),
  ]);
  if (steps.error || items.error) {
    console.warn('Failed to load FMS work:', steps.error ?? items.error);
    return [];
  }
  const byKey = new Map(steps.data.map((step) => [`${step.process}|${step.code}`, step]));
  return items.data.flatMap((item) => {
    const step = byKey.get(`${item.process}|${item.step}`);
    // An item's own doer (lead follow-ups: the BDM) wins over the step's.
    if (!step || (item.doer_id || step.doer_id) !== employeeId) return [];
    // A production plan's or technician payment's due time is a deadline: it shows before that day.
    if (!item.done_at && !item.follow_up_due_at && item.due_at && !['production', 'service_tollfree'].includes(item.process) && new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(item.due_at)) > today) return [];
    const originalDue = item.due_at ? new Date(item.due_at).toISOString() : new Date(Date.parse(item.started_at) + step.eta_minutes * 60000).toISOString();
    return [{
      id: item.key,
      kind: 'fms' as const,
      title: `${step.name} · ${item.order_no}${item.customer ? ` · ${item.customer}` : ''}`,
      category: flowTitles[item.process] ?? 'FMS',
      priority: 'normal' as const,
      status: item.done_at ? 'completed' as const : 'pending' as const,
      eta: item.follow_up_due_at ? new Date(item.follow_up_due_at).toISOString() : originalDue,
      originalDue,
      moved: Boolean(item.follow_up_due_at),
      completed_at: item.done_at,
    }];
  });
}

/** A remark and a new deadline on an FMS step, as on the web. The database checks it is the user's own open step and moves the deadline. */
export async function addFmsFollowUp(key: string, eta: string, remark: string): Promise<void> {
  const { error } = await supabase.from('work_followups').insert({ fms_key: key, follow_up_eta: eta, remark: remark.trim() || null });
  if (error) throw new Error(error.message);
}
