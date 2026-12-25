import type { ScheduleAlert } from '../lib/alerts';
import styles from './BlockForm.module.css';
import { Button } from './Button';
import { AlertIcon } from './CalendarIcons';

export interface BlockFormFooterProps {
  warnings: ReadonlyArray<ScheduleAlert>;
  valid: boolean;
  submitLabel: string;
  confirmingDelete: boolean;
  onRequestDelete?: () => void;
  onCancelDelete: () => void;
  onConfirmDelete?: () => void;
  onCancel: () => void;
}

export function BlockFormFooter({
  warnings,
  valid,
  submitLabel,
  confirmingDelete,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
  onCancel,
}: BlockFormFooterProps) {
  return (
    <>
      {warnings.length > 0 ? (
        <ul className={styles.warnings} aria-label="Advertencias">
          {warnings.map((warning) => (
            <li key={warning.id} className={styles.warningItem}>
              <span className={styles.warningIcon}>
                <AlertIcon />
              </span>
              <span>{warning.message}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {confirmingDelete && onConfirmDelete ? (
        <div className={styles.confirmBox}>
          <p className={styles.confirmText}>¿Eliminar esta actividad?</p>
          <div className={styles.actionGroup}>
            <Button variant="tertiary" onClick={onCancelDelete}>
              Cancelar
            </Button>
            <Button variant="secondary" onClick={onConfirmDelete}>
              Confirmar
            </Button>
          </div>
        </div>
      ) : (
        <div
          className={`${styles.actions} ${onRequestDelete ? styles.actionsBetween : ''}`}
        >
          {onRequestDelete ? (
            <Button variant="tertiary" onClick={onRequestDelete}>
              Eliminar
            </Button>
          ) : null}
          <div className={styles.actionGroup}>
            <Button variant="tertiary" onClick={onCancel}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={!valid}>
              {submitLabel}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
