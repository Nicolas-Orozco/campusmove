/**
 * Mocks provisionales tipados con el modelo de vista (`src/types/calendar.ts`).
 * Cuando `pnpm gen:api` genere `src/api/schema.d.ts`, el mapeo vivirá en `src/api/`.
 * Los nombres de campus son públicos; cursos, horarios y tiempos de traslado son ficticios (mock).
 */
export {
  MOCK_BLOCKS,
  MOCK_CAMPUS_LABELS,
  MOCK_SUGGESTIONS,
  MOCK_TRAVEL_MINUTES,
} from './calendar';
