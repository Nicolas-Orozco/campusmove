import { getSuggestionContext } from '../lib/suggestionContext';
import { toMinutes } from '../lib/time';
import type { CalendarBlock, Suggestion } from '../types/calendar';
import { Button } from './Button';
import { AgentIcon } from './CalendarIcons';
import styles from './SuggestionCard.module.css';

export interface SuggestionCardProps {
  suggestion: Suggestion;
  blocks: ReadonlyArray<CalendarBlock>;
  onAccept: (id: string) => void;
  onAdjust: (id: string) => void;
  onDismiss: (id: string) => void;
}

export function SuggestionCard({
  suggestion,
  blocks,
  onAccept,
  onAdjust,
  onDismiss,
}: SuggestionCardProps) {
  const { block } = suggestion;
  const context = getSuggestionContext(suggestion, blocks);
  const durationMinutes = Math.max(
    0,
    toMinutes(block.end) - toMinutes(block.start),
  );

  return (
    <li className={styles.card}>
      <p className={styles.contextLine}>{context.contextLine}</p>
      <div className={styles.inner}>
        <div className={styles.badgeRow}>
          <AgentIcon />
          <span className={styles.badge}>Sugerencia opcional</span>
        </div>
        <h3 className={styles.title}>{context.title}</h3>
        <p className={styles.meta}>
          {block.start}–{block.end} · {durationMinutes} min
        </p>
        <p className={styles.reason}>{suggestion.reason}</p>
        <div className={styles.actions}>
          <Button
            variant="soft"
            className={styles.actionButton}
            onClick={() => onAccept(suggestion.id)}
          >
            Aceptar
          </Button>
          <Button
            variant="secondary"
            className={styles.actionButton}
            onClick={() => onAdjust(suggestion.id)}
          >
            Ajustar
          </Button>
          <Button
            variant="secondary"
            className={styles.actionButton}
            onClick={() => onDismiss(suggestion.id)}
          >
            Descartar
          </Button>
        </div>
      </div>
    </li>
  );
}
