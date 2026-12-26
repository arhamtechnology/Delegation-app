'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import AppShell from '../../components/AppShell';
import { Icon } from '../../components/Icons';
import { FilterDate, FilterSelect, InlineError, ListEmpty, ListSkeleton, StatStrip, Surface, SurfaceHeader, Toolbar } from '../../components/Workflow';
import { WorkColumnsHeader, WorkItemRow } from '../../components/WorkList';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { getCurrentEmployee } from '../../modules/identity/auth';
import { getChecklistTimeZone } from '../../modules/checklists/checklist-data';
import { getWorkspaceDate } from '../../lib/business-time';
import { isFreshRender } from '../../lib/render-freshness';
import { loadMisData, loadMisFms } from '../../modules/work/mis';
import { formatPeriod, getMisScore, getPeriodRange, getTrendBuckets, misPeriods, shiftPeriod } from '../../modules/work/mis-period.mjs';
import { getWorkReport } from '../../modules/work/work-report';
import { getWorkItemsPage } from '../../modules/work/work-list-query';
import { getWorkItemStatus } from '../../modules/work-model/work-items.mjs';
import { attachEtaFollowUps, followUpReportLimit, loadEtaFollowUpReport } from '../../modules/work-model/eta-follow-ups.mjs';
import { fmsFlows } from '../../modules/work-model/fms-flows.mjs';
import { supabaseBrowser } from '../../lib/supabase-browser';
import { getPageCount, WORK_PAGE_SIZE } from '../../modules/work-model/work-list.mjs';

// Validated pair (dataviz validator, light surface): red = not done, amber = not done on time.
const NOT_DONE = 'bg-destructive';
const NOT_ON_TIME = 'bg-amber-600';

function formatDateTime(value, withTime = true) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', { timeZone: getChecklistTimeZone(), day: 'numeric', month: 'short', year: 'numeric', ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}) }).format(date);
}

const kindLabels = { task: 'Task', checklist: 'Checklist', fms: 'FMS' };
const fmsFlowLinks = new Map(Object.entries(fmsFlows).map(([slug, flow]) => [flow.process, { title: flow.title, href: `/fms/${slug}` }]));
const outcomeLabels = { waiting: 'Waiting', missed: 'Follow-up ETA missed', kept: 'Done by follow-up ETA', late: 'Done after follow-up ETA', closed: 'Closed, not done' };

function escapeCsv(value) {
  return `"${String(value ?? '').replaceAll('"', '""')}"`;
}

function csvDateAndTime(value) {
  if (!value) return ['', ''];
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return ['', ''];
  const options = { timeZone: getChecklistTimeZone() };
  return [
    new Intl.DateTimeFormat('en-CA', { ...options, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date),
    new Intl.DateTimeFormat('en-GB', { ...options, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date),
  ];
}

const percent = (value) => (value === null ? '–' : `${value}%`);
const rowScore = (row) => getMisScore({ completed: row.completed_work, overdue: row.overdue_work, onTime: row.on_time_work });

function Legend() {
  return <div className="flex flex-wrap items-center gap-4 text-[13.5px] text-muted-foreground">
    <span className="flex items-center gap-1.5"><span className={cn('size-2.5 rounded-sm', NOT_DONE)} />Work not done</span>
    <span className="flex items-center gap-1.5"><span className={cn('size-2.5 rounded-sm', NOT_ON_TIME)} />Not done on time</span>
  </div>;
}

function Meter({ value, color }) {
  return <span className="flex items-center justify-end gap-2">
    <span className="h-1.5 w-10 overflow-hidden rounded-full bg-muted sm:w-16"><span className={cn('block h-full rounded-full', color)} style={{ width: `${value || 0}%` }} /></span>
    <span className="w-10 text-right tabular-nums text-foreground">{percent(value)}</span>
  </span>;
}

function TrendChart({ buckets }) {
  const [active, setActive] = useState(null);
  const shown = buckets.find((bucket) => bucket.key === active);
  const labelEvery = Math.ceil(buckets.length / 16);
  return <div className="px-4 pt-3 pb-4">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><Legend /><span className="min-h-5 text-[13.5px] text-muted-foreground tabular-nums">{shown ? (shown.planned ? `${shown.label}: ${shown.planned} planned · ${shown.notDone} not done (${shown.notDonePercent}%) · ${shown.notOnTime} not on time (${shown.notOnTimePercent}%)` : `${shown.label}: nothing due`) : 'Point at a bar for details'}</span></div>
    <div className="no-scrollbar overflow-x-auto pt-2">
      <div className="relative h-48" style={{ minWidth: buckets.length * 18 }}>
        {[100, 50, 0].map((line) => <div key={line} className="absolute inset-x-0 flex items-center gap-2" style={{ bottom: `${line}%`, transform: 'translateY(50%)' }}><span className="w-9 text-right text-[12px] text-muted-foreground tabular-nums">{line}%</span><span className="h-px flex-1 bg-border/70" /></div>)}
        <div className="absolute inset-y-0 right-0 left-11 flex items-end gap-[2px]">
          {buckets.map((bucket) => <button key={bucket.key} type="button" aria-label={bucket.planned ? `${bucket.label}: ${bucket.notDonePercent}% not done, ${bucket.notOnTimePercent}% not done on time` : `${bucket.label}: nothing due`} onMouseEnter={() => setActive(bucket.key)} onFocus={() => setActive(bucket.key)} onMouseLeave={() => setActive(null)} onBlur={() => setActive(null)} className={cn('flex h-full flex-1 items-end justify-center gap-[2px] rounded-sm outline-none', active === bucket.key && 'bg-muted/70')}>
            <span className={cn('w-full max-w-3 rounded-t-[3px]', NOT_DONE)} style={{ height: `${bucket.notDonePercent || 0}%` }} />
            <span className={cn('w-full max-w-3 rounded-t-[3px]', NOT_ON_TIME)} style={{ height: `${bucket.notOnTimePercent || 0}%` }} />
          </button>)}
        </div>
      </div>
      <div className="mt-1.5 ml-11 flex gap-[2px]" style={{ minWidth: buckets.length * 18 - 44 }}>{buckets.map((bucket, index) => <span key={bucket.key} className="flex-1 text-center text-[12px] text-muted-foreground tabular-nums">{index % labelEvery === 0 ? bucket.label : ''}</span>)}</div>
    </div>
  </div>;
}

export default function MisView({ initialData }) {
  const today = getWorkspaceDate();
  const [employees, setEmployees] = useState(initialData?.employees || []);
  const [employeeRows, setEmployeeRows] = useState(initialData?.employeeRows || []);
  const [counts, setCounts] = useState(initialData?.counts || { total: 0, pending: 0, overdue: 0, completed: 0, onTime: 0 });
  const [daily, setDaily] = useState(initialData?.daily || []);
  const [startedOn, setStartedOn] = useState(initialData?.startedOn || null);
  const [personReport, setPersonReport] = useState(null);
  const skipFirstLoadRef = useRef(Boolean(initialData));
  const [detailWorkItems, setDetailWorkItems] = useState([]);
  const [detailPage, setDetailPage] = useState(0);
  const [detailTotal, setDetailTotal] = useState(0);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const detailRequestId = useRef(0);
  const reportRequestId = useRef(0);
  const reportAbortRef = useRef(null);
  const [mode, setMode] = useState('month');
  const [anchor, setAnchor] = useState(today);
  const [custom, setCustom] = useState(() => getPeriodRange('month', today));
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [workType, setWorkType] = useState('all');
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState('');
  const [followUps, setFollowUps] = useState({ data: [], truncated: false, error: null, loading: true });
  const [showFms, setShowFms] = useState(Boolean(initialData?.showFms));
  const [fms, setFms] = useState({ data: [], error: null, loading: true });
  const { from, to } = getPeriodRange(mode, anchor, custom);

  const load = useCallback(async () => {
    reportAbortRef.current?.abort();
    const controller = new AbortController();
    reportAbortRef.current = controller;
    const requestId = reportRequestId.current + 1;
    reportRequestId.current = requestId;
    setLoading(true);
    setError('');
    try {
      const { user, employee, error: employeeError } = await getCurrentEmployee();
      if (controller.signal.aborted || reportRequestId.current !== requestId) return;
      if (!user) return;
      if (employeeError || !employee) throw employeeError || new Error('Unable to load your workspace profile. Please try again.');
      const response = await loadMisData({ employee, filters: { workType, from, to }, signal: controller.signal, includeStartDates: !startedOn });
      if (controller.signal.aborted || reportRequestId.current !== requestId) return;
      if (response.error) throw response.error;
      if (!response.data?.counts || !Array.isArray(response.data.employeeRows)) {
        throw new Error('The overall work report returned an incomplete response. Please try again.');
      }
      setEmployees(response.data.employees);
      setEmployeeRows(response.data.employeeRows);
      setCounts(response.data.counts);
      setDaily(response.data.daily || []);
      setShowFms(response.data.showFms);
      if (response.data.startedOn) setStartedOn(response.data.startedOn);
    } catch (loadError) {
      if (!controller.signal.aborted && reportRequestId.current === requestId) {
        console.error('[mis] report load failed', { message: loadError.message || 'Unknown report loading error' });
        setError(loadError.message || 'The overall work report could not be loaded.');
      }
    } finally {
      if (!controller.signal.aborted && reportRequestId.current === requestId) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, workType]);

  useEffect(() => {
    if (skipFirstLoadRef.current) { skipFirstLoadRef.current = false; setLoading(false); if (isFreshRender(initialData)) return; }
    load();
  }, [initialData, load]);

  // A selected person gets their own scores and trend; the people table keeps showing everyone.
  useEffect(() => {
    setPersonReport(null);
    if (employeeFilter === 'all') return undefined;
    const controller = new AbortController();
    getWorkReport({ mis: true, employeeId: employeeFilter, workType, from, to, signal: controller.signal }).then((response) => {
      if (!controller.signal.aborted) setPersonReport(response.data || { summary: null, daily: [] });
    });
    return () => controller.abort();
  }, [employeeFilter, from, to, workType]);

  useEffect(() => {
    const requestId = detailRequestId.current + 1;
    detailRequestId.current = requestId;
    if (employeeFilter === 'all') {
      setDetailWorkItems([]);
      setDetailError('');
      setDetailLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    async function loadEmployeeDetail() {
      setDetailLoading(true);
      setDetailError('');
      const response = await getWorkItemsPage({
        mis: true,
        page: detailPage,
        pageSize: WORK_PAGE_SIZE,
        employeeId: employeeFilter,
        status: 'all',
        workType,
        fromDate: from,
        toDate: to,
        includeCount: detailPage === 0,
        signal: controller.signal,
      });
      if (controller.signal.aborted || detailRequestId.current !== requestId) return;
      if (response.error) setDetailError(response.error.message || 'This employee\'s work could not be loaded.');
      const workItems = await attachEtaFollowUps(supabaseBrowser(), response.data || []);
      if (controller.signal.aborted || detailRequestId.current !== requestId) return;
      setDetailWorkItems(workItems);
      if (response.count !== null && response.count !== undefined) setDetailTotal(response.count);
      setDetailLoading(false);
    }

    loadEmployeeDetail();
    return () => controller.abort();
  }, [detailPage, employeeFilter, from, to, workType]);

  useEffect(() => {
    const controller = new AbortController();
    setFollowUps({ data: [], truncated: false, error: null, loading: true });
    loadEtaFollowUpReport(supabaseBrowser(), { from, to, workType, employeeId: employeeFilter === 'all' ? null : employeeFilter, signal: controller.signal }).then((response) => {
      if (!controller.signal.aborted) setFollowUps({ ...response, loading: false });
    });
    return () => controller.abort();
  }, [employeeFilter, from, to, workType]);

  // FMS scores stay apart from the task and checklist scores, so the section hides when one of those is picked.
  const fmsShown = showFms && workType === 'all';
  useEffect(() => {
    if (!fmsShown) return undefined;
    const controller = new AbortController();
    setFms({ data: [], error: null, loading: true });
    loadMisFms({ from, to, employeeId: employeeFilter === 'all' ? null : employeeFilter, signal: controller.signal }).then((response) => {
      if (!controller.signal.aborted) setFms({ ...response, loading: false });
    });
    return () => controller.abort();
  }, [employeeFilter, from, to, fmsShown]);

  useEffect(() => { setDetailPage(0); }, [employeeFilter, from, to, workType]);
  useEffect(() => () => reportAbortRef.current?.abort(), []);

  const detailPageCount = getPageCount(detailTotal, WORK_PAGE_SIZE);
  const person = employeeFilter !== 'all';
  const shownCounts = person ? (personReport?.summary || null) : counts;
  const score = getMisScore(shownCounts || {});
  const upcoming = shownCounts?.pending || 0;
  const buckets = getTrendBuckets(person ? personReport?.daily : daily, { from, to });
  const peopleRows = employeeRows.map((row) => ({ ...row, score: rowScore(row) }))
    .sort((left, right) => (right.score.notOnTimePercent ?? -1) - (left.score.notOnTimePercent ?? -1) || left.employee_name.localeCompare(right.employee_name));
  const fmsRows = fmsShown ? fms.data.map((row) => ({ ...row, flow: fmsFlowLinks.get(row.process), score: getMisScore(row) })).filter((row) => row.flow) : [];
  const selectedName = employees.find((employee) => employee.id === employeeFilter)?.name || employeeRows.find((row) => row.employee_id === employeeFilter)?.employee_name || 'Selected person';
  const periodLabel = formatPeriod(mode, { from, to });

  function changeMode(nextMode) {
    if (nextMode === 'custom') setCustom({ from, to });
    setMode(nextMode);
  }

  function exportCsv() {
    const header = person
      ? ['Type', 'Employee', 'Task', 'Priority', 'Status', 'Half Day Leave', 'MIS Due Date', 'MIS Due Time', 'ETA Changed', 'Revised Date', 'Revised Time', 'Completed Date', 'Completed Time']
      : ['Employee', 'Planned', 'Done', 'Not done', 'Work not done %', 'Not done on time', 'Work not done on time %', 'Upcoming (not counted)', 'Half day (not counted)', 'Tasks with ETA changes'];
    const values = person
      ? detailWorkItems.map((workItem) => {
        const [dueDate, dueTime] = csvDateAndTime(workItem.kind === 'checklist' ? workItem.due_at : workItem.eta);
        const [completedDate, completedTime] = csvDateAndTime(workItem.completed_at);
        return [workItem.kind === 'checklist' ? 'Checklist' : 'Task', workItem.employeeName || workItem.assignee?.name || '', workItem.title || '', workItem.priority || 'normal', getWorkItemStatus(workItem).replace('_', ' '), workItem.half_day ? 'Yes' : 'No', dueDate || workItem.due_date || '', dueTime, workItem.eta_revised ? 'Yes' : 'No', ...csvDateAndTime(workItem.eta_revised ? workItem.current_eta : null), completedDate, completedTime];
      })
      : peopleRows.map((row) => [row.employee_name, row.score.planned, row.completed_work, row.score.notDone, percent(row.score.notDonePercent), row.score.notOnTime, percent(row.score.notOnTimePercent), row.pending_work, row.half_day_work || 0, row.revised_tasks || 0]);
    const fmsLines = fmsRows.length ? [[], ['FMS'], ['Flow', 'Step', 'Employee', 'Planned', 'Done', 'Not done', 'Work not done %', 'Not done on time', 'Work not done on time %', 'Upcoming (not counted)', 'Half day (not counted)'],
      ...fmsRows.map((row) => [row.flow.title, row.step_name, row.doer_name || 'Not assigned', row.score.planned, row.completed, row.score.notDone, percent(row.score.notDonePercent), row.score.notOnTime, percent(row.score.notOnTimePercent), row.pending, row.halfDay || 0])] : [];
    const followUpRows = followUps.data.flatMap((work) => work.changes.map((change) => [kindLabels[work.kind], work.employeeName || '', work.title, ...csvDateAndTime(work.originalEta), ...csvDateAndTime(change.follow_up_eta), change.remark || '', change.created_by_name || '', ...csvDateAndTime(change.created_at), outcomeLabels[work.outcome], ...csvDateAndTime(work.completedAt)]));
    const followUpLines = followUpRows.length ? [[], ['Follow-up ETAs'], ['Type', 'Employee', 'Work', 'Original Date', 'Original Time', 'Follow-up Date', 'Follow-up Time', 'Remarks', 'Followed up by', 'Followed up Date', 'Followed up Time', 'Result', 'Completed Date', 'Completed Time'], ...followUpRows] : [];
    const csv = [[`MIS report: ${periodLabel}`], header, ...values, ...fmsLines, ...followUpLines].map((line) => line.map(escapeCsv).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `mis-${from || 'all'}-to-${to || 'all'}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return <AppShell title="MIS reports" description="How much planned work was not done, and not done on time." actions={<><Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={() => window.print()}><Icon name="download" size={15} />Print</Button><Button size="sm" className="h-8 gap-1.5" onClick={exportCsv} disabled={loading || detailLoading || followUps.loading || (fmsShown && fms.loading)}><Icon name="download" size={15} />Export CSV</Button></>}>
    <div className="report-print-title">MIS REPORT</div>
    <div className="report-print-summary"><span>Period: {periodLabel}</span><span>Employee: {person ? selectedName : 'All employees'}</span><span>Work type: {workType === 'all' ? 'All work' : workType === 'task' ? 'Tasks' : 'Checklist'}</span></div>

    <Surface>
      <Toolbar>
        <div role="tablist" aria-label="Report period" className="inline-flex h-8 shrink-0 rounded-md border border-input bg-muted/40 p-0.5 max-sm:h-9">
          {misPeriods.map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={mode === value} onClick={() => changeMode(value)} className={cn('rounded-[5px] px-2.5 text-[14px] font-medium text-muted-foreground transition-colors hover:text-foreground', mode === value && 'bg-background text-foreground shadow-xs')}>{label}</button>)}
        </div>
        {mode === 'custom' ? <>
          <FilterDate label="From" value={custom.from} onChange={(value) => setCustom((current) => ({ ...current, from: value }))} />
          <FilterDate label="To" value={custom.to} onChange={(value) => setCustom((current) => ({ ...current, to: value }))} />
        </> : <div className="inline-flex h-8 shrink-0 items-center rounded-md border border-input max-sm:h-9">
          <button type="button" aria-label="Previous period" className="grid h-full w-8 place-items-center text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => setAnchor((value) => shiftPeriod(mode, value, -1))}><Icon name="chevronRight" size={15} className="rotate-180" /></button>
          <label className="relative flex h-full items-center border-x border-input px-2.5 text-[14px] font-medium">
            <Icon name="calendar" size={14} className="mr-1.5 text-muted-foreground" />{periodLabel}
            <input type={mode === 'month' ? 'month' : 'date'} aria-label="Pick a date" className="absolute inset-0 cursor-pointer opacity-0" value={mode === 'month' ? anchor.slice(0, 7) : anchor} onChange={(event) => event.target.value && setAnchor(mode === 'month' ? `${event.target.value}-01` : event.target.value)} />
          </label>
          <button type="button" aria-label="Next period" className="grid h-full w-8 place-items-center text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => setAnchor((value) => shiftPeriod(mode, value, 1))}><Icon name="chevronRight" size={15} /></button>
        </div>}
        {mode !== 'custom' && anchor !== today && <Button variant="ghost" size="sm" className="h-8" onClick={() => setAnchor(today)}>Today</Button>}
        <FilterSelect label="Person" value={employeeFilter} onChange={setEmployeeFilter}><option value="all">Everyone</option>{employees.map((employee) => <option value={employee.id} key={employee.id}>{employee.name}</option>)}</FilterSelect>
        <FilterSelect label="Type" value={workType} onChange={setWorkType}><option value="all">All work</option><option value="task">Tasks</option><option value="checklist">Checklist</option></FilterSelect>
      </Toolbar>
      {startedOn?.registered && <p className="px-4 py-2 text-[13.5px] text-muted-foreground"><Icon name="clock" size={13} className="mr-1.5 inline -translate-y-px" />Work registered since <span className="font-medium text-foreground">{formatDateTime(startedOn.registered, false)}</span>{startedOn.completed && <> · first work marked complete <span className="font-medium text-foreground">{formatDateTime(startedOn.completed, false)}</span></>}</p>}
      <InlineError message={error} onRetry={load} />
    </Surface>

    {shownCounts?.revisedTasks > 0 && !loading && <p className="rounded-lg border border-amber-300/60 bg-amber-500/10 px-4 py-2 text-sm">
      <strong>ETA changed on {shownCounts.revisedTasks} {shownCounts.revisedTasks === 1 ? 'task' : 'tasks'}.</strong> MIS uses the original ETA for the reporting period and on-time score.
    </p>}
    <StatStrip items={[
      { label: 'Work not done', value: shownCounts ? percent(score.notDonePercent) : null, status: 'overdue', tone: score.notDonePercent ? 'danger' : undefined, hint: `${score.notDone} of ${score.planned} planned` },
      { label: 'Not done on time', value: shownCounts ? percent(score.notOnTimePercent) : null, icon: 'clock', tone: score.notOnTimePercent ? 'danger' : undefined, hint: `${score.notOnTime} of ${score.planned} late or not done` },
      { label: 'Planned work', value: shownCounts ? score.planned : null, icon: 'clipboard', hint: `${shownCounts?.completed || 0} done · ${score.notDone} not done` },
      { label: 'Upcoming', value: shownCounts ? upcoming : null, status: 'pending', hint: 'Not due yet, not counted' },
      ...(shownCounts?.halfDay ? [{ label: 'Half day', value: shownCounts.halfDay, status: 'half_day', hint: 'Due on leave, not counted' }] : []),
    ]} />

    <Surface>
      <SurfaceHeader title={person ? `${selectedName}: trend` : 'Trend'} description={`${periodLabel}. Lower is better.`} />
      {loading || (person && !personReport) ? <ListSkeleton rows={3} /> : buckets.some((bucket) => bucket.planned) ? <TrendChart buckets={buckets} /> : score.planned ? <ListEmpty icon="chart" title="Trend not available yet" description="Apply database migration 20261204150000_mis_daily_trend.sql, then reload." /> : <ListEmpty icon="chart" title="Nothing due in this period" description="Pick another period to see the trend." />}
    </Surface>

    <Surface>
      <SurfaceHeader title="People" description="Worst on-time score first. Select a person to see their work." actions={<Legend />} />
      {loading ? <ListSkeleton rows={5} /> : peopleRows.length ? <>
        <div className="hidden h-9 grid-cols-[minmax(0,1fr)_72px_72px_130px_130px] items-center gap-3 border-b border-border bg-muted/50 px-4 text-[13px] font-medium text-muted-foreground sm:grid"><span>Person</span><span className="text-right">Planned</span><span className="text-right">Not done</span><span className="text-right">Not done %</span><span className="text-right">Not on time %</span></div>
        <ul className="divide-y divide-border/70">{peopleRows.map((row) => {
          const selected = employeeFilter === row.employee_id;
          return <li key={row.employee_id}>
            <button type="button" aria-pressed={selected} onClick={() => setEmployeeFilter(selected ? 'all' : row.employee_id)} className={cn('grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-3 py-2.5 text-left text-[14.5px] transition-colors hover:bg-muted/50 sm:grid-cols-[minmax(0,1fr)_72px_72px_130px_130px] sm:px-4', selected && 'bg-brand-soft/60 hover:bg-brand-soft')}>
              <span className={cn('truncate font-medium', selected ? 'text-brand-dark' : 'text-foreground')}>{row.employee_name}
                {row.revised_tasks > 0 && <span className="block text-xs font-medium text-amber-700 dark:text-amber-400">ETA changed on {row.revised_tasks} {row.revised_tasks === 1 ? 'task' : 'tasks'}</span>}
                {row.half_day_work > 0 && <span className="block text-xs font-medium text-amber-700">{row.half_day_work} due during half-day leave, not counted</span>}
              </span>
              <span className="text-right text-muted-foreground tabular-nums"><span className="sm:hidden">Planned </span>{row.score.planned}</span>
              <span className={cn('hidden text-right tabular-nums sm:block', row.score.notDone ? 'font-medium text-destructive' : 'text-muted-foreground')}>{row.score.notDone}</span>
              <span className="max-sm:flex max-sm:items-center max-sm:gap-1.5"><span className="text-[13px] whitespace-nowrap text-muted-foreground sm:hidden">Not done</span><Meter value={row.score.notDonePercent} color={NOT_DONE} /></span>
              <span className="max-sm:flex max-sm:items-center max-sm:justify-end max-sm:gap-1.5"><span className="text-[13px] whitespace-nowrap text-muted-foreground sm:hidden">Not on time</span><Meter value={row.score.notOnTimePercent} color={NOT_ON_TIME} /></span>
            </button>
          </li>;
        })}</ul>
      </> : <ListEmpty icon="chart" title="No report data" description="Scores appear once work is assigned in this period." />}
    </Surface>

    {fmsShown && <Surface>
      <SurfaceHeader title="FMS" description={`Steps due in ${periodLabel}, by flow and doer. Not part of the task and checklist scores above.`} actions={<Legend />} />
      {fms.loading ? <ListSkeleton rows={4} /> : fms.error ? <InlineError message="The FMS scores could not be loaded." /> : fmsRows.length ? <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-[14px]">
          <thead className="border-b border-border text-[13px] text-muted-foreground"><tr>
            <th className="px-4 py-2 font-medium">Step</th><th className="px-2 py-2 font-medium">Person</th><th className="px-2 py-2 text-right font-medium">Planned</th><th className="px-2 py-2 text-right font-medium">Not done</th><th className="px-2 py-2 text-right font-medium">Not done %</th><th className="px-2 py-2 text-right font-medium">Not on time %</th><th className="px-4 py-2 text-right font-medium">Upcoming</th>
          </tr></thead>
          <tbody>{fmsRows.map((row) => <tr key={`${row.process}|${row.step}|${row.doer_id}`} className="border-b border-border last:border-b-0">
            <td className="px-4 py-2.5"><div className="font-medium">{row.step_name}</div><Link href={row.flow.href} className="text-[13px] text-muted-foreground hover:underline">{row.flow.title}</Link></td>
            <td className="px-2 py-2.5">{row.doer_name || <span className="text-muted-foreground">Not assigned</span>}</td>
            <td className="px-2 py-2.5 text-right tabular-nums">{row.score.planned}</td>
            <td className={cn('px-2 py-2.5 text-right tabular-nums', row.score.notDone ? 'font-medium text-destructive' : 'text-muted-foreground')}>{row.score.notDone}</td>
            <td className="px-2 py-2.5"><Meter value={row.score.notDonePercent} color={NOT_DONE} /></td>
            <td className="px-2 py-2.5"><Meter value={row.score.notOnTimePercent} color={NOT_ON_TIME} /></td>
            <td className="px-4 py-2.5 text-right text-muted-foreground tabular-nums">{row.pending}{row.halfDay > 0 && <div className="text-[12.5px] whitespace-nowrap">{row.halfDay} half day</div>}</td>
          </tr>)}</tbody>
        </table>
      </div> : <ListEmpty icon="activity" title="No FMS steps due in this period" description="Pick another period or person." />}
    </Surface>}

    <Surface>
      <SurfaceHeader title="Follow-up ETAs" description={`Tasks, checklists and FMS steps with an original ETA in ${periodLabel}. Scores above use the original ETA, not these.`} />
      {followUps.loading ? <ListSkeleton rows={3} /> : followUps.error ? <InlineError message="The follow-ups could not be loaded." /> : followUps.data.length ? <div className="overflow-x-auto">
        {followUps.truncated && <p className="px-4 py-2 text-[13.5px] text-muted-foreground">Showing the latest {followUpReportLimit} follow-ups. Pick a shorter period to see the rest.</p>}
        <table className="w-full min-w-[860px] text-left text-[14px]">
          <thead className="border-b border-border text-[13px] text-muted-foreground"><tr>
            <th className="px-4 py-2 font-medium">Work</th><th className="px-2 py-2 font-medium">Person</th><th className="px-2 py-2 font-medium">Original ETA</th><th className="px-2 py-2 font-medium">Follow-up ETA and remarks</th><th className="px-2 py-2 font-medium">Result</th>
          </tr></thead>
          <tbody>{followUps.data.map((work) => <tr key={work.workId} className="border-b border-border align-top last:border-b-0">
            <td className="px-4 py-2.5"><div className="max-w-[280px] font-medium">{work.title}</div><div className="text-[13px] text-muted-foreground">{kindLabels[work.kind]}</div></td>
            <td className="px-2 py-2.5">{work.employeeName || <span className="text-muted-foreground">Not assigned</span>}</td>
            <td className="px-2 py-2.5 whitespace-nowrap">{formatDateTime(work.originalEta)}</td>
            <td className="px-2 py-2.5"><ol className="grid gap-2">{work.changes.map((change) => <li key={change.id}>
              <span className="font-medium whitespace-nowrap">{formatDateTime(change.follow_up_eta)}</span>
              {change.remark && <span className="block max-w-[320px] whitespace-pre-line">{change.remark}</span>}
              <span className="block text-[12.5px] text-muted-foreground">{change.created_by_name || 'Former employee'}, {formatDateTime(change.created_at)}</span>
            </li>)}</ol></td>
            <td className="px-2 py-2.5"><span className={cn(['missed', 'late'].includes(work.outcome) && 'font-medium text-destructive')}>{outcomeLabels[work.outcome]}</span>{work.completedAt && <div className="text-[12.5px] whitespace-nowrap text-muted-foreground">{formatDateTime(work.completedAt)}</div>}</td>
          </tr>)}</tbody>
        </table>
      </div> : <ListEmpty icon="clock" title="No follow-ups in this period" description="Follow-up ETAs given on tasks, checklists and FMS steps show here." />}
    </Surface>

    {person && <Surface className="report-detail-panel">
      <SurfaceHeader title={`${selectedName}'s work`} description={periodLabel} actions={<Button variant="ghost" size="sm" className="h-8" onClick={() => setEmployeeFilter('all')}><Icon name="close" size={14} />Clear person</Button>} />
      {detailLoading ? <ListSkeleton rows={4} /> : detailError ? <InlineError message={detailError} /> : detailWorkItems.length ? <><WorkColumnsHeader showPerson={false} extraLabel="Completed" /><ul className="divide-y divide-border/70">{detailWorkItems.map((workItem) => <WorkItemRow key={`${workItem.kind}-${workItem.id}`} workItem={workItem} showAssignee={false}
        annotation={workItem.eta_revised && <span className="mt-1 block text-[13px] text-muted-foreground">
          <strong className="mr-2 text-amber-700 dark:text-amber-400">ETA changed</strong>
          <span className="inline-block">Original · {formatDateTime(workItem.eta)}</span>{' → '}
          <span className="inline-block">Current · {formatDateTime(workItem.current_eta)}</span>
        </span>}
        extra={workItem.completed_at ? formatDateTime(workItem.completed_at) : ''} />)}</ul></> : <ListEmpty icon="clipboard" title="No work in this period" description="Pick another period to see this person's work." />}
      {detailPageCount > 1 && <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5 text-[14px] text-muted-foreground"><span className="tabular-nums">Page {detailPage + 1} of {detailPageCount}</span><div className="flex gap-1.5"><Button variant="outline" size="sm" className="h-8" onClick={() => setDetailPage((value) => Math.max(0, value - 1))} disabled={detailPage === 0}>Previous</Button><Button variant="outline" size="sm" className="h-8" onClick={() => setDetailPage((value) => Math.min(detailPageCount - 1, value + 1))} disabled={detailPage + 1 >= detailPageCount}>Next</Button></div></div>}
    </Surface>}
  </AppShell>;
}
