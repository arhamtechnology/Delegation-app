'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { downloadReport } from '../lib/export-file.mjs';
import { Icon } from './Icons';
import { Spinner } from './Loader';

const choices = [['xlsx', false, 'Excel'], ['pdf', false, 'PDF'], ['xlsx', true, 'Excel, person-wise'], ['pdf', true, 'PDF, person-wise']];

/** loadReport(byPerson) resolves to a report for lib/export-file.mjs, or throws with a message for the user. */
export default function ExportMenu({ loadReport, onError, personWise = false, disabled = false }) {
  const [exporting, setExporting] = useState(false);

  async function run(format, byPerson) {
    setExporting(true);
    onError('');
    try {
      await downloadReport(await loadReport(byPerson), format);
    } catch (error) {
      console.error('Export failed.', { message: error?.message });
      onError(error?.message || 'The export could not be created. Please try again.');
    } finally {
      setExporting(false);
    }
  }

  return <DropdownMenu>
    <DropdownMenuTrigger asChild><Button variant="outline" size="sm" className="h-8 gap-1.5" disabled={disabled || exporting}>{exporting ? <><Spinner />Exporting…</> : <><Icon name="download" size={15} />Export</>}</Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-48">
      {choices.filter(([, byPerson]) => personWise || !byPerson).map(([format, byPerson, label]) => <DropdownMenuItem key={label} onSelect={() => run(format, byPerson)}><Icon name={byPerson ? 'users' : 'download'} size={15} />{label}</DropdownMenuItem>)}
    </DropdownMenuContent>
  </DropdownMenu>;
}
