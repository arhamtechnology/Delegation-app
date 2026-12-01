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
};

const flowOf = (process) => Object.values(fmsFlows).find((flow) => flow.process === process);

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
