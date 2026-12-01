import { supabase } from './supabase';

// Mirrors the web's fmsFlowTitle (modules/work-model/fms-flows.mjs).
const flowTitles: Record<string, string> = { sales_order: 'Order FMS', service_tollfree: 'Toll-Free FMS' };

export interface FmsWorkItem {
  id: string;
  kind: 'fms';
  title: string;
  category: string;
  priority: 'normal';
  status: 'pending' | 'completed';
  eta: string;
  completed_at: string | null;
}

// A doer's FMS steps (ERP sales orders), as on the web dashboard (modules/work/fms-work.js): open ones
// from any day, plus those done today. Read only: the ERP closes them. Failures return none.
export async function getFmsWorkItems(employeeId: string): Promise<FmsWorkItem[]> {
  // Workspace day is Asia/Kolkata (UTC+05:30, no DST).
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const startOfToday = new Date(`${today}T00:00:00+05:30`).toISOString();
  const [steps, items] = await Promise.all([
    supabase.from('fms_steps').select('process,code,name,eta_minutes').eq('doer_id', employeeId),
    supabase.from('fms_items').select('key,process,step,order_no,customer,started_at,done_at')
      .eq('cancelled', false).or(`done_at.is.null,done_at.gte.${startOfToday}`).order('started_at').limit(500),
  ]);
  if (steps.error || items.error) {
    console.warn('Failed to load FMS work:', steps.error ?? items.error);
    return [];
  }
  const mine = new Map(steps.data.map((step) => [`${step.process}|${step.code}`, step]));
  return items.data.flatMap((item) => {
    const step = mine.get(`${item.process}|${item.step}`);
    if (!step) return [];
    return [{
      id: item.key,
      kind: 'fms' as const,
      title: `${step.name} · ${item.order_no}${item.customer ? ` · ${item.customer}` : ''}`,
      category: flowTitles[item.process] ?? 'FMS',
      priority: 'normal' as const,
      status: item.done_at ? 'completed' as const : 'pending' as const,
      eta: new Date(Date.parse(item.started_at) + step.eta_minutes * 60000).toISOString(),
      completed_at: item.done_at,
    }];
  });
}
