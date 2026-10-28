import { describe, expect, it } from 'vitest';
import { ignoredColumns, parseCsv, sniffTable, toObjects } from './csv';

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
