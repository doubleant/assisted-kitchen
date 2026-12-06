import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type KeyboardCoordinateGetter } from "@dnd-kit/core";
import { Check, ChevronDown, GripVertical, Minus, Pencil, Plus, Trash2, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cleanItemName, KITCHEN_CATEGORIES, initialCollapsedCategories, isKitchenCategory, kitchenCategory, quantityAfterChange, type KitchenCategory } from "@/lib/kitchen";

type KitchenItem = { id: string; name: string; quantity: number; category_override: string | null; is_priority: boolean };
type Props = {
  items: KitchenItem[];
  moving: boolean;
  adjusting: boolean;
  savingPriority: boolean;
  onMove: (id: string, category: KitchenCategory) => Promise<void>;
  onQuantity: (id: string, delta: -1 | 1) => void;
  onPriority: (id: string, checked: boolean) => void;
};

const categoryCoordinates: KeyboardCoordinateGetter = (event, { context }) => {
  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) return;
  event.preventDefault();
  const current = context.over?.id ?? context.active?.data.current?.['category'];
  const index = KITCHEN_CATEGORIES.findIndex((category) => category === current);
  const direction = event.code === "ArrowUp" || event.code === "ArrowLeft" ? -1 : 1;
  const category = KITCHEN_CATEGORIES[Math.max(0, Math.min(KITCHEN_CATEGORIES.length - 1, index + direction))];
  if (!category) return;
  const rect = context.droppableRects.get(category);
  const activeRect = context.collisionRect;
  return rect && activeRect ? { x: rect.left + (rect.width - activeRect.width) / 2, y: rect.top + (rect.height - activeRect.height) / 2 } : undefined;
};

function Item({ item, category, moving, adjusting, savingPriority, onQuantity, onPriority }: {
  item: KitchenItem; category: KitchenCategory;
} & Pick<Props, "moving" | "adjusting" | "savingPriority" | "onQuantity" | "onPriority">) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({ id: item.id, data: { category }, disabled: moving || adjusting || savingPriority });
  const qc = useQueryClient();
  const [offset, setOffset] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const start = useRef<{ x: number; y: number; base: number; active: boolean } | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.name);
  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState("");
  const saveName = async () => {
    const name = cleanItemName(draft);
    if (!name) { setRenameError("Enter a name."); return; }
    if (name === item.name) { setEditing(false); return; }
    setRenaming(true);
    const { error } = await supabase.rpc("rename_kitchen_item", { item_id: item.id, new_name: name });
    setRenaming(false);
    if (error) { setRenameError("Couldn't rename that item."); return; }
    setEditing(false); setRenameError("");
    await Promise.all([qc.invalidateQueries({ queryKey: ["kitchen"] }), qc.invalidateQueries({ queryKey: ["premium-tools"] })]);
  };
  const REVEAL = 88;
  const open = offset >= REVEAL;
  const remove = async () => {
    setDeleting(true);
    const { error } = await supabase.from("kitchen_items").delete().eq("id", item.id);
    setDeleting(false);
    if (error) return;
    await Promise.all([qc.invalidateQueries({ queryKey: ["kitchen"] }), qc.invalidateQueries({ queryKey: ["premium-tools"] })]);
  };
  return (
    <li ref={setNodeRef} className={`relative overflow-hidden ${isDragging ? "opacity-40" : ""}`}>
      <div className="absolute inset-y-0 left-0 flex items-center" style={{ width: REVEAL }} aria-hidden={!open}>
        <Button type="button" variant="destructive" size="sm" tabIndex={open ? 0 : -1} className="h-[calc(100%-0.5rem)] w-[calc(100%-0.5rem)]" disabled={deleting} onClick={() => void remove()} aria-label={`Delete ${item.name}`}><Trash2 />Delete</Button>
      </div>
      <div
        className={`relative grid touch-pan-y grid-cols-[minmax(0,1fr)_auto] items-center gap-2 bg-card py-3 text-sm text-card-foreground ${start.current?.active ? "" : "transition-transform motion-reduce:transition-none"}`}
        style={{ transform: `translateX(${offset}px)` }}
        onPointerDown={(e) => { if ((e.target as HTMLElement).closest("button,label,input")) return; start.current = { x: e.clientX, y: e.clientY, base: offset, active: false }; }}
        onPointerMove={(e) => {
          const s = start.current; if (!s) return;
          const dx = e.clientX - s.x; const dy = e.clientY - s.y;
          if (!s.active) { if (Math.abs(dy) > 10) { start.current = null; return; } if (Math.abs(dx) < 8) return; s.active = true; e.currentTarget.setPointerCapture(e.pointerId); }
          setOffset(Math.max(0, Math.min(REVEAL + 20, s.base + dx)));
        }}
        onPointerUp={() => { const s = start.current; start.current = null; if (s?.active) setOffset((o) => (o > REVEAL / 2 ? REVEAL : 0)); else if (s && open) setOffset(0); }}
        onPointerCancel={() => { start.current = null; setOffset((o) => (o > REVEAL / 2 ? REVEAL : 0)); }}
      >
      <div className="flex min-w-0 items-center gap-1">
        <Button ref={setActivatorNodeRef} type="button" variant="ghost" size="icon" className="shrink-0 touch-none cursor-grab active:cursor-grabbing" {...attributes} {...listeners} aria-label={`Move ${item.name}`} title={`Move ${item.name}`} disabled={moving || adjusting || savingPriority}><GripVertical /></Button>
        <div className="min-w-0">
          {editing ? (
            <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); void saveName(); }}>
              <Input autoFocus aria-label={`New name for ${item.name}`} value={draft} maxLength={200} disabled={renaming} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { setEditing(false); setDraft(item.name); setRenameError(""); } }} className="h-8 min-w-0" />
              <Button type="submit" variant="ghost" size="icon" className="shrink-0" disabled={renaming} aria-label="Save name"><Check /></Button>
              <Button type="button" variant="ghost" size="icon" className="shrink-0" disabled={renaming} aria-label="Cancel rename" onClick={() => { setEditing(false); setDraft(item.name); setRenameError(""); }}><X /></Button>
            </form>
          ) : (
            <span className="flex items-center gap-1 break-words">{item.name}
              <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0 text-muted-foreground" aria-label={`Edit ${item.name}`} title="Edit name" onClick={() => { setDraft(item.name); setEditing(true); }}><Pencil /></Button>
            </span>
          )}
          {renameError && <p role="alert" className="text-xs text-destructive">{renameError}</p>}
          <label className={`mt-1 flex min-h-8 w-fit cursor-pointer items-center gap-2 text-xs ${item.is_priority ? "font-semibold text-primary" : "text-muted-foreground"}`}>
            <Checkbox aria-label={`Prioritize ${item.name}`} title="Priority ingredient" checked={item.is_priority} disabled={savingPriority || moving || adjusting} onCheckedChange={(checked) => onPriority(item.id, checked === true)} />
            Priority
          </label>
        </div>
      </div>
      <div role="group" aria-label={`Quantity for ${item.name}`} className="grid shrink-0 grid-cols-[2.25rem_2.5rem_2.25rem] items-center rounded-lg border bg-background">
        <Button type="button" variant="ghost" size="icon" aria-label={`Decrease ${item.name}`} title={quantityAfterChange(item.quantity, -1) === 0 ? "Remove last item" : "Decrease quantity"} disabled={adjusting || moving} onClick={() => onQuantity(item.id, -1)}><Minus /></Button>
        <output aria-label={`Quantity of ${item.name}`} className="text-center font-semibold tabular-nums" aria-live="polite">{item.quantity}</output>
        <Button type="button" variant="ghost" size="icon" aria-label={`Increase ${item.name}`} title="Increase quantity" disabled={adjusting || moving} onClick={() => onQuantity(item.id, 1)}><Plus /></Button>
      </div>
      </div>
    </li>
  );
}

function Category({ category, items, collapsed, toggle, moving, adjusting, savingPriority, onQuantity, onPriority }: {
  category: KitchenCategory; items: KitchenItem[]; collapsed: boolean; toggle: () => void;
} & Pick<Props, "moving" | "adjusting" | "savingPriority" | "onQuantity" | "onPriority">) {
  const { setNodeRef, isOver } = useDroppable({ id: category, disabled: moving });
  return (
    <section ref={setNodeRef} aria-label={category} className={`min-w-0 rounded-md transition-colors ${isOver ? "bg-accent ring-2 ring-ring" : ""}`}>
      <h3 className="mb-1 border-b pb-1 text-xs font-semibold uppercase text-muted-foreground">
        <Button type="button" variant="ghost" aria-expanded={!collapsed} aria-label={`${collapsed ? "Expand" : "Collapse"} ${category}`} onClick={toggle} className="h-auto min-h-9 w-full justify-between gap-2 px-0 text-left text-xs uppercase whitespace-normal">
          <span className="flex min-w-0 items-center gap-1"><ChevronDown className={`shrink-0 transition-transform motion-reduce:transition-none ${collapsed ? "-rotate-90" : ""}`} />{category}</span><span className="shrink-0 tabular-nums">{items.length}</span>
        </Button>
      </h3>
      {!collapsed && (items.length ? <ul className="divide-y divide-border">{items.map((item) => <Item key={item.id} item={item} category={category} moving={moving} adjusting={adjusting} savingPriority={savingPriority} onQuantity={onQuantity} onPriority={onPriority} />)}</ul> : <p className="py-2 text-sm text-muted-foreground">No items.</p>)}
    </section>
  );
}

export function KitchenCategoryList({ items, moving, adjusting, savingPriority, onMove, onQuantity, onPriority }: Props) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(initialCollapsedCategories);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: categoryCoordinates }));
  const activeItem = items.find((item) => item.id === activeId);
  return (
    <DndContext sensors={sensors} onDragStart={({ active }) => { setActiveId(String(active.id)); setStatus(""); }} onDragCancel={() => setActiveId(null)} onDragEnd={({ active, over }) => {
      setActiveId(null);
      if (!over || !isKitchenCategory(over.id)) return;
      const category = over.id;
      const item = items.find((entry) => entry.id === active.id);
      if (!item || kitchenCategory(item.name, item.category_override) === category) return;
      void onMove(item.id, category).then(() => {
        setCollapsed((previous) => ({ ...previous, [category]: false }));
        setStatus(`${item.name} moved to ${category}.`);
      }).catch(() => setStatus(`Couldn't move ${item.name}. Please try again.`));
    }}>
      <div className="grid gap-5">
        {KITCHEN_CATEGORIES.map((category) => <Category key={category} category={category} items={items.filter((item) => kitchenCategory(item.name, item.category_override) === category).sort((a, b) => a.name.localeCompare(b.name))} collapsed={collapsed[category] ?? true} toggle={() => setCollapsed((previous) => ({ ...previous, [category]: !previous[category] }))} moving={moving} adjusting={adjusting} savingPriority={savingPriority} onQuantity={onQuantity} onPriority={onPriority} />)}
      </div>
      <p role="status" className="sr-only">{status}</p>
      <DragOverlay>{activeItem ? <div className="max-w-xs rounded-md border bg-card p-3 text-sm text-card-foreground shadow-md">{activeItem.name}</div> : null}</DragOverlay>
    </DndContext>
  );
}