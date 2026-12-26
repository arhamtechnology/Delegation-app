'use client';

import { canOpenWorkspace } from '../../../../modules/identity/workspace-access.mjs';
import { canManageWork } from '../../../../modules/identity/roles.mjs';
import { canCompleteChecklist } from '../../../../modules/checklists/checklist-permissions.mjs';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ActivityFeed, postOptimisticUpdate } from '../../../../components/ActivityFeed';
import { pageContainerClass } from '../../../../components/AppShell';
import { FollowUpEtaPanel } from '../../../../components/FollowUpEta';
import { Icon } from '../../../../components/Icons';
import { Spinner } from '../../../../components/Loader';
import { formatDate } from '../../../../components/UI';
import { ListEmpty, PersonChip, Property, PropertyList, StatusIcon, Surface } from '../../../../components/Workflow';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { getAccessToken, getCurrentEmployee, peekCurrentEmployee } from '../../../../modules/identity/auth';
import { checklistFrequencies, formatChecklistDueAt, getChecklistStatus } from '../../../../modules/checklists/checklist-data';
import { addChecklistItemUpdate, setChecklistCompletion } from '../../../../modules/checklists/checklist-actions';
import { isFreshRender } from '../../../../lib/render-freshness';
import { loadChecklistDetail } from '../../../../modules/checklists/checklist-pages';
import { isProofUpdate, taskHasProof } from '../../../../modules/work/task-proofs';
import { ProofDialog, ProofPanel, ProofRequirementSelect, ProofThumb } from '../../../../components/TaskProof';

const statusLabels = { pending: 'Pending', overdue: 'Overdue', half_day: 'Half day', completed: 'Completed', deactivated: 'Deactivated' };
const statusNotes = {
  completed: 'This checklist item has been completed.',
  deactivated: 'Deactivated because its date is a non-working day.',
  overdue: 'The due time has passed and it is not complete.',
  half_day: 'Due while the employee is away on a half day, so it does not count against them.',
  pending: 'Due today or in the future.',
};

function frequencyLabel(value) {
  return checklistFrequencies.find((frequency) => frequency.value === value)?.label || 'Recurring checklist';
}

export default function ChecklistDetailView({ id, initialData, initialEmployee }) {
  const [item, setItem] = useState(initialData?.item || null);
  const [currentEmployee, setCurrentEmployee] = useState(() => initialEmployee || peekCurrentEmployee()?.employee || null);
  const [updates, setUpdates] = useState(initialData?.updates || []);
  const [loading, setLoading] = useState(!initialData);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [proofMode, setProofMode] = useState(null);
  const [proofSaving, setProofSaving] = useState(false);

  const load = useCallback(async ({ background = false } = {}) => {
    if (!id) return;
    if (!background) setLoading(true);
    setError('');
    const { user, employee } = await getCurrentEmployee();
    if (!user || !employee) { setLoading(false); return; }
    setCurrentEmployee(employee);
    const response = await loadChecklistDetail({ id });
    if (response.error) setError(response.error.message);
    else { setItem(response.data.item); setUpdates(response.data.updates); }
    setLoading(false);
  }, [id]);

  useEffect(() => { if (!isFreshRender(initialData)) load({ background: Boolean(initialData) }); }, [initialData, load]);

  async function toggleCompletion() {
    const currentStatus = getChecklistStatus(item);
    if (!item || !canCompleteChecklist(currentEmployee?.role, currentEmployee?.id, item.employee_id) || currentStatus === 'deactivated') return;
    const previous = item;
    if (currentStatus !== 'completed') { setProofMode('complete'); return; } // the dialog offers an optional screenshot
    setSaving(true);
    setError('');
    setItem((current) => ({ ...current, status: 'pending', completed_at: null }));
    const { error: updateError } = await setChecklistCompletion(item.id, false);
    if (updateError) { setItem(previous); setError(updateError.message); }
    else load({ background: true });
    setSaving(false);
  }

  // The setting lives on the recurring checklist, so it applies to every open item it generates.
  async function changeProofRequired(required) {
    const templateId = item.template?.id || item.template_id;
    if (!templateId || required === Boolean(item.template?.proof_required)) return;
    setProofSaving(true);
    setError('');
    const previous = item.template?.proof_required;
    setItem((current) => ({ ...current, template: { ...current.template, proof_required: required } }));
    try {
      const token = await getAccessToken();
      const response = await fetch('/api/checklist/bulk-update', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ ids: [templateId], changes: { proof_required: required } }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'The proof setting could not be saved.');
    } catch (saveError) {
      setItem((current) => ({ ...current, template: { ...current.template, proof_required: previous } }));
      setError(saveError.message);
    }
    setProofSaving(false);
  }

  function proofSaved({ update, completed }) {
    if (update) setUpdates((current) => [...current, update]);
    if (completed) setItem((current) => ({ ...current, status: 'completed', completed_at: new Date().toISOString() }));
    setProofMode(null);
    load({ background: true });
  }

  async function addRemark(text) {
    setError('');
    const { user } = await getCurrentEmployee();
    if (!user) { setError('Your session has expired. Please sign in again.'); return false; }
    return postOptimisticUpdate({ text, setUpdates, setError, insert: (remarkText) => addChecklistItemUpdate(item.id, user.id, remarkText), refresh: () => load({ background: true }) });
  }

  const checklistOnly = currentEmployee && !canOpenWorkspace(currentEmployee, '/tasks');
  const back = <Link href={checklistOnly ? '/checklist' : '/tasks?workType=checklist'} className="inline-flex items-center gap-1 text-[14px] font-medium text-muted-foreground hover:text-foreground"><Icon name="chevronRight" size={14} className="rotate-180" />Checklist work</Link>;

  if (loading) return <div className={pageContainerClass}><div className="mb-4">{back}</div><div className="grid gap-3"><div className="h-8 w-2/3 rounded-md bg-muted" /><div className="h-4 w-1/2 rounded bg-muted" /><div className="mt-4 h-40 rounded-xl bg-muted/60" /></div></div>;
  if (!item) return <div className={pageContainerClass}><div className="mb-4">{back}</div><Surface><ListEmpty icon="checkSquare" title="This checklist item is unavailable" description={error || 'It may not have been generated yet or you may not have access to it.'} action={<Button asChild size="sm"><Link href={checklistOnly ? '/checklist' : '/tasks'}>{checklistOnly ? 'Back to checklist' : 'Back to tasks'}</Link></Button>} /></Surface></div>;

  const status = getChecklistStatus(item);
  const canComplete = canCompleteChecklist(currentEmployee?.role, currentEmployee?.id, item.employee_id) && status !== 'deactivated';
  const proofs = updates.filter((update) => isProofUpdate(update) && !update.pending);
  const proofRequired = Boolean(item.template?.proof_required);
  const canManage = canManageWork(currentEmployee?.role);
  return <div className={pageContainerClass}>
    <div className="mb-4 flex items-center justify-between gap-3">
      {back}
      {canComplete && <Button size="sm" variant={status === 'completed' ? 'outline' : 'default'} className="h-8 gap-1.5" onClick={toggleCompletion} disabled={saving}>{saving ? <Spinner /> : <Icon name={status === 'completed' ? 'activity' : 'check'} size={15} />}{status === 'completed' ? 'Reopen' : 'Mark complete'}</Button>}
    </div>
    {error && <div className="mb-4 flex items-center gap-2 rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-[14px] text-destructive" role="alert"><Icon name="warning" size={15} />{error}</div>}
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-8">
      <article className="min-w-0">
        <span className="inline-flex items-center gap-1.5 rounded-md border border-brand/20 bg-brand-soft px-2 py-0.5 text-[13px] font-medium text-brand-dark"><Icon name="checkSquare" size={13} />Checklist</span>
        <h1 className="mt-3 text-[22px] leading-snug font-semibold tracking-tight text-foreground sm:text-[26px]">{item.task}</h1>
        <p className="mt-3 text-[15.5px] leading-relaxed text-foreground/80">Recurring work from the employee&apos;s active schedule. {statusNotes[status]}</p>
        <ActivityFeed updates={updates} onPost={addRemark} disabled={saving} />
      </article>
      <aside className="order-first grid content-start gap-4 lg:order-none">
        <Surface className="p-2">
          <PropertyList>
            <Property label="Status"><StatusIcon status={status} size={15} />{statusLabels[status]}</Property>
            <Property label="Assigned by">{item.template?.assigned_by_name ? <PersonChip name={item.template.assigned_by_name} /> : <span className="text-muted-foreground">—</span>}</Property>
            <Property label="Assignee"><PersonChip name={item.employee?.name || 'Unknown employee'} /></Property>
            <Property label="Due"><span className={cn(status === 'overdue' && 'font-medium text-destructive')}>{formatChecklistDueAt(item.due_at, { includeYear: true })}</span></Property>
            <Property label="Frequency">{frequencyLabel(item.template?.frequency)}</Property>
            <Property label="Due time">{item.template?.due_time?.slice(0, 5) || '—'}</Property>
            <Property label="Rule starts">{formatDate(item.template?.start_date || item.due_date)}</Property>
            <Property label="Proof">{canManage ? <ProofRequirementSelect value={proofRequired} saving={proofSaving} onChange={changeProofRequired} label="Proof requirement for this recurring checklist" /> : proofRequired ? 'Mandatory' : 'Optional'}</Property>
          </PropertyList>
        </Surface>
        <Surface className="empty:hidden"><FollowUpEtaPanel work={{ kind: 'checklist', id: item.id, title: item.task }} canFollowUp={canManage && ['pending', 'overdue', 'half_day'].includes(status)} /></Surface>
        {(canComplete || proofs.length > 0) && <Surface>{canComplete
          ? <ProofPanel proofs={proofs} onAdd={() => setProofMode('attach')} hint={proofRequired ? 'Proof is mandatory. Add a screenshot before completing this item.' : undefined} />
          : <div className="grid gap-2 p-3"><h2 className="text-[14px] font-semibold text-foreground">Proof screenshots</h2><div className="flex flex-wrap gap-2">{proofs.map((proof) => <ProofThumb key={proof.id} path={proof.proof_url} />)}</div></div>}</Surface>}
      </aside>
    </div>
    <ProofDialog target={proofMode ? { kind: 'checklist', id: item.id, title: item.task } : null} mode={proofMode || 'complete'} required={proofRequired && !taskHasProof(updates)} onClose={() => setProofMode(null)} onDone={proofSaved} />
  </div>;
}
