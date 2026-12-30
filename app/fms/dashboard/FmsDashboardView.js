'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import AppShell from '../../../components/AppShell';
import { FmsExportDialog } from '../../../components/FmsExport';
import { FollowUpEtaNote } from '../../../components/FollowUpEta';
import { FilterSelect, InlineError, ListEmpty, ListGroup, ListSkeleton, PersonChip, StatStrip, Surface, SurfaceHeader, Toolbar } from '../../../components/Workflow';
import { Icon } from '../../../components/Icons';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { getAccessToken } from '../../../modules/identity/auth';
import { formatChecklistDueAt } from '../../../modules/checklists/checklist-time';
import { fmsExportGroups } from '../../../modules/work/export-tables.mjs';
import { fmsFlows, fmsRefLabel, formatFmsEta, formatFmsLate } from '../../../modules/work-model/fms-flows.mjs';

const refreshMs = 60000;
const unassigned = 'none';

async function fetchFms(path) {
  const token = await getAccessToken({ read: true });
  const response = await fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) throw new Error(payload.error || 'FMS could not be loaded.');
  return payload;
}

const whoOf = (flow, step) => flow.who || step.doerName;
const whenOf = (flow, step) => flow.when || flow.stepWhen?.[step.code] || `Within ${formatFmsEta(step.eta_minutes)}`;

function Who({ flow, step }) {
  if (flow.who) return flow.who;
  return step.doerName ? <PersonChip name={step.doerName} className="max-w-full" /> : <span className="text-muted-foreground">Not assigned</span>;
}

function PanelItem({ item, flow, now }) {
  const refLabel = fmsRefLabel(item.process, item.step);
  const details = [item.customer, item.ref && refLabel && `${refLabel} ${item.ref}`, flow.perItem && (item.doerName || 'Not assigned')].filter(Boolean).join(' · ');
  return <li className="flex items-start justify-between gap-3 px-4 py-2.5 text-[14px]">
    <div className="min-w-0">
      <a className="font-medium underline underline-offset-2 hover:no-underline" href={`/api/fms/open?key=${encodeURIComponent(item.key)}`} target="_blank" rel="noopener noreferrer" title="Open in ERP">{item.order_no}<span className="sr-only"> (opens in the ERP, new tab)</span></a>
      <div className="truncate text-[13px] text-muted-foreground" title={details}>{details}</div>
      <FollowUpEtaNote followUp={item.etaFollowUp} />
    </div>
    <div className="shrink-0 text-right whitespace-nowrap">
      <div>{formatChecklistDueAt(item.due_at)}</div>
      {item.status === 'overdue' && <div className="text-[13px] font-medium text-destructive">{formatFmsLate(item.due_at, now)}</div>}
    </div>
  </li>;
}

function StepPanel({ flow, step, onClose }) {
  const [board, setBoard] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      setBoard(await fetchFms(`/api/fms?process=${encodeURIComponent(flow.process)}`));
    } catch (loadError) {
      setError(loadError.message);
    }
  }, [flow.process]);
  useEffect(() => { load(); }, [load]);

  const items = (board?.items || []).filter((item) => item.step === step.code && !item.done_at).sort((left, right) => Date.parse(left.due_at) - Date.parse(right.due_at));
  const groups = [['Overdue', 'overdue'], ['On time', 'pending'], ['Half day', 'half_day']].map(([title, status]) => ({ title, status, items: items.filter((item) => item.status === status) })).filter((group) => group.items.length);
  const facts = [['When', whenOf(flow, step)], ['Who', <Who key="who" flow={flow} step={step} />]];
  return <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
    <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
      <SheetHeader className="border-b border-border pr-12">
        <SheetTitle className="text-[17px] font-semibold">{step.name}</SheetTitle>
        <SheetDescription>{flow.title}</SheetDescription>
      </SheetHeader>
      <dl className="grid grid-cols-2 border-b border-border">
        {facts.map(([label, value]) => <div key={label} className="min-w-0 border-border px-4 py-3 last:border-l"><dt className="text-[13px] text-muted-foreground">{label}</dt><dd className="mt-0.5 text-[14.5px] font-medium">{value}</dd></div>)}
      </dl>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <InlineError message={error} onRetry={load} />
        {!board ? !error && <ListSkeleton /> : groups.length ? groups.map((group) => <ListGroup key={group.status} title={group.title} status={group.status} count={group.items.length}>{group.items.map((item) => <PanelItem key={item.key} item={item} flow={flow} now={new Date(board.loadedAt)} />)}</ListGroup>) : <ListEmpty title="No open work" />}
      </div>
    </SheetContent>
  </Sheet>;
}

function FlowSteps({ slug, flow, steps, onOpen }) {
  return <Surface>
    <SurfaceHeader title={flow.title} actions={<Link className="text-[14px] font-medium underline underline-offset-2 hover:no-underline" href={`/fms/${slug}`}>View work<span className="sr-only"> in {flow.title}</span></Link>} />
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] table-fixed text-left text-[14px]">
        <thead className="border-b border-border text-[13px] text-muted-foreground"><tr>
          <th className="px-4 py-2 font-medium">What</th><th className="w-[27%] px-2 py-2 font-medium">When</th><th className="w-[23%] px-2 py-2 font-medium">Who</th><th className="w-[72px] px-2 py-2 text-right font-medium">Open</th><th className="w-[88px] px-4 py-2 text-right font-medium">Overdue</th>
        </tr></thead>
        <tbody>{steps.map((step) => <tr key={step.code} className="cursor-pointer border-b border-border transition-colors last:border-b-0 hover:bg-muted/50" onClick={() => onOpen({ flow, step })}>
          <td className="px-4 py-2.5"><button type="button" className="text-left font-medium" aria-haspopup="dialog">{step.name}</button></td>
          <td className="px-2 py-2.5">{whenOf(flow, step)}</td>
          <td className="px-2 py-2.5"><Who flow={flow} step={step} /></td>
          <td className={cn('px-2 py-2.5 text-right tabular-nums', !step.open && 'text-muted-foreground')}>{step.open}</td>
          <td className={cn('px-4 py-2.5 text-right tabular-nums', step.overdue ? 'font-medium text-destructive' : 'text-muted-foreground')}>{step.overdue}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </Surface>;
}

/** Every flow's tasks for the export. The page's own filters choose what starts ticked; finished work starts unticked. */
function DashboardExport({ process, who, onClose }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      const boards = await Promise.all(Object.values(fmsFlows).map((flow) => fetchFms(`/api/fms?process=${encodeURIComponent(flow.process)}`)));
      setItems(boards.flatMap((board) => board.items));
    } catch (loadError) {
      setError(loadError.message);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  function initialOff(group, rows) {
    if (group === 'status') return ['done', 'late'];
    if (group === 'flow') return process === 'all' ? [] : rows.map((row) => row.process).filter((value) => value !== process);
    const isWho = (row) => (who === unassigned ? !row.doerName : row.doerName === who);
    const { key } = fmsExportGroups.find(({ id }) => id === group);
    return rows.some(isWho) ? rows.filter((row) => !isWho(row)).map(key) : [];
  }
  return <FmsExportDialog items={items} initialOff={initialOff} error={error} onRetry={load} onClose={onClose} />;
}

export default function FmsDashboardView({ initialData }) {
  const [data, setData] = useState(initialData);
  const [error, setError] = useState('');
  const [process, setProcess] = useState('all');
  const [who, setWho] = useState('all');
  const [opened, setOpened] = useState(null);
  const [exportOpen, setExportOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await fetchFms('/api/fms/dashboard'));
      setError('');
    } catch (loadError) {
      setError(loadError.message);
    }
  }, []);

  useEffect(() => {
    if (!initialData) load();
    const timer = window.setInterval(load, refreshMs);
    return () => window.clearInterval(timer);
  }, [initialData, load]);

  const flows = Object.entries(fmsFlows).map(([slug, flow]) => ({ slug, flow, steps: (data?.steps || []).filter((step) => step.process === flow.process) }));
  const people = [...new Set(flows.flatMap(({ flow, steps }) => steps.map((step) => whoOf(flow, step))).filter(Boolean))].sort((left, right) => left.localeCompare(right));
  const shown = flows
    .filter(({ flow }) => process === 'all' || flow.process === process)
    .map((group) => ({ ...group, steps: group.steps.filter((step) => who === 'all' || (whoOf(group.flow, step) || unassigned) === who) }))
    .filter(({ steps }) => steps.length);
  const steps = shown.flatMap((group) => group.steps);
  const total = (field) => steps.reduce((sum, step) => sum + step[field], 0);

  return <AppShell title="FMS Dashboard" description="Click a step to see its open work." actions={<Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={() => setExportOpen(true)}><Icon name="download" size={15} />Export</Button>}>
    {!data ? (error ? <Surface><InlineError message={error} onRetry={load} /></Surface> : <ListSkeleton label="Loading FMS dashboard…" />) : <>
      <StatStrip items={[
        { label: 'Steps', value: steps.length, icon: 'activity' },
        { label: 'Open work', value: total('open'), status: 'pending' },
        { label: 'Overdue', value: total('overdue'), status: 'overdue', tone: 'danger' },
        { label: 'No doer', value: shown.reduce((sum, group) => sum + group.steps.filter((step) => !whoOf(group.flow, step)).length, 0), icon: 'users' },
      ]} />
      <Surface>
        <InlineError message={error} onRetry={load} />
        <Toolbar className="border-b-0">
          <FilterSelect label="FMS" value={process} onChange={setProcess}><option value="all">All</option>{Object.values(fmsFlows).map((flow) => <option key={flow.process} value={flow.process}>{flow.title}</option>)}</FilterSelect>
          <FilterSelect label="Who" value={who} onChange={setWho}><option value="all">Everyone</option><option value={unassigned}>Not assigned</option>{people.map((name) => <option key={name} value={name}>{name}</option>)}</FilterSelect>
        </Toolbar>
      </Surface>
      {shown.length ? shown.map((group) => <FlowSteps key={group.slug} {...group} onOpen={setOpened} />) : <Surface><ListEmpty title="No FMS steps match these filters" /></Surface>}
      {exportOpen && <DashboardExport process={process} who={who} onClose={() => setExportOpen(false)} />}
      {opened && <StepPanel {...opened} onClose={() => setOpened(null)} />}
    </>}
  </AppShell>;
}
