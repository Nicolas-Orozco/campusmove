import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { WeekCalendar } from '../components/WeekCalendar';
import type { CalendarBlock, Suggestion } from '../types/calendar';
import styles from './CalendarScreen.module.css';

export interface CalendarScreenProps {
  blocks: ReadonlyArray<CalendarBlock>;
  suggestions: ReadonlyArray<Suggestion>;
  alertBlockIds: ReadonlySet<string>;
  onAddActivity: () => void;
  onSelectBlock: (block: CalendarBlock) => void;
}

export function CalendarScreen({
  blocks,
  suggestions,
  alertBlockIds,
  onAddActivity,
  onSelectBlock,
}: CalendarScreenProps) {
  if (blocks.length === 0) {
    return (
      <EmptyState
        title="Calendario"
        description="Aún no hay horario. Importa una captura del portal de matrícula."
        action={
          <Button variant="primary" onClick={onAddActivity}>
            Agregar actividad
          </Button>
        }
      />
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <h1 className={styles.title}>Calendario</h1>
          <p className={styles.meta}>Datos ficticios de demostración</p>
        </div>
        <Button variant="primary" onClick={onAddActivity}>
          Agregar actividad
        </Button>
      </div>
      <WeekCalendar
        blocks={blocks}
        suggestions={suggestions}
        alertBlockIds={alertBlockIds}
        onSelectBlock={onSelectBlock}
      />
    </div>
  );
}
