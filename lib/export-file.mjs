import { getDateTimeParts } from './business-time.js';

// One export definition, two files.
// report: { title, details: string[], fileName, pagePerTable?, tables: [{ name, columns, rows }] }
// column: { label, width, value(row), type?: 'date' | 'percent' }; width is in Excel characters and sets the PDF proportions.

const dateOnly = /^\d{4}-\d{2}-\d{2}$/;
const brandColor = '#0000c4';

function getWallClock(value) {
  if (!value) return null;
  if (dateOnly.test(value)) return { date: new Date(`${value}T00:00:00Z`), hasTime: false };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const { year, month, day, hour, minute } = getDateTimeParts(date);
  // Excel has no time zones and the writer reads UTC, so carry the India wall-clock time as UTC.
  return { date: new Date(Date.UTC(year, month - 1, day, hour, minute)), hasTime: true };
}

const plainSpaces = (value) => String(value).replace(/[\u00a0\u2009\u202f]/g, ' ');

export function toExcelCell(column, row) {
  const value = column.value(row);
  const style = { alignVertical: 'top', borderStyle: 'thin', borderColor: '#d1d5db' };
  if (column.type === 'date') {
    const clock = getWallClock(value);
    return clock ? { ...style, type: Date, value: clock.date, format: clock.hasTime ? 'dd mmm yyyy hh:mm AM/PM' : 'dd mmm yyyy', align: 'left' } : { ...style, value: null };
  }
  if (value === null || value === undefined || value === '') return { ...style, value: null };
  if (column.type === 'percent') return { ...style, type: Number, value: value / 100, format: '0%' };
  if (typeof value === 'number') return { ...style, type: Number, value };
  return { ...style, type: String, value: plainSpaces(value), wrap: true };
}

const pdfDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' });
const pdfTime = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' });

// shortcut: the built-in PDF fonts only have Western letters, so others print as "?"; embed a font if work is written in Hindi.
const toPdfText = (value) => plainSpaces(value).replaceAll('₹', 'Rs ').replace(/[^\n\x20-\x7e\xa1-\xff–—‘’“”•…€™]/gu, '?');

export function toPdfCell(column, row) {
  const value = column.value(row);
  if (column.type === 'date') {
    const clock = getWallClock(value);
    return clock ? toPdfText(`${pdfDate.format(clock.date)}${clock.hasTime ? ` ${pdfTime.format(clock.date)}` : ''}`) : '';
  }
  if (value === null || value === undefined) return '';
  return toPdfText(column.type === 'percent' ? `${value}%` : value);
}

// Excel refuses sheet names that are over 31 characters, repeated, or contain []:*?/\
export function getSheetNames(names) {
  const used = new Set();
  return names.map((name) => {
    const base = String(name || '').replace(/[[\]:*?/\\]/g, ' ').replace(/^'+|'+$/g, '').trim() || 'Sheet';
    let sheet = base.slice(0, 31).trim();
    for (let copy = 2; used.has(sheet.toLowerCase()); copy += 1) sheet = `${base.slice(0, 27).trim()} ${copy}`;
    used.add(sheet.toLowerCase());
    return sheet;
  });
}

/** One table per person, by name. person(row) returns { id, name }; two people with one name stay apart. */
export function splitByPerson(table, person) {
  const people = new Map();
  for (const row of table.rows) {
    const { id, name } = person(row);
    if (!people.has(id)) people.set(id, { ...table, name: name || 'Not assigned', rows: [] });
    people.get(id).rows.push(row);
  }
  return [...people.values()].sort((left, right) => left.name.localeCompare(right.name));
}

export async function createExcel({ title, details, tables }) {
  const { default: writeExcelFile } = await import('write-excel-file/universal');
  const sheetNames = getSheetNames(tables.map((table) => table.name));
  return writeExcelFile(tables.map(({ name, columns, rows }, index) => ({
    sheet: sheetNames[index],
    orientation: 'landscape',
    columns: columns.map(({ width }) => ({ width })),
    stickyRowsCount: 3,
    autoFilter: { from: { row: 3, column: 1 }, to: { row: rows.length + 3, column: columns.length } },
    data: [
      [{ value: name === title ? title : `${title}: ${name}`, fontWeight: 'bold', fontSize: 14 }],
      [{ value: plainSpaces(details.join('  |  ')), textColor: '#4b5563' }],
      columns.map(({ label }) => ({ value: label, fontWeight: 'bold', textColor: '#ffffff', backgroundColor: brandColor, wrap: true, alignVertical: 'center', borderStyle: 'thin', borderColor: '#d1d5db' })),
      ...rows.map((row) => columns.map((column) => toExcelCell(column, row))),
    ],
  }))).toBlob();
}

export async function createPdf({ title, details, tables, pagePerTable = false }) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const margin = 10;
  const width = pdf.internal.pageSize.getWidth() - margin * 2;
  const height = pdf.internal.pageSize.getHeight();
  pdf.setProperties({ title });
  pdf.setFont('helvetica', 'bold').setFontSize(15).setTextColor('#111827').text(toPdfText(title), margin, 15);
  pdf.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor('#4b5563');
  const detailLines = pdf.splitTextToSize(toPdfText(details.join('  |  ')), width);
  pdf.text(detailLines, margin, 20.5);
  let top = 23 + detailLines.length * 3.6;

  tables.forEach(({ name, columns, rows }, index) => {
    // A heading never sits alone at the foot of a page.
    if (index && (pagePerTable || top > height - 40)) { pdf.addPage(); top = 14; }
    if (name !== title) {
      pdf.setFont('helvetica', 'bold').setFontSize(11).setTextColor('#111827').text(toPdfText(pagePerTable ? `${name} (${rows.length})` : name), margin, top + 2);
      top += 5;
    }
    const totalWidth = columns.reduce((sum, column) => sum + column.width, 0);
    autoTable(pdf, {
      startY: top,
      margin: { top: 12, right: margin, bottom: 13, left: margin },
      theme: 'grid',
      rowPageBreak: 'avoid',
      styles: { font: 'helvetica', fontSize: columns.length > 10 ? 6.5 : 8, cellPadding: 1.3, overflow: 'linebreak', valign: 'top', textColor: '#111827', lineColor: '#d1d5db', lineWidth: 0.1 },
      headStyles: { fillColor: brandColor, textColor: '#ffffff', fontStyle: 'bold', valign: 'middle' },
      alternateRowStyles: { fillColor: '#f8fafc' },
      columnStyles: Object.fromEntries(columns.map((column, position) => [position, { cellWidth: (column.width / totalWidth) * width }])),
      head: [columns.map((column) => column.label)],
      body: rows.map((row) => columns.map((column) => toPdfCell(column, row))),
    });
    top = pdf.lastAutoTable.finalY + 8;
  });

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page).setFont('helvetica', 'normal').setFontSize(7.5).setTextColor('#6b7280');
    pdf.text(toPdfText(title), margin, height - 6);
    pdf.text(`Page ${page} of ${pages}`, margin + width, height - 6, { align: 'right' });
  }
  return pdf.output('blob');
}

export async function downloadReport(report, format) {
  if (!report.tables.some((table) => table.rows.length)) throw new Error('There is nothing to export for these filters.');
  const tables = report.tables.filter((table) => table.rows.length);
  const generated = `Generated: ${pdfDate.format(getWallClock(new Date()).date)} ${pdfTime.format(getWallClock(new Date()).date)}`;
  const complete = { ...report, tables, details: [...report.details, generated] };
  const blob = await (format === 'pdf' ? createPdf(complete) : createExcel(complete));
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${report.fileName}.${format === 'pdf' ? 'pdf' : 'xlsx'}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Safari still reads the file after the click returns.
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

