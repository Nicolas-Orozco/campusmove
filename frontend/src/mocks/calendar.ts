import type {
  CalendarBlock,
  Campus,
  Suggestion,
  TravelMatrix,
} from '../types/calendar';

/**
 * MOCK DATA ONLY — Datos ficticios pero creíbles para desarrollo y demo.
 * NO representan horarios, códigos de curso ni tiempos de traslado reales de la UPC.
 */

export const MOCK_CAMPUS_LABELS: Record<Campus, string> = {
  norte: 'Campus Norte (mock)',
  centro: 'Campus Centro (mock)',
  sur: 'Campus Sur (mock)',
  remoto: 'Remoto',
};

/**
 * Matriz mock de minutos estimados de traslado entre sedes ficticias.
 */
export const MOCK_TRAVEL_MINUTES: TravelMatrix = {
  norte: { norte: 0, centro: 35, sur: 50, remoto: 0 },
  centro: { norte: 35, centro: 0, sur: 25, remoto: 0 },
  sur: { norte: 50, centro: 25, sur: 0, remoto: 0 },
  remoto: { norte: 0, centro: 0, sur: 0, remoto: 0 },
};

/**
 * 5 cursos ficticios con 2–3 sesiones semanales + 2 bloques flexibles.
 */
export const MOCK_BLOCKS: ReadonlyArray<CalendarBlock> = [
  // Cálculo II (3 sesiones)
  {
    id: 'blk-mat-lu',
    kind: 'fixed',
    title: 'Cálculo II',
    courseCode: 'MAT-201',
    tag: 1,
    day: 'LU',
    start: '08:00',
    end: '10:00',
    campus: 'norte',
    origin: 'import',
  },
  {
    id: 'blk-mat-mi',
    kind: 'fixed',
    title: 'Cálculo II',
    courseCode: 'MAT-201',
    tag: 1,
    day: 'MI',
    start: '08:00',
    end: '10:00',
    campus: 'norte',
    origin: 'import',
  },
  {
    id: 'blk-mat-vi',
    kind: 'fixed',
    title: 'Cálculo II',
    courseCode: 'MAT-201',
    tag: 1,
    day: 'VI',
    start: '10:00',
    end: '12:00',
    campus: 'centro',
    origin: 'import',
  },

  // Estructuras de datos (2 sesiones)
  {
    id: 'blk-inf-lu',
    kind: 'fixed',
    title: 'Estructuras de datos',
    courseCode: 'INF-104',
    tag: 2,
    day: 'LU',
    start: '11:00',
    end: '13:00',
    campus: 'centro',
    origin: 'import',
  },
  {
    id: 'blk-inf-ju',
    kind: 'fixed',
    title: 'Estructuras de datos',
    courseCode: 'INF-104',
    tag: 2,
    day: 'JU',
    start: '09:00',
    end: '11:00',
    campus: 'centro',
    origin: 'import',
  },

  // Física I (3 sesiones)
  {
    id: 'blk-fis-ma',
    kind: 'fixed',
    title: 'Física I',
    courseCode: 'FIS-102',
    tag: 3,
    day: 'MA',
    start: '09:00',
    end: '11:00',
    campus: 'norte',
    origin: 'import',
  },
  {
    id: 'blk-fis-ju',
    kind: 'fixed',
    title: 'Física I',
    courseCode: 'FIS-102',
    tag: 3,
    day: 'JU',
    start: '14:00',
    end: '16:00',
    campus: 'sur',
    origin: 'import',
  },
  {
    id: 'blk-fis-sa',
    kind: 'fixed',
    title: 'Física I',
    courseCode: 'FIS-102',
    tag: 3,
    day: 'SA',
    start: '09:00',
    end: '11:00',
    campus: 'norte',
    origin: 'import',
  },

  // Comunicación académica (2 sesiones)
  // Nota mock: MA 11:00 norte → 11:30 sur tiene 30 min frente a 50 min de traslado estimado.
  {
    id: 'blk-com-ma',
    kind: 'fixed',
    title: 'Comunicación académica',
    courseCode: 'COM-110',
    tag: 4,
    day: 'MA',
    start: '11:30',
    end: '13:00',
    campus: 'sur',
    origin: 'import',
  },
  {
    id: 'blk-com-vi',
    kind: 'fixed',
    title: 'Comunicación académica',
    courseCode: 'COM-110',
    tag: 4,
    day: 'VI',
    start: '14:00',
    end: '15:30',
    campus: 'remoto',
    origin: 'import',
  },

  // Estadística aplicada (2 sesiones)
  {
    id: 'blk-est-mi',
    kind: 'fixed',
    title: 'Estadística aplicada',
    courseCode: 'EST-203',
    tag: 5,
    day: 'MI',
    start: '14:00',
    end: '16:00',
    campus: 'centro',
    origin: 'import',
  },
  {
    id: 'blk-est-ju',
    kind: 'fixed',
    title: 'Estadística aplicada',
    courseCode: 'EST-203',
    tag: 5,
    day: 'JU',
    start: '11:30',
    end: '13:00',
    campus: 'centro',
    origin: 'import',
  },

  // 2 bloques flexibles
  {
    id: 'blk-flex-gym',
    kind: 'flexible',
    title: 'Gimnasio',
    tag: 6,
    day: 'LU',
    start: '18:00',
    end: '19:30',
    campus: 'centro',
    origin: 'manual',
  },
  {
    id: 'blk-flex-study',
    kind: 'flexible',
    title: 'Estudio personal',
    tag: 1,
    day: 'MI',
    start: '16:30',
    end: '18:00',
    campus: 'remoto',
    origin: 'manual',
  },
];

export const MOCK_SUGGESTIONS: ReadonlyArray<Suggestion> = [
  {
    id: 'sug-1',
    block: {
      id: 'blk-sug-1',
      kind: 'flexible',
      title: 'Repaso de Cálculo II',
      courseCode: 'MAT-201',
      tag: 1,
      day: 'JU',
      start: '16:30',
      end: '17:30',
      campus: 'remoto',
      origin: 'agent',
    },
    reason:
      'Tienes 6 h libres después de Física I y puedes repasar sin tiempo de traslado.',
    status: 'pending',
  },
  {
    id: 'sug-2',
    block: {
      id: 'blk-sug-2',
      kind: 'flexible',
      title: 'Práctica de Estructuras',
      courseCode: 'INF-104',
      tag: 2,
      day: 'VI',
      start: '16:00',
      end: '17:30',
      campus: 'remoto',
      origin: 'agent',
    },
    reason:
      'Encaja tras Comunicación académica para avanzar ejercicios con la mente fresca.',
    status: 'pending',
  },
];
