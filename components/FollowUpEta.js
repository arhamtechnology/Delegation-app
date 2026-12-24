'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabaseBrowser } from '../lib/supabase-browser';
import { formatChecklistDueAt } from '../modules/checklists/checklist-time';
import { etaFields } from '../modules/tasks/task-eta.mjs';
import { addFollowUpEta, getEtaFollowUpHistory } from '../modules/work-model/eta-follow-ups.mjs';
import { Button } from '@/components/ui/button';
import { Icon } from './Icons';
import { Modal } from './UI';

/** The latest follow-up under a work item's title. `movedFrom`: the original due time of an FMS step, whose due time shown is already the follow-up's. */
export function FollowUpEtaNote({ followUp, movedFrom }) {
  if (!followUp) return null;
  return <span className="mt-0.5 block text-[13px] text-muted-foreground">
    <strong className="font-medium text-amber-700 dark:text-amber-400">{movedFrom ? `Moved from ${formatChecklistDueAt(movedFrom)}` : `Follow-up ETA · ${formatChecklistDueAt(followUp.follow_up_eta)}`}</strong>
    {followUp.changes > 1 && ` (changed ${followUp.changes} times)`}
    {followUp.remark && <span className="block truncate" title={followUp.remark}>{followUp.remark}</span>}
  </span>;
}

/** @param {{ work: { kind: string, id: string, title: string, etaFollowUp?: object } }} props */
export function FollowUpEtaDialog({ work, onClose, onSaved }) {
  const initial = work.etaFollowUp ? etaFields(work.etaFollowUp.follow_up_eta) : { date: '', time: '' };
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [remark, setRemark] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const movesDeadline = work.kind === 'fms';

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await addFollowUpEta(supabaseBrowser(), work, date, time, remark);
      onSaved();
    } catch (err) {
      setError(err.message || 'Unable to save the follow-up ETA.');
      setSaving(false);
    }
  }

  return <Modal open title="Follow up" description={work.title} onClose={() => { if (!saving) onClose(); }}>
    <form className="modal-form" onSubmit={save}>
      <p className="mb-3 text-[14px] text-muted-foreground">{movesDeadline ? 'When will this be done? This becomes the new deadline, and the work is overdue only after it. MIS scores still use the original one.' : 'By when will this be done? The original ETA stays as it is, and MIS scores still use it.'}</p>
      <div className="form-grid form-grid-two">
        <div className="field">
          <label htmlFor="follow-up-date">{movesDeadline ? 'New date' : 'Follow-up date'}<span>*</span></label>
          <input id="follow-up-date" className="input" type="date" required value={date} onChange={(event) => setDate(event.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="follow-up-time">{movesDeadline ? 'New time (IST)' : 'Follow-up time (IST)'}<span>*</span></label>
          <input id="follow-up-time" className="input" type="time" required value={time} onChange={(event) => setTime(event.target.value)} />
        </div>
        <div className="field field-wide">
          <label htmlFor="follow-up-remark">Remarks</label>
          <textarea id="follow-up-remark" className="input" rows="3" maxLength={2000} placeholder="Why is it late, and what was promised?" value={remark} onChange={(event) => setRemark(event.target.value)} />
        </div>
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions">
        <button type="button" className="button button-ghost" disabled={saving} onClick={onClose}>Cancel</button>
        <button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save follow-up'}</button>
      </div>
    </form>
  </Modal>;
}

/** Follow-up button and full history for a task or checklist detail page. */
export function FollowUpEtaPanel({ work, canFollowUp }) {
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    const { data, error: loadError } = await getEtaFollowUpHistory(supabaseBrowser(), work.id);
    setError(loadError ? 'The follow-ups could not be loaded.' : '');
    if (data) setHistory(data);
  }, [work.id]);

  useEffect(() => { load(); }, [load]);

  if (!canFollowUp && !history.length && !error) return null;
  return <div className="grid gap-2 p-3">
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-[14px] font-semibold text-foreground">Follow-up ETA</h2>
      {canFollowUp && <Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={() => setOpen(true)}><Icon name="clock" size={14} />Follow up</Button>}
    </div>
    {error && <p className="text-[13px] text-destructive" role="alert">{error}</p>}
    {history.length ? <ul className="grid gap-2">{history.map((row, index) => <li key={row.id} className="text-[13.5px]">
      <span className={index ? 'text-muted-foreground' : 'font-medium text-amber-700 dark:text-amber-400'}>{formatChecklistDueAt(row.follow_up_eta)}</span>
      {row.remark && <span className="block whitespace-pre-line text-foreground/85">{row.remark}</span>}
      <span className="block text-[12.5px] text-muted-foreground">{row.created_by_name || 'Former employee'}, {formatChecklistDueAt(row.created_at)}</span>
    </li>)}</ul> : !error && <p className="text-[13.5px] text-muted-foreground">No follow-ups yet.</p>}
    {open && <FollowUpEtaDialog work={{ ...work, etaFollowUp: history[0] }} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); load(); }} />}
  </div>;
}
