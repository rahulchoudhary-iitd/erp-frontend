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

const cell = (c: unknown) => (c === null || c === undefined ? '' : c instanceof Date ? c.toISOString().slice(0, 16).replace('T', ' ') : String(c));

/** What a spreadsheet file really is, from its first bytes - Excel files are often renamed to .csv, so the name is not trusted. */
export function sniffTable(head: Uint8Array): 'xlsx' | 'xls' | 'csv' {
  if (head[0] === 0x50 && head[1] === 0x4b) return 'xlsx'; // zip
  if (head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0) return 'xls'; // Excel 97-2003 (OLE compound file)
  return 'csv';
}

/** Reads a .csv, .xlsx or .xls File into rows of strings (first sheet). */
export async function readTable(file: File): Promise<string[][]> {
  const kind = sniffTable(new Uint8Array(await file.slice(0, 4).arrayBuffer()));
  if (kind === 'xlsx') {
    const { readSheet } = await import('read-excel-file/browser');
    return ((await readSheet(file)) as unknown[][]).map((r) => r.map(cell));
  }
  if (kind === 'xls') {
    // SheetJS is only loaded for the old format; read-excel-file cannot read it
    const XLSX = await import('xlsx');
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '', blankrows: false });
    return rows.map((r) => r.map(cell));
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

const colLetter = (i: number) => { let s = '', n = i; do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0); return s; };

/** Columns that hold data but would not be read by `toObjects` (no header, an unknown header, or a repeated one). */
/** A "Qty (Yard store)" / "Unit cost (Yard store)" pair of columns: opening stock in one named store. */
export interface StoreColumn { store: string; qtyIdx: number; costIdx: number }

/**
 * Finds per-store columns in the header row: a quantity name followed by the store in brackets, or after a dash or colon
 * ("Qty (Yard store)", "Qty - Yard store", "Unit cost: Yard store"). The store is whatever follows; it is matched to the
 * real stores by the server.
 */
export function storeColumns(rows: string[][], qtyNames: string[], costNames: string[]): StoreColumn[] {
  if (!rows.length) return [];
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const pattern = (names: string[]) => new RegExp(`^(?:${names.map(esc).join('|')})\\s*(?:[\\(\\[]\\s*(.+?)\\s*[\\)\\]]|[-:\u2013\u2014]\\s*(.+?))\\s*$`, 'i');
  const q = pattern(qtyNames), c = pattern(costNames);
  const by = new Map<string, StoreColumn>();
  rows[0].forEach((h, i) => {
    const head = (h ?? '').trim();
    const mq = q.exec(head), mc = c.exec(head);
    const store = ((mq ?? mc)?.[1] ?? (mq ?? mc)?.[2] ?? '').trim();
    if (!store) return;
    const cur = by.get(store.toLowerCase()) ?? { store, qtyIdx: -1, costIdx: -1 };
    if (mq) cur.qtyIdx = i; else cur.costIdx = i;
    by.set(store.toLowerCase(), cur);
  });
  return [...by.values()];
}

/** Rows as objects (see `toObjects`), each with the opening stock of every store that has a quantity or cost on that row. */
export function toCatalogRows(rows: string[][], aliases: Record<string, string[]>, stores: StoreColumn[]): Array<Record<string, any> & { stores: Array<{ store: string; qty: string; cost: string }> }> {
  const objs = toObjects(rows, aliases);
  return objs.map((o, i) => {
    const r = rows[i + 1] ?? [];
    const cell = (x: number) => (x >= 0 ? (r[x] ?? '').trim() : '');
    return { ...o, stores: stores.map((c) => ({ store: c.store, qty: cell(c.qtyIdx), cost: cell(c.costIdx) })).filter((c) => c.qty || c.cost) };
  });
}

export function ignoredColumns(rows: string[][], aliases: Record<string, string[]>, stores: StoreColumn[] = []): string[] {
  if (!rows.length) return [];
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const head = rows[0].map(norm);
  const used = new Set<number>(stores.flatMap((c) => [c.qtyIdx, c.costIdx]));
  for (const [field, names] of Object.entries(aliases)) {
    const i = head.findIndex((h) => [field, ...names].map(norm).includes(h));
    if (i >= 0) used.add(i);
  }
  const width = Math.max(...rows.map((r) => r.length));
  const out: string[] = [];
  for (let i = 0; i < width; i++) {
    if (used.has(i) || !rows.slice(1).some((r) => (r[i] ?? '').trim())) continue;
    const title = (rows[0][i] ?? '').trim();
    out.push(title ? `Column ${colLetter(i)} "${title}"` : `Column ${colLetter(i)} (no header)`);
  }
  return out;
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
