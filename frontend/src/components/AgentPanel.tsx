import type { ScheduleAlert } from '../lib/alerts';
import { DAY_LABELS, type Suggestion } from '../types/calendar';
import styles from './AgentPanel.module.css';
import { Button } from './Button';
import { AgentIcon, AlertIcon } from './CalendarIcons';

export interface AgentPanelProps {
  alerts?: ReadonlyArray<ScheduleAlert>;
  suggestions: ReadonlyArray<Suggestion>;
  onAccept: (id: string) => void;
  onChangeSuggestion: (id: string) => void;
  onDismiss: (id: string) => void;
}

export function AgentPanel({
  alerts = [],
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
            Propuestas para aprovechar tus bloques libres.
          </p>
        </div>

        {pending.length === 0 ? (
          <p className={styles.empty}>
            No hay sugerencias pendientes por ahora.
          </p>
        ) : (
          <ul className={styles.list}>
            {pending.map((suggestion) => {
              const { block } = suggestion;
              return (
                <li key={suggestion.id} className={styles.card}>
                  <div className={styles.cardHeader}>
                    <AgentIcon />
                    <h3 className={styles.cardTitle}>{block.title}</h3>
                  </div>
                  <p className={styles.meta}>
                    <span>
                      {DAY_LABELS[block.day]} {block.start}–{block.end}
                    </span>
                    {block.courseCode ? (
                      <span className={styles.code}>{block.courseCode}</span>
                    ) : null}
                  </p>
                  <p className={styles.reason}>{suggestion.reason}</p>
                  <div className={styles.actions}>
                    <Button
                      variant="secondary"
                      onClick={() => onAccept(suggestion.id)}
                    >
                      Agendar
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => onChangeSuggestion(suggestion.id)}
                    >
                      Cambiar
                    </Button>
                    <Button
                      variant="tertiary"
                      onClick={() => onDismiss(suggestion.id)}
                    >
                      Descartar
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
