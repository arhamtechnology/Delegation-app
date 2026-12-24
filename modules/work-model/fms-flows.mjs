import { getWorkspaceDate } from '../../lib/business-time.js';

// FMS flows, one per ERP cycle. Each shows as an item under FMS in the sidebar at /fms/<slug>.
// Add a flow: a row in fms_processes with its steps, an ERP feed, then an entry here and in the sidebar.
// feed: the ERP function in the shared database that lists the flow's rows; without one the rows come over HTTP from fms-feed.
// when and who: the FMS dashboard's wording where a step's own ETA or doer does not apply; stepWhen: the same for single steps.
// itemLabel names what one row tracks; ref (an ERP value per step) is shown as "<refLabel> <ref>".
export const fmsFlows = {
  order: {
    process: 'sales_order',
    title: 'Order FMS',
    description: 'The order cycle from the ERP: punching and approval, dispatch, invoice and transport, against each step\'s ETA.',
    itemLabel: 'Order',
    refLabels: { invoice: 'Dispatch', transport: 'Invoice' },
  },
  tollfree: {
    process: 'service_tollfree',
    title: 'Toll-Free FMS',
    description: 'Toll-free job cards from the ERP: technician, parts, resolution, customer call, parts return, claim and payment, against each step\'s ETA.',
    itemLabel: 'Job card',
    refLabel: 'Technician',
    // Only payments carry due_at: the day after the claim's billing cycle (1st to 15th, 16th to month end) ends. They can be paid before it.
    dueIsDeadline: true,
    stepWhen: { payment: '1 day after billing cycle' },
  },
  walkin: {
    process: 'service_walkin',
    title: 'Walk-In FMS',
    description: 'Walk-in job cards from the ERP, made at the city office or the factory: factory receipt, technician, parts, resolution, dispatch, delivery and customer call, against each step\'s ETA.',
    itemLabel: 'Job card',
    refLabel: 'Made at',
    feed: 'fms_walkin_feed',
  },
  leads: {
    process: 'lead_follow_up',
    title: 'Leads FMS',
    description: 'ERP lead follow-up calls by shop, due at the date and time the BDM picked. Each lead\'s BDM gets an app notification 5 minutes before the call is due.',
    itemLabel: 'Shop',
    refLabel: 'Salesperson',
    // Each item has its own doer (the lead's BDM) and due time; no WhatsApp alerts.
    perItem: true,
    when: 'Date the BDM picked',
    who: 'Each lead\'s BDM',
    whatsapp: false,
  },
  purchase: {
    process: 'purchase',
    title: 'Purchase FMS',
    description: 'ERP purchases: a PO for every indent within 24 hours, then the GRN against that PO within 7 days.',
    itemLabel: 'Document',
    refLabels: { po: 'Indent by', po_partial: 'Indent by', grn: 'Indent', grn_partial: 'Indent' },
    feed: 'fms_purchase_feed',
  },
  production: {
    process: 'production',
    title: 'Production FMS',
    description: 'Pending ERP production plans with the person responsible for each section, due at 6 PM on the plan\'s target date.',
    itemLabel: 'Plan',
    refLabel: 'Planned by',
    feed: 'fms_production_feed',
    // due_at is a deadline: the plan is worked on before that day.
    dueIsDeadline: true,
    when: 'Target date, 6 PM',
  },
};

const flowOf = (process) => Object.values(fmsFlows).find((flow) => flow.process === process);

export const fmsFlowOf = flowOf;

export function fmsFlowTitle(process) {
  return flowOf(process)?.title || 'FMS';
}

export function fmsItemLabel(process) {
  return flowOf(process)?.itemLabel || 'Order';
}

/** The label for an item's ref, or null when the step's ref is not shown. */
export function fmsRefLabel(process, step) {
  const flow = flowOf(process);
  return flow?.refLabels?.[step] ?? flow?.refLabel ?? null;
}

/** A step's ETA in words: "2 hours", "4 days". */
export function formatFmsEta(minutes) {
  const [size, unit] = minutes % 1440 === 0 ? [1440, 'day'] : minutes >= 60 ? [60, 'hour'] : [1, 'minute'];
  const count = Math.round((minutes / size) * 10) / 10;
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

/** How late work is, in its largest whole unit: "3 days late". */
export function formatFmsLate(dueAt, now) {
  const minutes = Math.max(1, Math.floor((now.getTime() - Date.parse(dueAt)) / 60000));
  const [size, unit] = minutes >= 1440 ? [1440, 'day'] : minutes >= 60 ? [60, 'hour'] : [1, 'minute'];
  const count = Math.floor(minutes / size);
  return `${count} ${unit}${count === 1 ? '' : 's'} late`;
}

/**
 * True for open work the ERP scheduled for a later day (a lead follow-up the BDM set for a future date):
 * it belongs on that day's dashboard, not today's. Steps without their own due time, and flows whose due time
 * is a deadline (production plans, technician payments), are actionable now, and so is work someone gave a follow-up deadline.
 * @param {string} today workspace date, YYYY-MM-DD
 */
export const isScheduledLater = (item, today) => !item.done_at && !item.follow_up_due_at && Boolean(item.due_at) && !flowOf(item.process)?.dueIsDeadline && getWorkspaceDate(new Date(item.due_at)) > today;
