'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import AppShell from '../../components/AppShell';
import { FmsExportDialog } from '../../components/FmsExport';
import { FollowUpEtaDialog, FollowUpEtaNote } from '../../components/FollowUpEta';
import { FilterSelect, InlineError, ListEmpty, ListSkeleton, StatStrip, Surface, SurfaceHeader, Toolbar, ToolbarSearch } from '../../components/Workflow';
import { Icon } from '../../components/Icons';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { getAccessToken } from '../../modules/identity/auth';
import { formatChecklistDueAt } from '../../modules/checklists/checklist-time';
import { fmsItemLabel, fmsRefLabel } from '../../modules/work-model/fms-flows.mjs';

const refreshMs = 60000;
const statusLabels = { pending: 'Pending', overdue: 'Overdue', half_day: 'Half day', done: 'Done on time', late: 'Done late' };
const statusTones = {
  pending: 'bg-muted text-foreground',
  overdue: 'bg-destructive/10 text-destructive',
  half_day: 'bg-amber-100 text-amber-800',
  done: 'bg-brand-soft text-brand-dark',
  late: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
};

async function api(method, body, process) {
  const token = await getAccessToken();
  const response = await fetch(process ? `/api/fms?process=${encodeURIComponent(process)}` : '/api/fms', {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) throw new Error(payload.error || 'FMS request failed.');
  return payload;
}

function StepRow({ step, when, employees, onSaved }) {
  const [doerId, setDoerId] = useState(step.doer_id || '');
  // Minutes in the ETA's unit: whole days open as days, anything else as hours.
  const [unit, setUnit] = useState(step.eta_minutes % 1440 === 0 ? 1440 : 60);
  const [amount, setAmount] = useState(String(step.eta_minutes / unit));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const etaMinutes = Math.round(Number(amount) * unit);
  const changed = doerId !== (step.doer_id || '') || etaMinutes !== step.eta_minutes;
  async function save() {
    setBusy(true);
    setError('');
    try {
      await api('PATCH', { process: step.process, code: step.code, doer_id: doerId || null, eta_minutes: etaMinutes });
      await onSaved();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  }
  return <div className="grid gap-2 border-b border-border px-4 py-3 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_220px_190px_auto] sm:items-center">
    <span className="text-[14.5px] font-medium">{step.seq}. {step.name}</span>
    <label className="flex items-center gap-2 text-[14px]"><span className="text-muted-foreground sm:sr-only">Doer</span>
      <select className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-[14px]" value={doerId} onChange={(event) => setDoerId(event.target.value)} aria-label={`Doer for ${step.name}`}>
        <option value="">Not assigned</option>
        {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
      </select>
    </label>
    {when ? <div className="text-[14px]"><span className="text-muted-foreground">ETA</span> {when}</div> : <div className="flex items-center gap-2 text-[14px]"><span className="text-muted-foreground">ETA</span>
      <input type="number" min="0.1" max={43200 / unit} step="0.5" className="h-8 w-20 rounded-md border border-input bg-background px-2 text-[14px]" value={amount} onChange={(event) => setAmount(event.target.value)} aria-label={`ETA for ${step.name}`} />
      <select className="h-8 rounded-md border border-input bg-background px-2 text-[14px]" value={unit} onChange={(event) => setUnit(Number(event.target.value))} aria-label={`ETA unit for ${step.name}`}>
        <option value={60}>hours</option>
        <option value={1440}>days</option>
      </select>
    </div>}
    <Button size="sm" className="h-8" disabled={!changed || busy || !(etaMinutes > 0)} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button>
    {error && <p className="text-[13px] text-destructive sm:col-span-4" role="alert">{error}</p>}
  </div>;
}

export default function FmsView({ flow, initialData }) {
  const [data, setData] = useState(initialData);
  const [error, setError] = useState('');
  const [view, setView] = useState('open');
  const [step, setStep] = useState('all');
  const [search, setSearch] = useState('');
  const [followUpWork, setFollowUpWork] = useState(null);
  const [tickedKeys, setTickedKeys] = useState(() => new Set());
  const [exportOpen, setExportOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api('GET', null, flow.process));
      setError('');
    } catch (loadError) {
      setError(loadError.message);
    }
  }, [flow.process]);

  useEffect(() => {
    if (!initialData) load();
    const timer = window.setInterval(load, refreshMs);
    return () => window.clearInterval(timer);
  }, [initialData, load]);

  const items = useMemo(() => data?.items || [], [data]);
  const shown = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items
      .filter((item) => (view === 'open' ? !item.done_at : ['overdue', 'half_day'].includes(view) ? item.status === view : ['done', 'late'].includes(item.status)))
      .filter((item) => step === 'all' || item.step === step)
      .filter((item) => !query || [item.order_no, item.customer, item.ref].some((value) => value?.toLowerCase().includes(query)))
      .sort((a, b) => (view === 'done' ? Date.parse(b.done_at) - Date.parse(a.done_at) : Date.parse(a.due_at) - Date.parse(b.due_at)));
  }, [items, view, step, search]);

  // Only ticks on rows that are shown count, so a filter never exports hidden work.
  const ticked = shown.filter((item) => tickedKeys.has(item.key));
  const allTicked = shown.length > 0 && ticked.length === shown.length;
  function toggleTick(key) {
    setTickedKeys((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  const finished = items.filter((item) => ['done', 'late'].includes(item.status));
  const onTime = finished.length ? Math.round((100 * finished.filter((item) => item.status === 'done').length) / finished.length) : null;

  return <AppShell title={flow.title} description={flow.description}>
    {!data ? (error ? <Surface><InlineError message={error} onRetry={load} /></Surface> : <ListSkeleton label={`Loading ${flow.title}…`} />) : <>
      <StatStrip items={[
        { label: 'Open', value: items.filter((item) => !item.done_at).length, status: 'pending' },
        { label: 'Overdue', value: items.filter((item) => item.status === 'overdue').length, status: 'overdue', tone: 'danger' },
        { label: 'Done (7 days)', value: finished.length, status: 'completed' },
        { label: 'On time (7 days)', value: onTime === null ? '–' : `${onTime}%`, icon: 'clock' },
      ]} />

      {/* Lead follow-ups bring their own doer (the lead's BDM) and due time from the ERP: nothing to set here. */}
      {!flow.perItem && <Surface>
        <SurfaceHeader title="Steps and doers" description="Changes apply to open work at once. Doers see their steps on their dashboard. EAs get WhatsApp alerts for new work, 30 minutes before the ETA and when overdue; directors also hear 1 hour after the ETA." />
        {data.steps.map((row) => <StepRow key={`${row.process}|${row.code}|${row.doer_id}|${row.eta_minutes}`} step={row} when={flow.stepWhen?.[row.code]} employees={data.employees} onSaved={load} />)}
      </Surface>}

      <Surface>
        <InlineError message={error} onRetry={load} />
        <Toolbar search={<ToolbarSearch value={search} onChange={setSearch} placeholder={`Search ${fmsItemLabel(flow.process).toLowerCase()}, details`} />}>
          <FilterSelect label="Show" value={view} onChange={setView}><option value="open">Open</option><option value="overdue">Overdue</option><option value="half_day">Half day</option><option value="done">Done (7 days)</option></FilterSelect>
          <FilterSelect label="Step" value={step} onChange={setStep}><option value="all">All steps</option>{data.steps.map((row) => <option key={row.code} value={row.code}>{row.name}</option>)}</FilterSelect>
          <span className="flex shrink-0 items-center gap-2 sm:ml-auto">
            {ticked.length > 0 && <span className="text-[14px] whitespace-nowrap" role="status">{ticked.length} ticked <button type="button" className="px-1 py-1 font-medium underline underline-offset-2 hover:no-underline" onClick={() => setTickedKeys(new Set())}>Clear</button></span>}
            <Button variant="outline" size="sm" className="h-8 gap-1.5" disabled={!shown.length} onClick={() => setExportOpen(true)}><Icon name="download" size={15} />Export</Button>
          </span>
        </Toolbar>
        {!shown.length ? <ListEmpty title={view === 'done' ? 'Nothing finished in the last 7 days' : 'No open work'} description="New work from the ERP appears here within a minute." /> : <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-[14px]">
            <thead className="border-b border-border text-[13px] text-muted-foreground"><tr>
              <th className="w-10 py-2 pl-4"><input type="checkbox" className="block size-4 accent-[var(--brand)]" aria-label="Tick all shown work" checked={allTicked} onChange={() => setTickedKeys(new Set(allTicked ? [] : shown.map((item) => item.key)))} /></th>
              <th className="px-2 py-2 font-medium">{fmsItemLabel(flow.process)}</th><th className="px-2 py-2 font-medium">Step</th><th className="px-2 py-2 font-medium">Doer</th>
              <th className="px-2 py-2 font-medium">Started</th><th className="px-2 py-2 font-medium">Due</th><th className="px-2 py-2 font-medium">{view === 'done' ? 'Done' : 'Status'}</th>{view !== 'done' && <th className="px-2 py-2"><span className="sr-only">Actions</span></th>}
            </tr></thead>
            <tbody>{shown.map((item) => <tr key={item.key} className="border-b border-border last:border-b-0">
              <td className="py-2.5 pl-4"><input type="checkbox" className="block size-4 accent-[var(--brand)]" aria-label={`Tick ${item.stepName}, ${item.order_no}`} checked={tickedKeys.has(item.key)} onChange={() => toggleTick(item.key)} /></td>
              <td className="px-2 py-2.5"><a className="font-medium underline underline-offset-2 hover:no-underline" href={`/api/fms/open?key=${encodeURIComponent(item.key)}`} target="_blank" rel="noopener noreferrer" title="Open in ERP">{item.order_no}<span className="sr-only"> (opens in the ERP, new tab)</span></a><div className="max-w-[260px] truncate text-[13px] text-muted-foreground">{item.customer}{item.ref && fmsRefLabel(flow.process, item.step) ? ` · ${fmsRefLabel(flow.process, item.step)} ${item.ref}` : ''}</div></td>
              <td className="px-2 py-2.5">{item.stepName}</td>
              <td className="px-2 py-2.5">{item.doerName || <span className="text-muted-foreground">Not assigned</span>}</td>
              <td className="px-2 py-2.5 whitespace-nowrap">{formatChecklistDueAt(item.started_at)}</td>
              <td className="max-w-[240px] px-2 py-2.5 whitespace-nowrap">{formatChecklistDueAt(item.due_at)}<FollowUpEtaNote followUp={item.etaFollowUp} /></td>
              <td className="px-2 py-2.5 whitespace-nowrap">
                <span className={cn('inline-flex rounded-full px-2 py-0.5 text-[12.5px] font-medium', statusTones[item.status])}>{statusLabels[item.status]}</span>
                {item.done_at && item.half_day && <div className="text-[12.5px] text-muted-foreground">Due on a half day</div>}
                {item.done_at && <div className="text-[12.5px] text-muted-foreground">{formatChecklistDueAt(item.done_at)}</div>}
              </td>
              {view !== 'done' && <td className="px-2 py-2.5 text-right"><Button variant="outline" size="sm" className="h-8" onClick={() => setFollowUpWork({ kind: 'fms', id: item.key, title: `${item.stepName} · ${item.order_no}`, etaFollowUp: item.etaFollowUp })}>Follow up</Button></td>}
            </tr>)}</tbody>
          </table>
        </div>}
      </Surface>
      {exportOpen && <FmsExportDialog items={shown} ticked={ticked} onClose={() => setExportOpen(false)} />}
      {followUpWork && <FollowUpEtaDialog work={followUpWork} onClose={() => setFollowUpWork(null)} onSaved={() => { setFollowUpWork(null); load(); }} />}
    </>}
  </AppShell>;
}
