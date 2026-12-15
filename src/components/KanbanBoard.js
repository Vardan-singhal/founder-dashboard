'use client';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { cn } from '@/lib/utils';
import { Badge } from './ui';

const stageHex = { new: '#9AA6C4', contacted: '#7F9FD6', proposal: '#E8A98B', negotiation: '#E8935A', won: '#4E9B7E', lost: '#C95B5B', slate: '#9AA6C4', blue: '#7F9FD6', violet: '#7F9FD6', amber: '#D49A3A', emerald: '#4E9B7E', rose: '#C95B5B', todo: '#9AA6C4', in_progress: '#7F9FD6', in_review: '#D49A3A', done: '#4E9B7E', planning: '#9AA6C4', active: '#7F9FD6', on_hold: '#D49A3A', review: '#E8A98B', completed: '#4E9B7E', cancelled: '#C95B5B' };

/** columns: [{ key, label, color, items }], onMove({ id, from, to, index }), renderCard(item), canDrag(item) */
export function KanbanBoard({ columns, onMove, renderCard, canDrag = () => true, onCardClick, emptyText = 'Drop a card here' }) {
  const onDragEnd = (result) => {
    const { destination, source, draggableId } = result;
    if (!destination || (destination.droppableId === source.droppableId && destination.index === source.index)) return;
    onMove({ id: draggableId, from: source.droppableId, to: destination.droppableId, index: destination.index });
  };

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
