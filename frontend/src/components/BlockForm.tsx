import { type FormEvent, useId, useMemo, useState } from 'react';
import { type BlockFormValues, validateBlock } from '../lib/validateBlock';
import {
  type CalendarBlock,
  type Campus,
  DAYS,
  DAY_LABELS,
  type Day,
  type TravelMatrix,
} from '../types/calendar';
import styles from './BlockForm.module.css';
import { BlockFormFooter } from './BlockFormFooter';
import { BlockTimeCampusFields } from './BlockTimeCampusFields';
import { Tabs } from './Tabs';

const DAY_TABS = DAYS.map((day) => ({ id: day, label: DAY_LABELS[day] }));

export interface BlockFormProps {
  initialValues: BlockFormValues;
  existingBlocks: ReadonlyArray<CalendarBlock>;
  travelMatrix: TravelMatrix;
  editingBlockId?: string;
  submitLabel: string;
  onSubmit: (values: BlockFormValues) => void;
  onCancel: () => void;
  onDelete?: () => void;
}

export function BlockForm({
  initialValues,
  existingBlocks,
  travelMatrix,
  editingBlockId,
  submitLabel,
  onSubmit,
  onCancel,
  onDelete,
}: BlockFormProps) {
  const [title, setTitle] = useState(initialValues.title);
  const [day, setDay] = useState<Day>(initialValues.day);
  const [start, setStart] = useState(initialValues.start);
  const [end, setEnd] = useState(initialValues.end);
  const [campus, setCampus] = useState<Campus | ''>(initialValues.campus ?? '');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const titleId = useId();

  const values: BlockFormValues = useMemo(
    () => ({
      title,
      day,
      start,
      end,
      campus: campus === '' ? undefined : campus,
    }),
    [title, day, start, end, campus],
  );
  const validation = useMemo(
    () => validateBlock(values, existingBlocks, travelMatrix, editingBlockId),
    [values, existingBlocks, travelMatrix, editingBlockId],
  );

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!validation.valid) return;
    onSubmit({ ...values, title: values.title.trim() });
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <div className={styles.field}>
        <label htmlFor={titleId} className={styles.label}>
          Título
        </label>
        <input
          id={titleId}
          type="text"
          className={styles.input}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Ej. Estudio de Cálculo"
          required
        />
        {validation.errors.title ? (
          <p className={styles.error} role="alert">
            {validation.errors.title}
          </p>
        ) : null}
      </div>

      <div className={styles.field}>
        <span className={styles.label}>Día</span>
        <Tabs items={DAY_TABS} value={day} onChange={setDay} ariaLabel="Día" />
      </div>

      <BlockTimeCampusFields
        start={start}
        end={end}
        campus={campus}
        errors={validation.errors}
        onStartChange={setStart}
        onEndChange={setEnd}
        onCampusChange={setCampus}
      />

      <BlockFormFooter
        warnings={validation.warnings}
        valid={validation.valid}
        submitLabel={submitLabel}
        confirmingDelete={confirmingDelete}
        onRequestDelete={onDelete ? () => setConfirmingDelete(true) : undefined}
        onCancelDelete={() => setConfirmingDelete(false)}
        onConfirmDelete={onDelete}
        onCancel={onCancel}
      />
    </form>
  );
}
