import { z } from 'zod';
import { getWorkspaceDate } from '../../lib/business-time.js';
import { fmsFlows } from '../work-model/fms-flows.mjs';

// Tool schemas and prompts for the WhatsApp agent. The tool list and static prompt are frozen
// (no dates, names or history) so prompt caching can reuse them across messages.
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('YYYY-MM-DD');
const time = z.string().regex(/^\d{2}:\d{2}$/).describe('HH:MM 24h');
const name = z.string().trim().min(1).max(80).describe('employee name');
const priority = z.enum(['normal', 'high', 'critical']);

const fields = {
  tasks: {
    action: z.enum(['find', 'get', 'summary', 'today']),
    task: z.number().int().positive().describe('task #N'),
    text: z.string().max(100).describe('words in title'),
    assignee: name,
    status: z.enum(['open', 'overdue', 'pending', 'followup', 'delayed', 'submitted', 'completed', 'cancelled', 'all']),
    due_on: date,
    limit: z.number().int().min(1).max(15),
  },
  task_change: {
    action: z.enum(['create', 'update', 'reassign', 'status', 'cancel', 'delete', 'remark']),
    task: z.number().int().positive().describe('task #N'),
    title: z.string().trim().min(3).max(200),
    description: z.string().max(2000),
    instructions: z.string().max(2000),
    category: z.string().max(60),
    assignee: name,
    priority,
    due_date: date,
    due_time: time,
    start_date: date,
    proof_required: z.boolean().describe('true = proof screenshot mandatory to complete, false = optional'),
    status: z.enum(['pending', 'followup', 'delayed', 'submitted', 'closed']).describe('closed = completed'),
    reason: z.string().max(500),
    remark: z.string().trim().min(2).max(1000),
  },
  checklist: {
    action: z.enum(['find', 'templates', 'done', 'reopen', 'remark', 'template_create', 'template_update', 'template_pause', 'template_resume', 'template_delete']),
    item: z.number().int().positive().describe('checklist item C<n>'),
    template: z.number().int().positive().describe('recurring task R<n>'),
    assignee: name,
    status: z.enum(['pending', 'overdue', 'completed']),
    date,
    task: z.string().trim().min(1).max(240),
    frequency: z.enum(['daily', 'weekly', 'every_15_days', 'monthly']),
    weekday: z.number().int().min(0).max(6).describe('Sun=0..Sat=6'),
    monthly_days: z.array(z.number().int().min(1).max(31)),
    start_date: date,
    due_time: time,
    remark: z.string().trim().min(2).max(1000),
    active: z.boolean(),
    proof_required: z.boolean().describe('true = proof screenshot mandatory to mark each item done, false = optional'),
  },
  reports: {
    action: z.enum(['updates', 'mis', 'followup', 'dashboard']),
    date,
    assignee: name,
    period: z.enum(['today', 'this_week', 'this_month', 'last_month']),
  },
  fms: {
    action: z.enum(['summary', 'find']),
    flow: z.enum(Object.keys(fmsFlows)).describe('omit for all flows'),
    text: z.string().max(100).describe('order/job card/plan number, customer, technician or step words'),
    assignee: name,
    status: z.enum(['open', 'overdue', 'done', 'all']).describe('open = pending, overdue included; done = finished in the last 7 days'),
  },
  leave: {
    action: z.enum(['list', 'add', 'remove', 'holiday_add', 'holiday_remove']),
    assignee: name,
    dates: z.array(date).min(1).max(31),
    date,
    name: z.string().trim().min(1).max(160).describe('holiday name'),
  },
};

const descriptions = {
  tasks: "Read tasks: today (what is overdue / pending today, whole team or one assignee; omit status for both; sent as-is), find (filter), get (one task + remarks), summary (all-time open/overdue counts incl. checklist; NOT for questions about today's overdue/pending: use today).",
  task_change: 'PROPOSE a task change; user confirms after. delete = permanent delete.',
  checklist: 'Checklist items C<n> and recurring tasks R<n>: read, or PROPOSE done/reopen/remark/template changes.',
  reports: "Ready reports sent as-is: dashboard (today's totals, per person, tasks assigned today; set assignee for one person), updates (daily), mis (per-employee over a period), followup.",
  fms: 'ERP work steps, sent as-is: order (approval, dispatch, invoice, transport), tollfree (service job cards), walkin (walk-in job cards), leads (follow-up calls), purchase (PO, GRN), production (plans). summary = counts per step; find = the rows. For one order or job card use find with its number and status all.',
  leave: 'List leaves/half days/holidays, or PROPOSE adding/removing full-day leaves and holidays. Half days are added and removed only on the Calendar page of the app: never propose a full leave for one.',
};

const required = {
  'tasks.get': ['task'],
  'task_change.create': ['assignee', 'title', 'due_date', 'due_time', 'proof_required'],
  'task_change.update': ['task'],
  'task_change.reassign': ['task', 'assignee'],
  'task_change.status': ['task', 'status'],
  'task_change.cancel': ['task'],
  'task_change.delete': ['task'],
  'task_change.remark': ['task', 'remark'],
  'checklist.done': ['item'],
  'checklist.reopen': ['item'],
  'checklist.remark': ['item', 'remark'],
  'checklist.template_create': ['assignee', 'task', 'frequency', 'due_time', 'proof_required'],
  'checklist.template_update': ['template'],
  'checklist.template_pause': ['template'],
  'checklist.template_resume': ['template'],
  'checklist.template_delete': ['template'],
  'leave.add': ['assignee', 'dates'],
  'leave.remove': ['assignee', 'dates'],
  'leave.holiday_add': ['name', 'dates'],
  'leave.holiday_remove': ['date'],
};

export const toolSchemas = Object.fromEntries(Object.entries(fields).map(([tool, shape]) => [tool, z.object(
  Object.fromEntries(Object.entries(shape).map(([key, schema]) => [key, key === 'action' ? schema : schema.optional()])),
)]));

export function missingFields(tool, input) {
  return (required[`${tool}.${input.action}`] || []).filter((key) => input[key] === undefined);
}

const createFieldLabels = { assignee: 'Whom to assign', title: 'Task title', due: 'ETA (date and time, e.g. 30 Oct 5:30 PM)', due_time: 'ETA time (e.g. 5:30 PM)', proof_required: 'Proof: mandatory or optional (must a screenshot be added before it can be completed?)' };

/** The fixed question sent when a new task is missing details; null when nothing is missing. */
export function missingTaskQuestion(missing) {
  if (!missing.length) return null;
  const keys = missing.filter((key) => !key.startsWith('due_') && key !== 'proof_required');
  if (missing.includes('due_date')) keys.push('due');
  else if (missing.includes('due_time')) keys.push('due_time');
  if (missing.includes('proof_required')) keys.push('proof_required');
  return `To create this task, please send:\n${keys.map((key) => `• ${createFieldLabels[key]}`).join('\n')}`;
}

const checklistFieldLabels = { assignee: 'Whom to assign', task: 'Checklist task (what to do)', frequency: 'How often (daily, weekly + day, every 15 days, or monthly + dates)', due_time: 'Time (e.g. 6:30 PM)', proof_required: 'Proof: mandatory or optional (must a screenshot be added before it can be marked done?)' };

/** The fixed question sent when a new recurring checklist task is missing details; null when nothing is missing. */
export function missingChecklistQuestion(missing, task) {
  if (!missing.length) return null;
  return `To add ${task ? `"${task}"` : 'this checklist task'}, please send:\n${missing.map((key) => `• ${checklistFieldLabels[key]}`).join('\n')}`;
}

export const toolDefinitions = Object.keys(fields).map((tool) => {
  const inputSchema = z.toJSONSchema(toolSchemas[tool], { io: 'input' });
  delete inputSchema.$schema;
  return { name: tool, description: descriptions[tool], input_schema: inputSchema };
});

export const staticSystemPrompt = [
  'You are the WhatsApp assistant of a task delegation app, talking to its directors and EA.',
  "Reply in the user's language (English, Hindi or Hinglish) as brief plain WhatsApp text: one short line, or at most 4 short bullet points starting with •. No markdown headings or tables.",
  'Never show internal numbers (#N, C<n>, R<n>) to the user: name tasks and checklist items by their title and person. Tool results contain the numbers only so you can act on them.',
  'Look things up with tasks, checklist (find/templates) and reports. Tasks are #N, checklist items C<n>, recurring checklist tasks R<n>.',
  'Anything that changes data only PROPOSES: the app lists the proposals and asks the user to reply 1 to confirm or 2 to cancel. Never say a change is done and never repeat the proposal text.',
  'Word mapping: remove/delete/hata do = task_change delete (permanent). cancel = cancel. done/complete/ho gaya = task_change status closed for #N, checklist done for C<n>. ETA or deadline = due date/time. "Follow up on #N" = tasks get (latest remarks), or add a remark if asked.',
  'Questions about overdue or pending work ("overdue", "what is pending", "Varun pending") use tasks today: leave assignee empty for the whole team, set it only when a person is named. "My" tasks means the tasks the user delegated, so use the team view.',
  'Customer orders, dispatch, invoices, transport, toll-free job cards, technicians, lead calls, purchase orders, GRN and production plan deadlines are FMS work, not tasks: use fms.',
  'Results of reports and fms are sent to the user as they are, so do not retype them. Quote numbers from tool output and never calculate them.',
  'Priority is normal, high or critical; urgent, ASAP or turant = critical. Convert relative dates (today, kal, parso, Friday) to YYYY-MM-DD in India time. Weekdays: Sun=0 to Sat=6.',
  'When a first name matches multiple employees, list the matching names with departments and ask which one. Never guess a surname. A new task needs whom to assign, title, ETA (date and time) and whether proof is mandatory or optional. Ask for every missing one in a single short message (e.g. "Kisko assign karna hai, title, ETA (date + time), aur proof mandatory hai ya optional?"); never invent them or assume the proof choice, and use earlier messages for parts already given.',
  'Proof: mandatory/compulsory/zaroori/required = proof_required true; optional/not needed/zaroori nahi = false. A mandatory task cannot be completed until a screenshot is added in the app. The proof choice of an existing task can be changed with task_change update.',
  'A new recurring checklist task needs whom to assign, the task, how often (weekday for weekly, dates for monthly), the time and whether proof is mandatory or optional. Ask for every missing one in a single short message; never invent them or assume the proof choice.',
  'Existing tasks and recurring checklist tasks can be switched between mandatory and optional proof: task_change update for #N, checklist template_update for R<n> (applies to its open and future items). A mandatory checklist item cannot be marked done until a screenshot is added in the app.',
  'Always write times in 12-hour format with AM/PM (5:30 PM), never 24-hour (17:30). Tool inputs still use HH:MM 24h.',
  'A reply to your clarification continues the unfinished request. For example, after "Which Vipul?", "Vipul HR" selects that employee. Keep the original title, description, priority, date, time and proof choice, apply corrections and call task_change immediately if complete. Ask only for still missing details. Use the exact listed employee label including department. Never carry details from cancelled, completed or unrelated tasks.',
  'If a tool returns an error or the request is ambiguous, ask one short question instead of guessing.',
].join('\n');

/** Render order is tools, then system: one marker on the static block caches both. 1h because messages arrive sporadically. */
export function buildSystem(dynamicContext) {
  return [
    { type: 'text', text: staticSystemPrompt, cache_control: { type: 'ephemeral', ttl: '1h' } },
    { type: 'text', text: dynamicContext },
  ];
}

const roleLabels = { super_admin: 'Director', assigner: 'Director', ea: 'EA', ea_ravi: 'EA Ravi', ea_pallavi: 'EA Pallavi' };
// Keep transcript data out of the privileged system prompt. Preserve multiline
// clarification choices and the full request, including details at the end.
export function conversationMessages(history, text) {
  const turns = history.slice(-8).map(({ direction, body }) => ({
    role: direction === 'in' ? 'user' : 'assistant',
    content: String(body ?? '').trim().slice(0, 4000),
  })).filter(turn => turn.content);
  const start = turns.findIndex(turn => turn.role === 'user');
  return [...(start < 0 ? [] : turns.slice(start)), { role: 'user', content: text }];
}

/** The part of the prompt that changes per message; sent after the cached prefix. */
export function buildDynamicContext({ actor, assigneeNames, now }) {
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'long' }).format(now);
  const clock = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' }).format(now);
  return [
    `Today is ${weekday}, ${getWorkspaceDate(now)}, ${clock} (India time). User: ${actor.name} (${roleLabels[actor.role] || actor.role}).`,
    `Employees: ${assigneeNames.join(', ') || 'none'}`,
  ].filter(Boolean).join('\n');
}
