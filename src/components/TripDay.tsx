
import { motion } from "framer-motion";
import { Plus, Settings2, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Event } from "@/data/tripData";
import EventCard from "./EventCard";
import { useLanguage } from "@/i18n";
import { Droppable, Draggable } from "@hello-pangea/dnd";

interface DayProps {
  day: {
    dayNumber: number;
    events: Event[];
  };
  onDeletePlace?: (placeId: string, dayNumber: number) => void;
  onDeleteDay?: (dayNumber: number) => void;
  onAddPlaces?: (dayNumber: number) => void;
  canEdit?: boolean;
}

const TripDay = ({ day, onDeletePlace, onDeleteDay, onAddPlaces, canEdit = true }: DayProps) => {

  const { t } = useLanguage();

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="space-y-3"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-2xl font-bold text-foreground">{String(day.dayNumber).padStart(2, '0')}</span>
          <span className="text-muted-foreground">{t('day')}</span>
        </div>
        <div className="flex gap-2">
          {canEdit && (
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              className="p-2 rounded-full hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors"
              onClick={() => onAddPlaces?.(day.dayNumber)}
              title={t('addPlacesToDay').replace('{day}', String(day.dayNumber))}
            >
              <Plus className="h-5 w-5" />
            </motion.button>
          )}
          {canEdit && onDeleteDay && (
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              className="p-2 rounded-full hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
              onClick={() => onDeleteDay(day.dayNumber)}
              title={t('deleteDay')}
            >
              <Trash2 className="h-5 w-5" />
            </motion.button>
          )}
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            className="p-2 rounded-full hover:bg-muted"
          >
            <Settings2 className="h-5 w-5 text-muted-foreground" />
          </motion.button>
        </div>

      </div>

      <Droppable droppableId={`day-${day.dayNumber}`}>
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className={`space-y-3 min-h-[60px] rounded-xl transition-colors ${
              snapshot.isDraggingOver ? 'bg-primary/5 ring-2 ring-primary/20' : ''
            } ${day.events.length === 0 ? 'border-2 border-dashed border-muted-foreground/20 flex items-center justify-center' : ''}`}
          >
            {day.events.length === 0 && !snapshot.isDraggingOver && (
              <p className="text-sm text-muted-foreground py-4">
                {t('dropPlaceHere', { defaultValue: 'Drag a place here' })}
              </p>
            )}
            {day.events.map((event, index) => (
              <Draggable key={event.id} draggableId={event.id} index={index} isDragDisabled={!canEdit}>
                {(dragProvided, dragSnapshot) => (
                  <div
                    ref={dragProvided.innerRef}
                    {...dragProvided.draggableProps}
                    {...(canEdit ? dragProvided.dragHandleProps : {})}
                    className={`${dragSnapshot.isDragging ? 'opacity-90 shadow-lg rotate-1' : ''}`}
                  >
                    <EventCard 
                      event={{
                        placeId: (event as any).placeId || event.id,
                        title: event.name,
                        description: event.description,
                        address: event.adress,
                        images: event.images || [],
                        multilingual: event.multilingual
                      }} 
                      isDragging={dragSnapshot.isDragging}
                      onDelete={canEdit && onDeletePlace ? () => onDeletePlace(event.id, day.dayNumber) : undefined}
                    />
                  </div>
                )}
              </Draggable>
            ))}

            {provided.placeholder}
          </div>
        )}
      </Droppable>
    </motion.div>
  );
};

export default TripDay;
