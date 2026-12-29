import { splitByPerson } from '../../lib/export-file.mjs';
import { checklistFrequencies, formatChecklistDays, formatChecklistTime } from './checklist-data';

const columns = [
  { label: 'Task', width: 52, value: (row) => row.task },
  { label: 'Person', width: 24, value: (row) => row.employee?.name || 'Unknown employee' },
  { label: 'Email', width: 32, value: (row) => row.employee?.email },
  { label: 'Repeats', width: 15, value: (row) => checklistFrequencies.find((frequency) => frequency.value === row.frequency)?.label || row.frequency },
  { label: 'Schedule', width: 28, value: formatChecklistDays },
  { label: 'Due time', width: 12, value: (row) => formatChecklistTime(row.due_time) },
  { label: 'Start date', width: 14, type: 'date', value: (row) => row.start_date },
  { label: 'Completion proof', width: 14, value: (row) => (row.proof_required ? 'Mandatory' : 'Optional') },
  { label: 'Status', width: 11, value: (row) => (row.active ? 'Active' : 'Inactive') },
];

export function getChecklistTables(templates, byPerson) {
  const table = { name: 'Checklist', columns, rows: templates };
  return byPerson ? splitByPerson(table, (row) => ({ id: row.employee_id, name: row.employee?.name })) : [table];
}
