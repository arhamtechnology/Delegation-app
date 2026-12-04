import { getWorkspaceDate } from '../../lib/business-time.js';

// FMS flows, one per ERP cycle. Each shows as an item under FMS in the sidebar at /fms/<slug>.
// Add a flow: a row in fms_processes with its steps, an ERP feed, then an entry here and in the sidebar.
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
  },
  leads: {
    process: 'lead_follow_up',
    title: 'Leads FMS',
    description: 'ERP lead follow-up calls by shop, due at the date and time the BDM picked. Each lead\'s BDM gets an app notification 5 minutes before the call is due.',
    itemLabel: 'Shop',
    refLabel: 'Salesperson',
    // Each item has its own doer (the lead's BDM) and due time; no WhatsApp alerts.
    perItem: true,
    whatsapp: false,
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

/**
 * True for open work the ERP scheduled for a later day (a lead follow-up the BDM set for a future date):
 * it belongs on that day's dashboard, not today's. Steps without their own due time are actionable now.
 * @param {string} today workspace date, YYYY-MM-DD
 */
export const isScheduledLater = (item, today) => !item.done_at && Boolean(item.due_at) && getWorkspaceDate(new Date(item.due_at)) > today;
