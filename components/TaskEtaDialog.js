'use client';

import { useState } from 'react';
import { supabaseBrowser } from '../lib/supabase-browser';
import { etaFields, updateTaskEta } from '../modules/tasks/task-eta.mjs';
import { Modal } from './UI';

export default function TaskEtaDialog({ task, onClose, onSaved }) {
  const initial = etaFields(task.eta);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const eta = await updateTaskEta(supabaseBrowser(), task, date, time);
      onSaved(eta);
    } catch (err) {
      setError(err.message || 'Unable to update the ETA.');
      setSaving(false);
    }
  }

  return <Modal open title="Edit ETA" description={task.title} onClose={() => { if (!saving) onClose(); }}>
    <form className="modal-form" onSubmit={save}>
      <div className="form-grid form-grid-two">
        <div className="field">
          <label htmlFor="eta-date">Due date</label>
          <input id="eta-date" className="input" type="date" required value={date} onChange={(event) => setDate(event.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="eta-time">Due time (IST)</label>
          <input id="eta-time" className="input" type="time" required value={time} onChange={(event) => setTime(event.target.value)} />
        </div>
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions">
        <button type="button" className="button button-ghost" disabled={saving} onClick={onClose}>Cancel</button>
        <button type="submit" className="button button-primary" disabled={saving || (date === initial.date && time === initial.time)}>{saving ? 'Saving…' : 'Save ETA'}</button>
      </div>
    </form>
  </Modal>;
}
