import type { ScheduleAlert } from '../lib/alerts';
import type { CalendarBlock, Suggestion } from '../types/calendar';
import styles from './AgentPanel.module.css';
import { AlertIcon } from './CalendarIcons';
import { SuggestionCard } from './SuggestionCard';

export interface AgentPanelProps {
  alerts?: ReadonlyArray<ScheduleAlert>;
  blocks: ReadonlyArray<CalendarBlock>;
  suggestions: ReadonlyArray<Suggestion>;
  onAccept: (id: string) => void;
  onChangeSuggestion: (id: string) => void;
  onDismiss: (id: string) => void;
}

export function AgentPanel({
  alerts = [],
  blocks,
  suggestions,
  onAccept,
  onChangeSuggestion,
  onDismiss,
}: AgentPanelProps) {
  const pending = suggestions.filter((item) => item.status === 'pending');

  return (
    <div className={styles.panel}>
      {alerts.length > 0 ? (
        <section className={styles.section} aria-label="Avisos del horario">
          <h2 className={styles.title}>Avisos</h2>
          <ul className={styles.list}>
            {alerts.map((alert) => (
              <li key={alert.id} className={styles.alertCard}>
                <span className={styles.alertIcon}>
                  <AlertIcon />
                </span>
                <p className={styles.alertText}>{alert.message}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className={styles.section} aria-label="Sugerencias del agente">
        <div className={styles.header}>
          <h2 className={styles.title}>Agente</h2>
          <p className={styles.subtitle}>
            Opciones si quieres aprovechar un hueco de tu día.
          </p>
        </div>

        {pending.length === 0 ? (
          <p className={styles.empty}>
            No hay sugerencias pendientes por ahora.
          </p>
        ) : (
          <>
            <ul className={styles.list}>
              {pending.map((suggestion) => (
                <SuggestionCard
                  key={suggestion.id}
                  suggestion={suggestion}
                  blocks={blocks}
                  onAccept={onAccept}
                  onAdjust={onChangeSuggestion}
                  onDismiss={onDismiss}
                />
              ))}
            </ul>
            <p className={styles.footnote}>
              No necesitas decidir ahora. Puedes continuar con tus planes.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
