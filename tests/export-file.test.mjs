import test from 'node:test';
import assert from 'node:assert/strict';
import readXlsxFile from 'read-excel-file/node';
import { createExcel, createPdf, getSheetNames, toPdfCell } from '../lib/export-file.mjs';
import { filterFmsRows, fmsWorkColumns, getFmsTables, getMisTables, getTaskTables } from '../modules/work/export-tables.mjs';
import { getMisScore } from '../modules/work/mis-period.mjs';
import { toChecklistWorkItem, toTaskWorkItem } from '../modules/work-model/work-items.mjs';

const items = [
  toTaskWorkItem({ id: 't1', title: '=Send ₹500 quote', description: 'By email', priority: 'high', category: 'Sales', assignee_id: 'a', assignee: { name: 'Asha' }, assigned_by_name: 'Boss', eta: '2026-12-29T19:00:00Z', status: 'pending', created_at: '2026-12-28T04:30:00Z', etaFollowUp: { follow_up_eta: '2026-12-31T11:30:00Z', remark: 'Waiting' } }),
  toTaskWorkItem({ id: 't2', title: 'No time', assignee_id: 'b', assignee: { name: 'Asha' }, eta: '2026-12-30T18:29:59.999Z', status: 'closed', completed_at: '2026-12-30T05:00:00Z' }),
  toChecklistWorkItem({ id: 'c1', task: 'Daily check', employee_id: 'a', employee: { name: 'Asha' }, due_date: '2026-12-29', due_at: '2026-12-29T11:30:00Z', status: 'pending' }),
];
const report = (tables) => ({ title: 'Task report', details: ['Person: Everyone'], fileName: 'x', tables });
const cell = (label, row) => toPdfCell(getTaskTables([])[0].columns.find((column) => column.label === label), row);

test('Excel export has the headings, India times as real dates, and text that cannot run as a formula', async () => {
  const blob = await createExcel(report(getTaskTables(items)));
  const [{ sheet, data }] = await readXlsxFile(Buffer.from(await blob.arrayBuffer()));
  assert.equal(sheet, 'Tasks');
  assert.deepEqual(data[2], ['Type', 'Task', 'Description', 'Person', 'Assigned by', 'Priority', 'Category', 'Status', 'Due', 'Follow-up ETA', 'Follow-up remarks', 'Created', 'Completed']);
  assert.equal(data[3][1], '=Send ₹500 quote');
  assert.equal(Math.round(data[3][8] / 1000), Date.parse('2026-12-30T00:30:00Z') / 1000); // 12:30 AM in India
  assert.equal(data[4][8].toISOString(), '2026-12-30T00:00:00.000Z'); // date only
  assert.equal(data[5][2], null);
});

test('person-wise export keeps two people with one name on separate sheets', async () => {
  const tables = getTaskTables(items, true);
  assert.deepEqual(tables.map((table) => [table.name, table.rows.map((row) => row.id)]), [['Asha', ['t1', 'c1']], ['Asha', ['t2']]]);
  const sheets = await readXlsxFile(Buffer.from(await (await createExcel(report(tables))).arrayBuffer()));
  assert.deepEqual(sheets.map((entry) => entry.sheet), ['Asha', 'Asha 2']);
});

test('sheet names are valid and unique for Excel', () => {
  assert.deepEqual(getSheetNames(['A/B: C', 'a b  c', '', "'x'"]), ['A B  C', 'a b  c 2', 'Sheet', 'x']);
  const long = getSheetNames(['Follow up with every dealer in the north', 'Follow up with every dealer in the north']);
  assert.ok(long.every((name) => name.length <= 31) && long[0] !== long[1]);
});

test('PDF cells use India time and only letters the PDF font has', async () => {
  assert.equal(cell('Due', items[0]), '30 Dec 2026 12:30 AM');
  assert.equal(cell('Due', items[1]), '30 Dec 2026');
  assert.equal(cell('Task', items[0]), '=Send Rs 500 quote');
  assert.equal(cell('Task', { title: 'काम' }), '???');
  const pdf = Buffer.from(await (await createPdf({ ...report(getTaskTables(items, true)), pagePerTable: true })).arrayBuffer()).toString('latin1');
  assert.ok(pdf.startsWith('%PDF-'));
  assert.equal(pdf.match(/\/Type \/Page\b(?!s)/g).length, 2);
});

test('MIS export carries every section', () => {
  const score = getMisScore({ completed: 3, overdue: 1, onTime: 2 });
  const tables = getMisTables({ summary: { pending: 2 }, score, buckets: [{ key: '2026-12', ...score }, { key: '2026-11', planned: 0 }], peopleRows: [], personWork: null, fmsRows: [], followUps: [{ kind: 'task', title: 'T', outcome: 'kept', changes: [{ id: 1 }, { id: 2 }] }] });
  assert.deepEqual(tables.map((table) => [table.name, table.rows.length]), [['Summary', 9], ['Trend', 1], ['People', 0], ['Work', 0], ['FMS', 0], ['Follow-up ETAs', 2]]);
  assert.deepEqual(tables[1].columns.map((column) => toPdfCell(column, tables[1].rows[0])), ['01 Dec 2026', '4', '3', '1', '25%', '2', '50%']);
});

const fmsRows = [
  { key: 'o1', process: 'sales_order', step: 'invoice', stepName: 'Invoice', etaMinutes: 120, order_no: 'SO-1', customer: 'Shree Traders', ref: 'D-9', doerId: 'b', doerName: 'Bina', started_at: '2026-12-29T04:30:00Z', due_at: '2026-12-29T06:30:00Z', done_at: '2026-12-29T09:45:00Z', status: 'late' },
  { key: 'o2', process: 'production', step: 'plan_tv', stepName: 'TV plan', etaMinutes: 60, order_no: 'P-2', ref: 'Asha', doerId: 'b', doerName: 'Bina', started_at: '2026-12-29T04:30:00Z', due_at: '2026-12-31T12:30:00Z', status: 'pending', etaFollowUp: { follow_up_eta: '2026-12-31T11:30:00Z', remark: 'Panel awaited', created_by_name: 'Boss' } },
  { key: 'l1', process: 'lead_follow_up', step: 'follow_up', stepName: 'Follow up', etaMinutes: 5, order_no: 'Shop', doerId: 'gone', doerName: null, started_at: '2026-12-29T04:30:00Z', due_at: '2026-12-30T04:30:00Z', status: 'pending' },
  { key: 'o3', process: 'sales_order', step: 'approval', stepName: 'Approval', etaMinutes: 120, order_no: 'SO-3', doerId: 'a', doerName: 'Asha', started_at: '2026-12-29T04:30:00Z', due_at: '2026-12-29T06:30:00Z', done_at: '2026-12-29T05:00:00Z', status: 'done' },
];
const off = (values) => ({ doer: new Set(), flow: new Set(), status: new Set(), ...values });

test('FMS export filters by ticked doers, flows and statuses together', () => {
  const keys = (values) => filterFmsRows(fmsRows, off(values)).map((row) => row.key);
  assert.deepEqual(keys({}), ['o1', 'o2', 'l1', 'o3']);
  assert.deepEqual(keys({ doer: new Set(['a', 'none']) }), ['o1', 'o2']);
  assert.deepEqual(keys({ doer: new Set(['a']), status: new Set(['done', 'late']) }), ['o2', 'l1']);
  assert.deepEqual(keys({ flow: new Set(['sales_order']), doer: new Set(['b']) }), ['l1']);
});

test('FMS export carries every detail, by doer with open work first', () => {
  const [{ rows, columns }] = getFmsTables(fmsRows, fmsWorkColumns, false);
  assert.deepEqual(rows.map((row) => row.key), ['o3', 'o2', 'o1', 'l1']);
  const text = (row) => columns.map((column) => toPdfCell(column, row));
  assert.deepEqual(text(rows[2]), ['Bina', 'Order FMS', 'Invoice', 'SO-1', 'Shree Traders', 'Dispatch: D-9', '2 hours', '29 Dec 2026 10:00 AM', '29 Dec 2026 12:00 PM', 'Done late', '3 hours', '29 Dec 2026 03:15 PM', '', '', '']);
  assert.deepEqual(text(rows[1]).slice(5), ['Planned by: Asha', 'Target date, 6 PM', '29 Dec 2026 10:00 AM', '31 Dec 2026 06:00 PM', 'Pending', '', '', '31 Dec 2026 05:00 PM', 'Panel awaited', 'Boss']);
  assert.deepEqual(getFmsTables(fmsRows, fmsWorkColumns, true).map((table) => [table.name, table.rows.length]), [['Asha', 1], ['Bina', 2], ['Not assigned', 1]]);
});
