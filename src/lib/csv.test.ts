import { describe, expect, it } from 'vitest';
import { ignoredColumns, parseCsv, sniffTable, storeColumns, toCatalogRows, toObjects } from './csv';

describe('sniffTable', () => {
  it('tells the format from the first bytes, not the name', () => {
    expect(sniffTable(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBe('xlsx');
    expect(sniffTable(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).toBe('xls');
    expect(sniffTable(new TextEncoder().encode('Group,Name'))).toBe('csv');
  });
});

describe('parseCsv', () => {
  it('handles quotes, escaped quotes, CRLF and a BOM', () => {
    expect(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"']]);
  });
  it('skips blank lines', () => {
    expect(parseCsv('a\n\n\nb')).toEqual([['a'], ['b']]);
  });
});

describe('toObjects', () => {
  it('maps headers through aliases, ignoring case and spacing', () => {
    const rows = [[' Item Name ', 'QTY'], ['Hinge', '4']];
    expect(toObjects(rows, { name: ['item name'], qty: ['qty', 'quantity'] })).toEqual([{ name: 'Hinge', qty: '4' }]);
  });
});

describe('ignoredColumns', () => {
  const aliases = { name: ['name'], qty: ['qty', 'quantity'], unitCost: ['unit cost'] };
  it('names columns that hold data but would not be read', () => {
    const rows = [['Name', '', 'Colour', 'Qty', 'Qty'], ['A', '5', 'red', '1', '2'], ['B', '6', '', '3', '4']];
    expect(ignoredColumns(rows, aliases)).toEqual(['Column B (no header)', 'Column C "Colour"', 'Column E "Qty"']);
  });
  it('ignores empty columns and understood ones', () => {
    expect(ignoredColumns([['Name', 'Qty', ''], ['A', '1', ''], ['B', '', '']], aliases)).toEqual([]);
  });
});

describe('per-store columns', () => {
  const qty = ['qty', 'quantity'], cost = ['unit cost', 'cost'];
  it('finds a store behind brackets, a dash or a colon', () => {
    const head = ['Name', 'Qty (Yard store)', 'Unit cost (Yard store)', 'Qty - Showroom', 'Unit cost: Showroom', 'Qty', 'Notes'];
    expect(storeColumns([head], qty, cost)).toEqual([{ store: 'Yard store', qtyIdx: 1, costIdx: 2 }, { store: 'Showroom', qtyIdx: 3, costIdx: 4 }]);
  });
  it('reads the stores of each row and does not report their columns as ignored', () => {
    const rows = [['Name', 'Qty (A)', 'Unit cost (A)', 'Qty (B)', 'Unit cost (B)'], ['x', '5', '10', '', ''], ['y', '', '', '2', '3']];
    const stores = storeColumns(rows, qty, cost);
    const objs = toCatalogRows(rows, { name: ['name'] }, stores);
    expect(objs[0].stores).toEqual([{ store: 'A', qty: '5', cost: '10' }]);
    expect(objs[1].stores).toEqual([{ store: 'B', qty: '2', cost: '3' }]);
    expect(ignoredColumns(rows, { name: ['name'] }, stores)).toEqual([]);
    expect(ignoredColumns(rows, { name: ['name'] })).toHaveLength(4);
  });
});
