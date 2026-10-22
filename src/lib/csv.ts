export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cur = '', q = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cur += c;
  }
  row.push(cur);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

/** Reads a .csv or .xlsx File into rows of strings (first sheet). */
export async function readTable(file: File): Promise<string[][]> {
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import('read-excel-file/browser');
    const rows = (await readSheet(file)) as unknown[][];
    return rows.map((r) => r.map((c) => (c === null || c === undefined ? '' : c instanceof Date ? c.toISOString().slice(0, 16).replace('T', ' ') : String(c))));
  }
  return parseCsv(await file.text());
}

/** Maps rows to objects using the header row, case/space-insensitively. */
export function toObjects(rows: string[][], aliases: Record<string, string[]>): Array<Record<string, string>> {
  if (!rows.length) return [];
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const head = rows[0].map(norm);
  const idx: Record<string, number> = {};
  for (const [field, names] of Object.entries(aliases)) {
    const i = head.findIndex((h) => [field, ...names].map(norm).includes(h));
    if (i >= 0) idx[field] = i;
  }
  return rows.slice(1).map((r) => Object.fromEntries(Object.entries(idx).map(([f, i]) => [f, (r[i] ?? '').trim()])));
}

/** Saves rows as a CSV file (opens cleanly in Excel) - used for demo import files. */
export function downloadCsv(filename: string, rows: string[][]) {
  const csv = '\ufeff' + rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
