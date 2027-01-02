import { formatChecklistDueAt } from '../checklists/checklist-time.js';
import { fmsFlowTitle, fmsItemLabel, fmsRefLabel } from '../work-model/fms-flows.mjs';

// FMS (flow monitoring) rules and wording. Pure: fms-run.js does the I/O.
export const stepCodes = new Set([
  'approval', 'dispatch', 'invoice', 'transport',
  'assign', 'parts', 'resolution_inhouse', 'resolution_outsource', 'cust_call', 'return', 'claim_inhouse', 'claim_outsource', 'payment',
  // Toll-free steps until ERP migration 20270531000800 is applied; remove after.
  'resolution_outstate', 'return_inhouse', 'return_outside', 'claim',
  'follow_up',
  'po', 'po_partial', 'grn', 'grn_partial',
  'plan_fan', 'plan_tv', 'plan_ac', 'plan_tpw',
  'to_factory', 'at_factory', 'resolution', 'wdispatch', 'office', 'delivery', 'call_office', 'call_factory',
]);
export const feedLookbackMs = 3 * 24 * 60 * 60000;
export const assignedLookbackMs = 30 * 60000;
export const dueSoonMs = 30 * 60000;
export const overdueWindowMs = 60 * 60000;
export const escalateAfterMs = 60 * 60000;


/** The item's own due time when the ERP sets one (lead follow-ups), else the step start plus its ETA. */
export function dueAt(item, step) {
  if (item.due_at) return new Date(item.due_at).toISOString();
  return new Date(Date.parse(item.started_at) + step.eta_minutes * 60000).toISOString();
}

/** Who does an item: its own doer (the lead's BDM) or the step's. */
export const doerOf = (item, step) => item.doer_id || step?.doer_id || null;

/**
 * Employee id for an ERP person's name, matched on the first name (the ERP and Delegation spell surnames
 * differently, e.g. "Shreyansh Barha" / "Shreyansh Barh"); null when no active employee or more than one matches.
 * @param {{ id: string, name: string }[]} employees
 */
export function employeeForName(name, employees) {
  const first = (value) => String(value || '').trim().split(/\s+/)[0].toLowerCase();
  const wanted = first(name);
  if (!wanted) return null;
  const hits = employees.filter((employee) => first(employee.name) === wanted);
  return hits.length === 1 ? hits[0].id : null;
}

/** pending | overdue | half_day (due while the doer is on a half day) | done (on time, or due on a half day) | late (done after the ETA) | cancelled */
export function itemStatus(item, step, now) {
  const due = Date.parse(dueAt(item, step));
  if (item.done_at) return Date.parse(item.done_at) <= due || item.half_day ? 'done' : 'late';
  if (item.cancelled) return 'cancelled';
  if (item.half_day) return 'half_day';
  return now.getTime() > due ? 'overdue' : 'pending';
}

/** Each step with its open and overdue work. `items`: open items of any flow. */
export function summarizeFmsSteps(steps, items, now) {
  return steps.map((step) => {
    const open = items.filter((item) => item.process === step.process && item.step === step.code);
    return { ...step, open: open.length, overdue: open.filter((item) => itemStatus(item, step, now) === 'overdue').length };
  });
}

/** One feed row from the ERP as an fms_items row, or null when it is malformed. `doerId`: the row's doer, resolved. */
export function feedRowToItem(row, process, syncedAt, doerId = null) {
  const valid = row && typeof row.key === 'string' && stepCodes.has(row.step) && typeof row.order_id === 'string'
    && row.order_no && !Number.isNaN(Date.parse(row.started_at));
  if (!valid) return null;
  return {
    key: row.key,
    process,
    step: row.step,
    order_id: row.order_id,
    order_no: String(row.order_no),
    customer: row.customer ? String(row.customer) : null,
    ref: row.ref ? String(row.ref) : null,
    started_at: row.started_at,
    due_at: row.due_at && !Number.isNaN(Date.parse(row.due_at)) ? row.due_at : null,
    doer_id: doerId,
    done_at: row.done_at && !Number.isNaN(Date.parse(row.done_at)) ? row.done_at : null,
    cancelled: row.cancelled === true,
    synced_at: syncedAt,
  };
}

/** Writes the rows of one flow that changed and cancels its open work that is not among them (ERP migration 20270601003600). */
export async function saveFmsItems(admin, process, items, syncedAt) {
  const { data, error } = await admin.rpc('fms_items_sync', { p_process: process, p_rows: items, p_synced_at: syncedAt });
  if (error) throw error;
  return data;
}

/** The ERP's step rows for orders punched since `from`; finished orders only if changed since `since`. */
export async function fetchFmsFeed({ from, since, process: flow }, fetchImpl = fetch) {
  const { ERP_FMS_URL, ERP_FORWARD_SECRET } = process.env;
  if (!ERP_FMS_URL || !ERP_FORWARD_SECRET) return null;
  const response = await fetchImpl(ERP_FMS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-wa-forward': ERP_FORWARD_SECRET },
    body: JSON.stringify({ from, since, process: flow }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`ERP FMS feed failed with status ${response.status}.`);
  const body = await response.json();
  if (!body?.ok || !Array.isArray(body.steps)) throw new Error('ERP FMS feed returned no steps.');
  return body.steps;
}

/**
 * Alerts owed at `now` for open items, before de-duplication. `anchor` keys each alert, so a changed
 * ETA earns fresh reminders. Windows are bounded so a long outage never floods anyone with stale alerts.
 * @param {{ key: string, step: string, order_no: string, customer?: string | null, ref?: string | null, started_at: string }[]} items
 * @param {Map<string, { name: string, eta_minutes: number, doer_id: string | null, doerName?: string | null }>} steps
 */
export function planFmsAlerts(items, steps, now) {
  const at = now.getTime();
  const alerts = [];
  for (const item of items) {
    const step = steps.get(item.step);
    if (!step) continue;
    const due = dueAt(item, step);
    const base = { key: item.key, step: item.step, stepName: step.name, doerId: doerOf(item, step), doerName: item.doer_id ? null : step.doerName || null, orderNo: item.order_no, customer: item.customer, ref: item.ref, due };
    const sinceStart = at - Date.parse(item.started_at);
    const late = at - Date.parse(due);
    if (sinceStart >= 0 && sinceStart <= assignedLookbackMs) alerts.push({ ...base, stage: 'assigned', anchor: item.started_at });
    if (item.half_day) continue; // no chasing for work due while the doer is away
    if (late < 0 && -late <= dueSoonMs) alerts.push({ ...base, stage: 'due_soon', anchor: due });
    if (late >= 0 && late < overdueWindowMs) alerts.push({ ...base, stage: 'overdue', anchor: due });
    if (late >= escalateAfterMs && late < escalateAfterMs + overdueWindowMs) alerts.push({ ...base, stage: 'escalated', anchor: due });
  }
  return alerts;
}

const headers = {
  assigned: '🆕 {flow} · New pending work',
  due_soon: '⏰ {flow} · Due in 30 minutes',
  overdue: '⚠️ {flow} · Overdue: the ETA has passed',
  escalated: '🚨 {flow} · Still pending 1 hour after the ETA',
};
const stageOrder = ['assigned', 'due_soon', 'overdue', 'escalated'];
const blocksPerSection = 10;

function block(alert, process) {
  const lines = [`Step: ${alert.stepName}`, `${fmsItemLabel(process)}: ${alert.orderNo}${alert.customer ? ` · ${alert.customer}` : ''}`];
  const refLabel = fmsRefLabel(process, alert.step);
  if (alert.ref && refLabel) lines.push(`${refLabel}: ${alert.ref}`);
  lines.push(`Due: ${formatChecklistDueAt(alert.due)}`);
  lines.push(`Doer: ${alert.doerName || 'Not assigned'}`);
  return lines.join('\n');
}

/**
 * One WhatsApp message per recipient. Doers get none (their FMS steps are on their dashboard):
 * EAs get every stage, directors also get the 1-hour escalation.
 * @param {string[]} eaChats
 * @param {string[]} directorChats
 * @param {string} flowTitle e.g. 'Order FMS'
 * @param {string} process e.g. 'sales_order', for the item and ref labels
 * @returns {{ chatId: string, text: string }[]}
 */
export function buildFmsMessages(alerts, eaChats, directorChats, flowTitle = 'FMS', process = 'sales_order') {
  const inbox = new Map();
  const add = (chatId, alert) => {
    if (!chatId) return;
    const stages = inbox.get(chatId) || new Map();
    stages.set(alert.stage, [...(stages.get(alert.stage) || []), block(alert, process)]);
    inbox.set(chatId, stages);
  };
  for (const alert of alerts) {
    const recipients = new Set([...eaChats, ...(alert.stage === 'escalated' ? directorChats : [])]);
    for (const chatId of recipients) add(chatId, alert);
  }
  return [...inbox.entries()].map(([chatId, stages]) => ({
    chatId,
    text: stageOrder.filter((stage) => stages.has(stage)).map((stage) => {
      const blocks = stages.get(stage);
      const shown = blocks.slice(0, blocksPerSection);
      if (blocks.length > shown.length) shown.push(`+${blocks.length - shown.length} more on the ${flowTitle} page`);
      return `${headers[stage].replace('{flow}', flowTitle)}\n\n${shown.join('\n\n')}`;
    }).join('\n\n'),
  }));
}

const maxFmsRows = 15;
const searchable = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * FMS work as assistant text. `boards` are { process, items } with items from loadFmsBoard.
 * summary: open and overdue counts per flow and step. find: the matching rows, most overdue first.
 */
export function formatFmsWork(boards, { action, text, person, status = 'open' } = {}) {
  const words = searchable(text).split(' ').filter(Boolean);
  const wanted = (item) => {
    if (person && item.doerName !== person) return false;
    const fields = searchable([item.order_no, item.customer, item.ref, item.stepName].join(' '));
    if (!words.every((word) => fields.includes(word))) return false;
    if (status === 'all') return true;
    if (status === 'open') return !item.done_at;
    return status === 'done' ? Boolean(item.done_at) : item.status === status;
  };
  const flows = boards.map(({ process, items }) => ({ process, items: items.filter(wanted) })).filter((flow) => flow.items.length);
  const about = [status === 'all' ? '' : status === 'done' ? 'done in the last 7 days' : status, person, text && `"${text}"`].filter(Boolean).join(' · ');
  if (!flows.length) return `📦 FMS${about ? ` · ${about}` : ''}\nNo matching work.`;
  const overdue = (items) => items.filter((item) => item.status === 'overdue').length;
  const count = (items) => `${items.length}${overdue(items) ? ` (${overdue(items)} overdue)` : ''}`;
  if (action === 'summary') {
    return [`📦 FMS · ${about || 'all'}`, ...flows.map(({ process, items }) => {
      const steps = Map.groupBy([...items].sort((left, right) => left.seq - right.seq), (item) => item.stepName);
      return [`*${fmsFlowTitle(process)}: ${count(items)}*`, ...[...steps].map(([name, rows]) => `• ${name}: ${count(rows)}`)].join('\n');
    })].join('\n\n');
  }
  const rows = flows.flatMap((flow) => flow.items).sort((left, right) => Boolean(left.done_at) - Boolean(right.done_at) || Date.parse(left.due_at) - Date.parse(right.due_at));
  const lines = rows.slice(0, maxFmsRows).map((item) => {
    const refLabel = fmsRefLabel(item.process, item.step);
    const when = item.done_at ? `done ${formatChecklistDueAt(item.done_at)}${item.status === 'late' ? ' (late)' : ''}` : `${item.status.replace('_', ' ')}, due ${formatChecklistDueAt(item.due_at)}`;
    return `• ${[item.order_no, item.customer].filter(Boolean).join(' · ')} — ${item.stepName}: ${when} · ${item.doerName || 'no doer set'}${refLabel && item.ref ? ` · ${refLabel} ${item.ref}` : ''}`;
  });
  const more = rows.length > lines.length ? `\n\n+${rows.length - lines.length} more. Name a flow, step, customer or person to narrow it down.` : '';
  return `📦 FMS${about ? ` · ${about}` : ''}\n${count(rows)} ${rows.length === 1 ? 'step' : 'steps'}\n\n${lines.join('\n')}${more}`;
}
