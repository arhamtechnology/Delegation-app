'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { getWorkspaceDate } from '../lib/business-time';
import { downloadReport } from '../lib/export-file.mjs';
import { filterFmsRows, fmsExportGroups, fmsWorkColumns, getFmsTables } from '../modules/work/export-tables.mjs';
import { Icon } from './Icons';
import { Spinner } from './Loader';
import { Modal } from './UI';

const formats = [['xlsx', 'Excel'], ['pdf', 'PDF']];
const columnsKey = 'fms-export-columns-off';
const boxClass = 'size-4 shrink-0 accent-[var(--brand)]';

function readColumnsOff() {
  try { return new Set(JSON.parse(localStorage.getItem(columnsKey)) || []); } catch { return new Set(); }
}

function saveColumnsOff(off) {
  try { localStorage.setItem(columnsKey, JSON.stringify([...off])); } catch { /* private mode: the choice is not remembered */ }
}

function TickGroup({ title, options, off, onChange, disabled }) {
  function toggle(key) {
    const next = new Set(off);
    if (!next.delete(key)) next.add(key);
    onChange(next);
  }
  return <fieldset className="mb-4 min-w-0" disabled={disabled}>
    <legend className="sr-only">{title}</legend>
    <div className="mb-1 flex items-center justify-between gap-3 text-[13.5px]">
      <span className="font-semibold" aria-hidden="true">{title} ({options.filter(({ key }) => !off.has(key)).length}/{options.length})</span>
      <span className="flex gap-1">
        <button type="button" className="px-2 py-1 font-medium underline underline-offset-2 hover:no-underline" onClick={() => onChange(new Set())}>All<span className="sr-only"> {title}</span></button>
        <button type="button" className="px-2 py-1 font-medium underline underline-offset-2 hover:no-underline" onClick={() => onChange(new Set(options.map(({ key }) => key)))}>None<span className="sr-only"> {title}</span></button>
      </span>
    </div>
    <div className="grid grid-cols-2 gap-x-3 rounded-lg border border-border px-3 py-1.5 sm:grid-cols-3">
      {options.map(({ key, label, count }) => <label key={key} className="flex min-h-8 min-w-0 cursor-pointer items-center gap-2 text-[14px] max-sm:min-h-11">
        <input type="checkbox" className={boxClass} checked={!off.has(key)} onChange={() => toggle(key)} />
        <span className="min-w-0 truncate" title={label}>{label}</span>
        {count !== undefined && <span className="text-[13px] text-muted-foreground tabular-nums">{count}</span>}
      </label>)}
    </div>
  </fieldset>;
}

function ExportForm({ items, ticked, initialOff, onBusy, onClose }) {
  const [scope, setScope] = useState(ticked.length ? 'ticked' : 'all');
  const [off, setOff] = useState(() => Object.fromEntries(fmsExportGroups.map(({ id }) => [id, new Set(initialOff?.(id, items) || [])])));
  const [columnsOff, setColumnsOff] = useState(readColumnsOff);
  const [byDoer, setByDoer] = useState(false);
  const [exporting, setExporting] = useState('');
  const [error, setError] = useState('');
  const tickedOnly = scope === 'ticked';
  const rows = tickedOnly ? ticked : filterFmsRows(items, off);
  const columns = fmsWorkColumns.filter(({ key }) => !columnsOff.has(key));

  // Each count respects the other groups' ticks, so it is what ticking the box adds.
  const groups = fmsExportGroups.map((group) => {
    const counted = filterFmsRows(items, { ...off, [group.id]: new Set() });
    const labels = new Map(items.map((item) => [group.key(item), group.label(item)]));
    const options = [...labels].map(([key, label]) => ({ key, label, count: counted.filter((item) => group.key(item) === key).length }));
    return { ...group, options: group.order ? options.sort((a, b) => group.order.indexOf(a.key) - group.order.indexOf(b.key)) : options.sort((a, b) => a.label.localeCompare(b.label)) };
  });

  async function run(format) {
    setExporting(format);
    onBusy(true);
    setError('');
    try {
      const details = tickedOnly ? [`Ticked tasks: ${rows.length}`] : [`Tasks: ${rows.length}`, ...groups.map(({ title, options, id }) => {
        const chosen = options.filter(({ key }) => !off[id].has(key));
        return `${title}: ${chosen.length === options.length && chosen.length > 1 ? 'All' : chosen.map(({ label }) => label).join(', ')}`;
      })];
      await downloadReport({ title: 'FMS tasks', fileName: `fms-tasks-${getWorkspaceDate(new Date())}`, pagePerTable: byDoer, details, tables: getFmsTables(rows, columns, byDoer) }, format);
      saveColumnsOff(columnsOff);
      onBusy(false);
      onClose();
    } catch (exportError) {
      console.error('FMS export failed.', { message: exportError?.message });
      setError(exportError?.message || 'The export could not be created. Please try again.');
      setExporting('');
      onBusy(false);
    }
  }

  const busy = Boolean(exporting);
  return <div className="modal-form">
    {ticked.length > 0 && <fieldset className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-[14px]" disabled={busy}>
      <legend className="mb-1 text-[13.5px] font-semibold">Tasks</legend>
      {[['ticked', `Ticked (${ticked.length})`], ['all', `All shown (${items.length})`]].map(([value, label]) => <label key={value} className="flex min-h-8 cursor-pointer items-center gap-2 max-sm:min-h-11"><input type="radio" name="fms-export-scope" className="accent-[var(--brand)]" checked={scope === value} onChange={() => setScope(value)} />{label}</label>)}
    </fieldset>}
    {!tickedOnly && groups.filter(({ options }) => options.length > 1).map(({ id, title, options }) => <TickGroup key={id} title={title} options={options} off={off[id]} disabled={busy} onChange={(next) => setOff((current) => ({ ...current, [id]: next }))} />)}
    <TickGroup title="Details" options={fmsWorkColumns} off={columnsOff} disabled={busy} onChange={setColumnsOff} />
    <label className="flex min-h-8 cursor-pointer items-center gap-2 text-[14px] max-sm:min-h-11"><input type="checkbox" className={boxClass} checked={byDoer} disabled={busy} onChange={(event) => setByDoer(event.target.checked)} />Separate sheet for each doer</label>
    {error && <div className="form-error" role="alert"><Icon name="warning" size={16} />{error}</div>}
    <div className="modal-actions items-center">
      <span className="mr-auto text-[14px] text-muted-foreground tabular-nums" role="status">{rows.length} task{rows.length === 1 ? '' : 's'}</span>
      {formats.map(([format, label]) => <Button key={format} variant={format === 'pdf' ? 'outline' : 'default'} disabled={busy || !rows.length || !columns.length} onClick={() => run(format)}>{exporting === format ? <><Spinner />Exporting…</> : <><Icon name="download" size={15} />{label}</>}</Button>)}
    </div>
  </div>;
}

/**
 * Export of FMS tasks: tick doers, flows, statuses and details, or only the rows ticked on the page.
 * items: rows from loadFmsBoard, null while loading. ticked: the ticked ones. initialOff(groupId, items): keys that start unticked.
 */
export function FmsExportDialog({ items, ticked = [], initialOff, error, onRetry, onClose }) {
  const [busy, setBusy] = useState(false);
  return <Modal open wide title="Export FMS tasks" description="Done work covers the last 7 days." onClose={() => { if (!busy) onClose(); }}>
    {error ? <div className="form-error" role="alert"><Icon name="warning" size={16} />{error}<Button variant="outline" size="sm" className="ml-auto" onClick={onRetry}>Try again</Button></div>
      : !items ? <p className="flex items-center gap-2 py-6 text-[14px] text-muted-foreground" role="status"><Spinner />Loading FMS tasks…</p>
        : <ExportForm items={items} ticked={ticked} initialOff={initialOff} onBusy={setBusy} onClose={onClose} />}
  </Modal>;
}
