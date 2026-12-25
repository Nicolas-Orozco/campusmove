import { EmptyState } from '../components/EmptyState';
import { WeekCalendar } from '../components/WeekCalendar';
import type { CalendarBlock, Suggestion } from '../types/calendar';
import styles from './CalendarScreen.module.css';

export interface CalendarScreenProps {
  blocks: ReadonlyArray<CalendarBlock>;
  suggestions: ReadonlyArray<Suggestion>;
  alertBlockIds: ReadonlySet<string>;
}

export function CalendarScreen({
  blocks,
  suggestions,
  alertBlockIds,
}: CalendarScreenProps) {
  if (blocks.length === 0) {
    return (
      <EmptyState
        title="Calendario"
        description="Aún no hay horario. Importa una captura del portal de matrícula."
      />
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Calendario</h1>
        <p className={styles.meta}>Datos ficticios de demostración</p>
      </div>
      <WeekCalendar
        blocks={blocks}
        suggestions={suggestions}
        alertBlockIds={alertBlockIds}
      />
    </div>
  );
}
