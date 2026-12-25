import { useId } from 'react';
import type { BlockValidationErrors } from '../lib/validateBlock';
import { CAMPUSES, CAMPUS_LABELS, type Campus } from '../types/calendar';
import styles from './BlockForm.module.css';

export interface BlockTimeCampusFieldsProps {
  start: string;
  end: string;
  campus: Campus | '';
  errors: BlockValidationErrors;
  onStartChange: (value: string) => void;
  onEndChange: (value: string) => void;
  onCampusChange: (value: Campus | '') => void;
}

export function BlockTimeCampusFields({
  start,
  end,
  campus,
  errors,
  onStartChange,
  onEndChange,
  onCampusChange,
}: BlockTimeCampusFieldsProps) {
  const startId = useId();
  const endId = useId();
  const campusId = useId();

  return (
    <>
      <div className={styles.timeRow}>
        <div className={styles.field}>
          <label htmlFor={startId} className={styles.label}>
            Inicio
          </label>
          <input
            id={startId}
            type="time"
            min="07:00"
            max="22:00"
            step="1800"
            className={styles.input}
            value={start}
            onChange={(event) => onStartChange(event.target.value)}
          />
          {errors.start ? (
            <p className={styles.error} role="alert">
              {errors.start}
            </p>
          ) : null}
        </div>
        <div className={styles.field}>
          <label htmlFor={endId} className={styles.label}>
            Fin
          </label>
          <input
            id={endId}
            type="time"
            min="07:00"
            max="22:00"
            step="1800"
            className={styles.input}
            value={end}
            onChange={(event) => onEndChange(event.target.value)}
          />
          {errors.end ? (
            <p className={styles.error} role="alert">
              {errors.end}
            </p>
          ) : null}
        </div>
      </div>

      <div className={styles.field}>
        <label htmlFor={campusId} className={styles.label}>
          Campus (opcional)
        </label>
        <select
          id={campusId}
          className={styles.select}
          value={campus}
          onChange={(event) =>
            onCampusChange(event.target.value as Campus | '')
          }
        >
          <option value="">Sin campus</option>
          {CAMPUSES.map((item) => (
            <option key={item} value={item}>
              {CAMPUS_LABELS[item]}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}
