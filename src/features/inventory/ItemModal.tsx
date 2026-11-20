import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { api } from '@/lib/api';
import OpeningBalances, { openingLines, type OpeningInput } from '@/components/OpeningBalances';
import { usePlants } from '@/lib/queries';
import { useToast } from '@/lib/toast';

/** Add or edit a catalog item. `onSaved` gets the saved item; `withOpening` (default) lets a new item start with stock. */
export function ItemModal({ item, tree, onClose, onSaved, withOpening = true }: { item: any | null; tree: any[]; onClose: () => void; onSaved?: (item: any) => void; withOpening?: boolean }) {
  const toast = useToast();
  const qc = useQueryClient();
  const isNew = item?.id === undefined;
  const [f, setF] = useState<any>(() => ({ categoryId: item?.categoryId ?? '', name: item?.name ?? '', sku: item?.sku ?? '', unit: item?.unit ?? '', reorderLevel: item?.reorderLevel ?? '', description: item?.description ?? '', isTool: !!item?.isTool }));
  const cats = tree.flatMap((g) => g.categories.map((c: any) => ({ value: c.id, label: c.name, hint: g.name })));
  const { stores } = usePlants(isNew && withOpening);
  const [opening, setOpening] = useState<OpeningInput>({});
  const ob = openingLines(opening);
  const m = useMutation({
    mutationFn: () => isNew
      ? api.post('/inventory/items', { categoryId: f.categoryId, name: f.name, sku: f.sku || undefined, unit: f.unit, description: f.description || undefined, reorderLevel: f.reorderLevel === '' ? undefined : +f.reorderLevel, isTool: f.isTool || undefined, openings: ob.lines.length ? ob.lines.map((l) => ({ locationId: l.storeId, qty: l.qty, unitCost: l.cost })) : undefined })
      : api.patch(`/inventory/items/${item.id}`, { categoryId: f.categoryId, name: f.name, sku: f.sku, unit: f.unit, description: f.description, reorderLevel: f.reorderLevel === '' ? null : +f.reorderLevel, isTool: f.isTool }),
    onSuccess: (saved: any) => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['stock'] }); qc.invalidateQueries({ queryKey: ['item-search'] }); onSaved?.(saved); onClose(); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open={!!item} onOpenChange={(o) => !o && onClose()} title={isNew ? 'New item' : 'Edit item'} size="lg" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.name || !f.unit || !f.categoryId || ob.invalid} onClick={() => m.mutate()}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Category" required><Combobox value={f.categoryId} onChange={(v) => setF({ ...f, categoryId: v })} options={cats} placeholder="Choose category" /></Field>
        <Field label="Unit" required hint="e.g. pcs, kg, m"><Input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></Field>
        <Field label="SKU"><Input value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} /></Field>
        <Field label="Reorder level" hint="Flag as low below this quantity"><Input type="number" min="0" step="any" value={f.reorderLevel} onChange={(e) => setF({ ...f, reorderLevel: e.target.value })} /></Field>
        {isNew && withOpening && <OpeningBalances stores={stores.filter((s) => s.active && s.canChangeStock).map((s) => ({ id: s.id, name: s.name, hint: s.plantName }))} hidden={stores.filter((s) => s.active && !s.canChangeStock).length} value={opening} onChange={setOpening} />}
        <label className="flex items-start gap-3 rounded-lg border p-3 text-sm sm:col-span-2"><input type="checkbox" className="mt-0.5" checked={f.isTool} onChange={(e) => setF({ ...f, isTool: e.target.checked })} /><span><span className="block font-medium">Returnable tool</span><span className="text-muted">Requested on material requests and returned through returns like material, but never part of a project's or deliverable's cost; see who has it under Tools. Bought on purchase orders like any item.</span></span></label>
        <Field label="Description" className="sm:col-span-2"><Textarea rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}
