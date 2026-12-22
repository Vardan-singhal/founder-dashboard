'use client';
import { useState, useSyncExternalStore } from 'react';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { cn } from '@/lib/utils';
import { Badge, Button, Select } from './ui';

const stageHex = { new: '#9AA6C4', contacted: '#7F9FD6', proposal: '#E8A98B', negotiation: '#E8935A', won: '#4E9B7E', lost: '#C95B5B', slate: '#9AA6C4', blue: '#7F9FD6', violet: '#7F9FD6', amber: '#D49A3A', emerald: '#4E9B7E', rose: '#C95B5B', todo: '#9AA6C4', in_progress: '#7F9FD6', in_review: '#D49A3A', done: '#4E9B7E', planning: '#9AA6C4', active: '#7F9FD6', on_hold: '#D49A3A', review: '#E8A98B', completed: '#4E9B7E', cancelled: '#C95B5B' };

/** columns: [{ key, label, color, items }], onMove({ id, from, to, index }), renderCard(item), canDrag(item) */
function subscribeToScreen(callback) {
  const media = window.matchMedia('(max-width: 1023px)');
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}
const mobileScreen = () => window.matchMedia('(max-width: 1023px)').matches;

function MobileBoard({ columns, onMove, renderCard, canDrag, onCardClick }) {
  const [selected, setSelected] = useState('');
  const active = columns.find((column) => column.key === selected) || columns.find((column) => column.items.length) || columns[0];
  if (!active) return null;

  return <div className="fo-mobile-board min-w-0 space-y-3">
    <div className="fo-glass fo-card flex min-w-0 flex-col gap-2 p-3">
      <label htmlFor="board-stage" className="text-xs font-semibold text-[var(--muted)]">Stage / status</label>
      <Select id="board-stage" value={active.key} onChange={(event) => setSelected(event.target.value)} options={columns.map((column) => ({ value: column.key, label: column.label + ' (' + column.items.length + ')' }))} />
    </div>
    {active.items.length === 0 ? <div className="fo-empty p-5 text-center text-sm text-[var(--muted)]">No records in this stage.</div> : active.items.map((item) => <article key={item.id} className="fo-kanban-card min-w-0 p-3">
      <div className={cn('fo-record-card min-w-0', onCardClick && 'cursor-pointer')} onClick={(event) => {
        if (!event.target.closest('a, button, input, select, label')) onCardClick?.(item);
      }}>{renderCard(item)}</div>
      <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2 border-t border-[var(--divider)] pt-3">
        {onCardClick && <Button size="sm" variant="secondary" onClick={() => onCardClick(item)}>Open</Button>}
        {canDrag(item) && <div className="min-w-0 flex-1">
          <Select aria-label={'Move record ' + item.id + ' to stage'} placeholder="Move to..." value="" options={columns.filter((column) => column.key !== active.key).map((column) => ({ value: column.key, label: column.label }))} onChange={(event) => {
            const to = event.target.value;
            if (!to) return;
            const destination = columns.find((column) => column.key === to);
            setSelected(active.key);
            onMove({ id: item.id, from: active.key, to, index: destination.items.length });
          }} />
        </div>}
      </div>
    </article>)}
  </div>;
}

export function KanbanBoard({ columns, onMove, renderCard, canDrag = () => true, onCardClick, emptyText = 'Drop a card here' }) {
  const mobile = useSyncExternalStore(subscribeToScreen, mobileScreen, () => false);
  const onDragEnd = (result) => {
    const { destination, source, draggableId } = result;
    if (!destination || (destination.droppableId === source.droppableId && destination.index === source.index)) return;
    onMove({ id: draggableId, from: source.droppableId, to: destination.droppableId, index: destination.index });
  };

  if (mobile) return <MobileBoard columns={columns} onMove={onMove} renderCard={renderCard} canDrag={canDrag} onCardClick={onCardClick} />;

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <div className="flex gap-4 overflow-x-auto pb-5" style={{ scrollSnapType: 'x proximity' }}>
        {columns.map((col) => (
          <section key={col.key} className="fo-kanban-column flex w-[292px] shrink-0 flex-col" style={{ scrollSnapAlign: 'start' }}>
            <header className="flex items-center gap-2.5 px-4 py-4">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: stageHex[col.color] || stageHex[col.key] || 'var(--blue)' }} />
              <h3 className="text-[13px] font-bold text-[var(--heading)] dark:text-[var(--slate-600)]">{col.label}</h3>
              <Badge className="ml-auto">{col.items.length}</Badge>
            </header>
            <Droppable droppableId={col.key}>
              {(provided, snapshot) => (
                <div ref={provided.innerRef} {...provided.droppableProps} className={cn('flex min-h-[140px] flex-1 flex-col gap-2.5 px-2.5 pb-3 transition-colors duration-200', snapshot.isDraggingOver && 'bg-[var(--selected)]')}>
                  {col.items.map((item, index) => (
                    <Draggable key={item.id} draggableId={item.id} index={index} isDragDisabled={!canDrag(item)}>
                      {(p, s) => (
                        <div
                          ref={p.innerRef}
                          {...p.draggableProps}
                          {...p.dragHandleProps}
                          onClick={() => onCardClick?.(item)}
                          className={cn('fo-kanban-card p-4', s.isDragging && 'rotate-[1.5deg] shadow-[0_18px_40px_rgba(80,70,140,0.22)] ring-2 ring-[var(--blue)]', onCardClick && 'cursor-pointer')}
                        >
                          {renderCard(item)}
                        </div>
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}
                  {!col.items.length && !snapshot.isDraggingOver && <p className="py-8 text-center text-xs text-[var(--muted)]">{emptyText}</p>}
                </div>
              )}
            </Droppable>
          </section>
        ))}
      </div>
    </DragDropContext>
  );
}
