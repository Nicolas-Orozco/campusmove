import type { BlockFormValues } from '../lib/validateBlock';
import type {
  CalendarBlock,
  Suggestion,
  TravelMatrix,
} from '../types/calendar';
import { BlockForm } from './BlockForm';
import { Dialog } from './Dialog';
import { FixedBlockDetails } from './FixedBlockDetails';

export type ScheduleDialogState =
  | null
  | { mode: 'create' }
  | { mode: 'edit'; block: CalendarBlock }
  | { mode: 'view-fixed'; block: CalendarBlock }
  | { mode: 'modify-suggestion'; suggestion: Suggestion };

export interface ScheduleDialogProps {
  state: ScheduleDialogState;
  blocks: ReadonlyArray<CalendarBlock>;
  travelMatrix: TravelMatrix;
  onClose: () => void;
  onSaveCreate: (values: BlockFormValues) => void;
  onSaveEdit: (block: CalendarBlock, values: BlockFormValues) => void;
  onDelete: (blockId: string) => void;
  onSaveSuggestion: (suggestion: Suggestion, values: BlockFormValues) => void;
}

const DEFAULT_VALUES: BlockFormValues = {
  title: '',
  day: 'LU',
  start: '12:00',
  end: '13:00',
  campus: undefined,
};

export function ScheduleDialog({
  state,
  blocks,
  travelMatrix,
  onClose,
  onSaveCreate,
  onSaveEdit,
  onDelete,
  onSaveSuggestion,
}: ScheduleDialogProps) {
  const title = !state
    ? ''
    : state.mode === 'create'
      ? 'Agregar actividad'
      : state.mode === 'edit'
        ? 'Editar actividad'
        : state.mode === 'view-fixed'
          ? state.block.title
          : 'Ajustar sugerencia';

  return (
    <Dialog open={state !== null} onClose={onClose} title={title}>
      {state?.mode === 'create' ? (
        <BlockForm
          key="create"
          initialValues={DEFAULT_VALUES}
          existingBlocks={blocks}
          travelMatrix={travelMatrix}
          submitLabel="Agregar"
          onSubmit={onSaveCreate}
          onCancel={onClose}
        />
      ) : state?.mode === 'edit' ? (
        <BlockForm
          key={state.block.id}
          initialValues={{
            title: state.block.title,
            day: state.block.day,
            start: state.block.start,
            end: state.block.end,
            campus: state.block.campus,
          }}
          existingBlocks={blocks}
          travelMatrix={travelMatrix}
          editingBlockId={state.block.id}
          submitLabel="Guardar"
          onSubmit={(values) => onSaveEdit(state.block, values)}
          onDelete={() => onDelete(state.block.id)}
          onCancel={onClose}
        />
      ) : state?.mode === 'view-fixed' ? (
        <FixedBlockDetails block={state.block} onClose={onClose} />
      ) : state?.mode === 'modify-suggestion' ? (
        <BlockForm
          key={state.suggestion.id}
          initialValues={{
            title: state.suggestion.block.title,
            day: state.suggestion.block.day,
            start: state.suggestion.block.start,
            end: state.suggestion.block.end,
            campus: state.suggestion.block.campus,
          }}
          existingBlocks={blocks}
          travelMatrix={travelMatrix}
          submitLabel="Agendar"
          onSubmit={(values) => onSaveSuggestion(state.suggestion, values)}
          onCancel={onClose}
        />
      ) : null}
    </Dialog>
  );
}
