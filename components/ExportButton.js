'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { downloadReport } from '../lib/export-file.mjs';
import { Icon } from './Icons';
import { Spinner } from './Loader';
import { Modal } from './UI';

const everyone = 'all';
const personWiseChoice = 'person-wise';
const formats = [['xlsx', 'Excel'], ['pdf', 'PDF']];

/**
 * Export button and dialog. The employee starts on the page's own Person filter.
 * loadReport({ employeeId, employeeName, byPerson }) resolves to a report for lib/export-file.mjs, or throws with a message
 * for the user. employeeId is 'all' for everyone.
 */
export default function ExportButton({ loadReport, employees, employeeFilter, personWise = false, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState(everyone);
  const [exporting, setExporting] = useState('');
  const [error, setError] = useState('');

  function openDialog() {
    setChoice(employees.some((employee) => employee.id === employeeFilter) ? employeeFilter : everyone);
    setError('');
    setOpen(true);
  }

  async function run(format) {
    setExporting(format);
    setError('');
    try {
      const employee = employees.find(({ id }) => id === choice);
      const report = await loadReport({ employeeId: employee?.id || everyone, employeeName: employee?.name || 'Everyone', byPerson: choice === personWiseChoice });
      const suffix = employee ? employee.name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-') : choice === personWiseChoice ? 'person-wise' : '';
      await downloadReport({ ...report, fileName: suffix ? `${report.fileName}-${suffix}` : report.fileName }, format);
      setOpen(false);
    } catch (exportError) {
      console.error('Export failed.', { message: exportError?.message });
      setError(exportError?.message || 'The export could not be created. Please try again.');
    } finally {
      setExporting('');
    }
  }

  return <>
    <Button variant="outline" size="sm" className="h-8 gap-1.5" disabled={disabled} onClick={openDialog}><Icon name="download" size={15} />Export</Button>
    <Modal open={open} title="Export" description="The other filters on this page also apply to the file." onClose={() => { if (!exporting) setOpen(false); }}>
      <div className="modal-form">
        <div className="field">
          <label htmlFor="export-employee">Employee</label>
          <select id="export-employee" className="input" value={choice} disabled={Boolean(exporting)} onChange={(event) => setChoice(event.target.value)}>
            <option value={everyone}>Everyone</option>
            {personWise && <option value={personWiseChoice}>Everyone, separate for each person</option>}
            {employees.map((employee) => <option value={employee.id} key={employee.id}>{employee.name}</option>)}
          </select>
        </div>
        {error && <div className="form-error" role="alert"><Icon name="warning" size={16} />{error}</div>}
        <div className="modal-actions">
          {formats.map(([format, label]) => <Button key={format} variant={format === 'pdf' ? 'outline' : 'default'} disabled={Boolean(exporting)} onClick={() => run(format)}>{exporting === format ? <><Spinner />Exporting…</> : <><Icon name="download" size={15} />{label}</>}</Button>)}
        </div>
      </div>
    </Modal>
  </>;
}
