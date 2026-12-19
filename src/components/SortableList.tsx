import { createContext, useContext, useState, type CSSProperties, type ReactNode } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DraggableAttributes,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import type { SyntheticListenerMap } from "@dnd-kit/core/dist/hooks/utilities";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { restrictToVerticalAxis, restrictToParentElement } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { persistOrder, type OrderableTable } from "@/lib/db";

type HandleCtx = {
  attributes: DraggableAttributes;
  listeners: SyntheticListenerMap | undefined;
  setActivatorNodeRef: (el: HTMLElement | null) => void;
  isDragging: boolean;
};
const HandleContext = createContext<HandleCtx | null>(null);

/** Lista ordenável por arraste (só a alça inicia o arraste). */
export function SortableList<T extends { id: string }>({
  items,
  onReorder,
  children,
  className,
}: {
  items: T[];
  onReorder: (next: T[]) => void;
  children: ReactNode;
  className?: string;
}) {
  const sensors = useSensors(
    // Mouse/caneta: arrasta na hora após 4px.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    // Toque: segura ~150ms; se mover >6px antes disso, é rolagem de página.
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [active, setActive] = useState(false);

  function onDragStart(_e: DragStartEvent) {
    setActive(true);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try { navigator.vibrate?.(10); } catch { /* noop */ }
    }
  }
  function onDragEnd(e: DragEndEvent) {
    setActive(false);
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const from = items.findIndex((i) => i.id === active.id);
    const to = items.findIndex((i) => i.id === over.id);
    if (from < 0 || to < 0) return;
    onReorder(arrayMove(items, from, to));
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis, restrictToParentElement]}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActive(false)}
      autoScroll={{ threshold: { x: 0, y: 0.2 } }}
    >
      <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <div className={className} data-sorting={active}>{children}</div>
      </SortableContext>
    </DndContext>
  );
}

export function SortableRow({
  id,
  className,
  children,
  ...rest
}: {
  id: string;
  className?: string;
  children: ReactNode;
} & Record<`data-${string}`, string | number | boolean | undefined>) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id });
  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };
  return (
    <HandleContext.Provider value={{ attributes, listeners, setActivatorNodeRef, isDragging }}>
      <div ref={setNodeRef} style={style} className={className} data-dragging={isDragging} {...rest}>
        {children}
      </div>
    </HandleContext.Provider>
  );
}

/** Alça de arraste. Deve ficar dentro de um SortableRow. */
export function DragHandle({ children, className = "", label = "arrastar" }: { children?: ReactNode; className?: string; label?: string }) {
  const ctx = useContext(HandleContext);
  if (!ctx) return <span className={className}>{children}</span>;
  return (
    <button
      type="button"
      ref={ctx.setActivatorNodeRef}
      className={`drag-handle ${className}`}
      aria-label={label}
      {...ctx.attributes}
      {...ctx.listeners}
    >
      {children ?? <GripIcon />}
    </button>
  );
}

function GripIcon() {
  return (
    <svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor" aria-hidden="true">
      <circle cx="2.5" cy="2" r="1.4" /><circle cx="7.5" cy="2" r="1.4" />
      <circle cx="2.5" cy="7" r="1.4" /><circle cx="7.5" cy="7" r="1.4" />
      <circle cx="2.5" cy="12" r="1.4" /><circle cx="7.5" cy="12" r="1.4" />
    </svg>
  );
}

/** Reordena otimisticamente no cache, grava posições e faz rollback em erro. */
export function useOptimisticReorder<T extends { id: string }>(queryKey: QueryKey, table: OrderableTable) {
  const qc = useQueryClient();
  return async (next: T[]) => {
    const prev = qc.getQueryData<T[]>(queryKey);
    qc.setQueryData<T[]>(queryKey, next.map((it, i) => ({ ...it, position: i })));
    try {
      await persistOrder(table, next.map((i) => i.id));
    } catch (e: any) {
      qc.setQueryData(queryKey, prev);
      toast.error(`não foi possível salvar a ordem: ${e?.message ?? e}`);
    } finally {
      qc.invalidateQueries({ queryKey });
    }
  };
}
