import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Upload } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/dialog';
import { api } from '@/lib/api';
import { downloadCsv, ignoredColumns, readTable, toObjects } from '@/lib/csv';
import { money, num } from '@/lib/format';
import { useToast } from '@/lib/toast';

const ALIASES = {
  item: ['item', 'name', 'item name', 'sku'],
  store: ['store', 'location'],
  kind: ['increase/decrease', 'increase or decrease', 'type', 'kind', 'action', 'direction', 'adjustment'],
  qty: ['qty', 'quantity'],
  price: ['price', 'unit cost', 'rate', 'cost'],
  reason: ['reason', 'note', 'remarks'],
};

/**
 * Upload a stock adjustment sheet (item, store, increase / decrease, qty, price, reason). The sheet is checked on the server and
 * previewed first; it is applied only when every row is correct - all rows or none. Only a store's manager may change its stock.
 */
export default function StockUploadModal({ open, onClose, endpoint, title, intro, demo, doneText, invalidate }: {
  open: boolean; onClose: () => void; endpoint: string; title: string; intro: ReactNode;
  demo: () => Promise<string[][]> | string[][]; doneText: (r: any) => string; invalidate: string[][];
}) {
  const toast = useToast();
  const qc = useQueryClient();
  const ref = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [ignored, setIgnored] = useState<string[]>([]);
  const [file, setFile] = useState('');
  const [plan, setPlan] = useState<any | null>(null);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const reset = () => { setRows([]); setPlan(null); setFile(''); setIgnored([]); };
  const close = () => { reset(); onClose(); };
  const check = useMutation({ mutationFn: ({ rows: r, skipped }: { rows: any[]; skipped: string[] }) => api.post(endpoint, { rows: r, preview: true, ignoredColumns: skipped }), onSuccess: (p: any) => { setPlan(p); setOnlyProblems(!p.ok); }, onError: (e) => toast.error(e) });
  const save = useMutation({
    mutationFn: () => api.post(endpoint, { rows, ignoredColumns: ignored }),
    onSuccess: (r: any) => { toast.success(doneText(r)); for (const k of invalidate) qc.invalidateQueries({ queryKey: k }); close(); },
    // the stock moved under us: show the fresh check
    onError: (e: any) => { if (e?.data?.preview) { setPlan(e.data.preview); setOnlyProblems(true); } toast.error(e); },
  });
  const pick = async (f?: File) => {
    if (!f) return;
    setPlan(null);
    try {
      const table = await readTable(f);
      const skipped = ignoredColumns(table, ALIASES);
      setIgnored(skipped);
      const objs = toObjects(table, ALIASES).filter((r) => Object.values(r).some((v) => String(v ?? '').trim()));
      if (!objs.length) return toast.warn('No rows found in that file', 'The first row must be the header: Item, Store, Increase/Decrease, Qty, Price (and Reason).');
      // "1,200" / "₹ 85" -> 1200 / 85; anything else is sent as written so the check can point at it
      const toNum = (v?: string) => { const t = (v ?? '').replace(/[₹$,\s]/g, ''); if (!t) return undefined; const n = Number(t); return Number.isFinite(n) ? n : v; };
      const parsed = objs.map((r) => ({ ...r, qty: toNum(r.qty), price: toNum(r.price) }));
      setRows(parsed); setFile(f.name);
      check.mutate({ rows: parsed, skipped });
    } catch (e) { toast.error(e); }
  };
  const shown = (plan?.rows ?? []).filter((r: any) => !onlyProblems || r.errors.length);
  const sm = plan?.summary;
  return (
    <Modal open={open} onOpenChange={(o) => !o && close()} size="xl" title={title} description="Change the stock of many items at once. Nothing is applied unless every row is correct."
      footer={<><Button variant="ghost" onClick={close}>Cancel</Button><Button disabled={!plan?.ok} loading={save.isPending} onClick={() => save.mutate()}>{plan ? `Apply all ${sm.rows} row${sm.rows === 1 ? '' : 's'}` : 'Apply'}</Button></>}>
      <div className="rounded-xl border bg-surface-2/40 p-4 text-sm">
        <p className="font-medium">How to fill the sheet</p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-muted">
          <li><b className="text-fg">Columns:</b> <code className="rounded bg-surface px-1">Item</code> (the name as in the catalog), <code className="rounded bg-surface px-1">Store</code>, <code className="rounded bg-surface px-1">Increase/Decrease</code>, <code className="rounded bg-surface px-1">Qty</code>, <code className="rounded bg-surface px-1">Price</code> and optionally <code className="rounded bg-surface px-1">Reason</code>.</li>
          <li><b className="text-fg">Price:</b> required for an increase (the cost of one unit coming in); leave it empty for a decrease, which goes out at the store's average cost.</li>
          <li><b className="text-fg">Only a store's manager (or the Admin) can change its stock, and a store needs a manager before any stock can be entered or adjusted.</b> A row for a store you do not manage rejects the whole sheet. Leave Store empty if you manage just one store.</li>
          <li>One row per item and store. A decrease cannot be more than the store holds.</li>
          {intro}
          <li>You see a preview first, with each problem listed against its row. Columns with data that are not recognised also stop the upload.</li>
        </ul>
      </div>
      <input ref={ref} hidden type="file" accept=".csv,.xlsx,.xls" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant="outline" loading={check.isPending} onClick={() => ref.current?.click()}><Upload />{plan ? 'Choose another file' : 'Choose file'}</Button>
        <Button variant="ghost" onClick={async () => downloadCsv('stock-adjustment-demo.csv', await demo())}><Download />Download demo file</Button>
        {file && <span className="text-sm text-muted">{file}</span>}
      </div>
      {plan && (
        <div className="mt-4 space-y-3">
          <div className={plan.ok ? 'rounded-lg border border-ok/30 bg-ok-soft p-3 text-sm' : 'rounded-lg border border-bad/30 bg-bad-soft p-3 text-sm'}>
            <p className="font-medium">{plan.ok ? `Ready: ${file} - every row is correct.` : `${sm.invalid ? `${sm.invalid} of ${sm.rows} row${sm.rows === 1 ? '' : 's'} need fixing` : 'The sheet needs fixing'} - nothing will be applied until the sheet is correct.`}</p>
            {!!plan.sheetErrors?.length && <ul className="mt-1 list-disc pl-5 text-bad">{plan.sheetErrors.map((x: string) => <li key={x}>{x}</li>)}</ul>}
            <p className="mt-0.5 text-muted">{sm.rows} row{sm.rows === 1 ? '' : 's'} · {sm.increases} increase{sm.increases === 1 ? '' : 's'} worth {money(sm.increaseValue)} · {sm.decreases} decrease{sm.decreases === 1 ? '' : 's'}</p>
          </div>
          {!plan.ok && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} />Only rows with problems</label>}
          <DataTable data={shown} dense rowClassName={(r: any) => (r.errors.length ? 'bg-bad-soft/40' : '')} empty={{ title: 'No rows to show' }}
            columns={[
              { header: 'Row', accessorKey: 'row', cell: ({ getValue }: any) => <span className="tabular text-muted">{getValue()}</span> },
              { header: 'Item', accessorKey: 'item', cell: ({ row: { original: r } }: any) => <div className="min-w-[12rem]"><p className="font-medium">{r.item || <span className="text-bad">(no item)</span>}</p>{r.unit && <p className="text-xs text-muted">{r.unit}</p>}</div> },
              { header: 'Store', accessorKey: 'store' },
              { header: 'Change', accessorKey: 'kind', cell: ({ row: { original: r } }: any) => r.kind ? <Badge tone={r.kind === 'increase' ? 'ok' : 'warn'}>{r.kind === 'increase' ? '+' : '−'}{num(r.qty)}</Badge> : <span className="text-bad">?</span> },
              { header: 'Price', accessorKey: 'price', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular">{getValue() !== null && getValue() !== undefined ? money(getValue()) : '—'}</span> },
              { header: 'Value in', accessorKey: 'value', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular">{getValue() ? money(getValue()) : '—'}</span> },
              { header: 'Check', id: 'check', enableSorting: false, cell: ({ row: { original: r } }: any) => r.errors.length ? <ul className="min-w-[16rem] list-disc pl-4 text-xs text-bad">{r.errors.map((x: string) => <li key={x}>{x}</li>)}</ul> : <Badge tone="ok">OK</Badge> },
            ] as any} />
        </div>
      )}
    </Modal>
  );
}
