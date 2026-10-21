import { describe, expect, it } from 'vitest';
import { parseCsv, toObjects } from './csv';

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
