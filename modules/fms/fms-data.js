import { canManageWork, canViewFms } from '../identity/roles.mjs';
import { done, fail } from '../../lib/actor';
import { attachEtaFollowUps } from '../work-model/eta-follow-ups.mjs';
import { fmsFlows } from '../work-model/fms-flows.mjs';
import { resolveAssigneeName } from '../whatsapp/format.mjs';
import { doerOf, dueAt, formatFmsWork, itemStatus, originalDueAt, summarizeFmsSteps } from './fms.mjs';

const itemSelect = 'key,process,step,order_no,customer,ref,started_at,due_at,follow_up_due_at,doer_id,done_at';
const pageSize = 1000;
const recentMs = 7 * 24 * 60 * 60000;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One flow's FMS page (directors and EAs): steps with their doers, open work and work finished in the last 7 days. */
export async function loadFmsBoard(admin, process, now = new Date()) {
  const [steps, open, recent, employees] = await Promise.all([
    admin.from('fms_steps').select('process,code,name,seq,eta_minutes,doer_id,doer:employees!fms_steps_doer_id_fkey(name)').eq('process', process).order('seq'),
    admin.from('fms_items').select(itemSelect).eq('process', process).is('done_at', null).eq('cancelled', false).order('started_at').limit(1000),
    admin.from('fms_items').select(itemSelect).eq('process', process).gte('done_at', new Date(now.getTime() - recentMs).toISOString()).order('done_at', { ascending: false }).limit(1000),
    admin.from('employees').select('id,name').eq('active', true).order('name'),
  ]);
  for (const result of [steps, open, recent, employees]) if (result.error) throw result.error;
  const stepRows = steps.data.map(({ doer, ...step }) => ({ ...step, doerName: doer?.name || null }));
  const byKey = new Map(stepRows.map((step) => [`${step.process}|${step.code}`, step]));
  const names = new Map(employees.data.map((employee) => [employee.id, employee.name]));
  const items = [...open.data, ...recent.data].flatMap((item) => {
    const step = byKey.get(`${item.process}|${item.step}`);
    if (!step) return [];
    return [{ ...item, stepName: step.name, seq: step.seq, doerName: names.get(doerOf(item, step)) || step.doerName, due_at: dueAt(item, step), originalDue: originalDueAt(item, step), status: itemStatus(item, step, now) }];
  });
  return { steps: stepRows, employees: employees.data, items: await attachEtaFollowUps(admin, items, (item) => item.key), loadedAt: now.toISOString() };
}

// The database returns at most 1,000 rows per request.
async function loadOpenItems(admin) {
  const rows = [];
  for (;;) {
    const { data, error } = await admin.from('fms_items').select('key,process,step,started_at,due_at,follow_up_due_at').is('done_at', null).eq('cancelled', false)
      .order('key').range(rows.length, rows.length + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

/** The FMS dashboard (directors and EAs): every step of every flow with its ETA, doer and open work. */
export async function loadFmsDashboard(admin, now = new Date()) {
  const [steps, open] = await Promise.all([
    admin.from('fms_steps').select('process,code,name,seq,eta_minutes,doer:employees!fms_steps_doer_id_fkey(name)').order('seq'),
    loadOpenItems(admin),
  ]);
  if (steps.error) throw steps.error;
  return { steps: summarizeFmsSteps(steps.data.map(({ doer, ...step }) => ({ ...step, doerName: doer?.name || null })), open, now), loadedAt: now.toISOString() };
}

/** The assistant's FMS answer: one flow or all of them, optionally for one doer. */
export async function getFmsWork(admin, assignees, { action, flow, text, assignee, status }) {
  const resolved = assignee ? resolveAssigneeName(assignee, assignees) : {};
  if (resolved.error) return resolved.error;
  const flows = flow ? [fmsFlows[flow]] : Object.values(fmsFlows);
  const boards = await Promise.all(flows.map(async ({ process }) => ({ process, items: (await loadFmsBoard(admin, process)).items })));
  return formatFmsWork(boards, { action, text, person: resolved.employee?.name, status });
}

/** Change a step's doer and ETA. Applies to open work at once: due times are worked out from the step. */
export async function updateFmsStep(admin, actor, payload) {
  if (!canManageWork(actor.role) && !canViewFms(actor.role)) return fail('Only directors and EAs can change FMS steps.', 403);
  const eta = Number(payload?.eta_minutes);
  const doerId = payload?.doer_id || null;
  if (!Number.isInteger(eta) || eta < 5 || eta > 43200) return fail('ETA must be between 5 minutes and 30 days.', 400);
  if (doerId && !uuidPattern.test(doerId)) return fail('Pick a valid doer.', 400);
  if (doerId) {
    const { data, error } = await admin.from('employees').select('id').eq('id', doerId).eq('active', true).maybeSingle();
    if (error) return fail('The doer could not be checked.', 500);
    if (!data) return fail('That employee is not active.', 400);
  }
  const { data, error } = await admin.from('fms_steps')
    .update({ eta_minutes: eta, doer_id: doerId, updated_at: new Date().toISOString(), updated_by: actor.employeeId })
    .eq('process', String(payload?.process || '')).eq('code', String(payload?.code || ''))
    .select('code').maybeSingle();
  if (error) return fail('The FMS step could not be saved.', 500);
  if (!data) return fail('That FMS step was not found.', 404);
  return done({ success: true });
}
