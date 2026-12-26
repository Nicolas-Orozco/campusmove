import {
  CAMPUS_LABELS,
  type CalendarBlock,
  type Suggestion,
  type TravelMatrix,
} from '../types/calendar';

/**
 * Los nombres de campus (Monterrico, San Isidro, San Miguel, Villa, Virtual) son públicos.
 * Los cursos, horarios, sugerencias y los minutos de traslado son ficticios (mock)
 * y NO representan datos reales de la UPC.
 */

export const MOCK_CAMPUS_LABELS = CAMPUS_LABELS;

/**
 * Matriz mock: minutos de traslado ficticios entre campus (no datos reales).
 */
export const MOCK_TRAVEL_MINUTES: TravelMatrix = {
  monterrico: {
    monterrico: 0,
    'san-isidro': 35,
    'san-miguel': 45,
    villa: 50,
    virtual: 0,
  },
  'san-isidro': {
    monterrico: 35,
    'san-isidro': 0,
    'san-miguel': 30,
    villa: 45,
    virtual: 0,
  },
  'san-miguel': {
    monterrico: 45,
    'san-isidro': 30,
    'san-miguel': 0,
    villa: 55,
    virtual: 0,
  },
  villa: {
    monterrico: 50,
    'san-isidro': 45,
    'san-miguel': 55,
    villa: 0,
    virtual: 0,
  },
  virtual: {
    monterrico: 0,
    'san-isidro': 0,
    'san-miguel': 0,
    villa: 0,
    virtual: 0,
  },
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
    campus: 'monterrico',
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
    campus: 'monterrico',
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
    campus: 'san-isidro',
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
    campus: 'san-isidro',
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
    campus: 'san-miguel',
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
    campus: 'monterrico',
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
    campus: 'villa',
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
    campus: 'monterrico',
    origin: 'import',
  },

  // Comunicación académica (2 sesiones)
  // Traslado mock intencional: MA 11:00 Monterrico → 11:30 Villa (30 min libres, 50 de traslado).
  {
    id: 'blk-com-ma',
    kind: 'fixed',
    title: 'Comunicación académica',
    courseCode: 'COM-110',
    tag: 4,
    day: 'MA',
    start: '11:30',
    end: '13:00',
    campus: 'villa',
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
    campus: 'virtual',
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
    campus: 'san-isidro',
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
    campus: 'san-miguel',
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
    campus: 'san-isidro',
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
    campus: 'virtual',
    origin: 'manual',
  },
];

export const MOCK_SUGGESTIONS: ReadonlyArray<Suggestion> = [
  {
    id: 'sug-1',
    block: {
      id: 'blk-sug-1',
      kind: 'flexible',
      title: 'Repaso de Física I',
      courseCode: 'FIS-102',
      tag: 3,
      day: 'JU',
      start: '16:30',
      end: '17:30',
      campus: undefined,
      origin: 'agent',
    },
    reason:
      'Si decides quedarte en el campus, podrías repasar los ejercicios vistos hoy antes de salir.',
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
      end: '17:00',
      campus: undefined,
      origin: 'agent',
    },
    reason:
      'Si te queda energía al terminar la clase, podrías avanzar un par de ejercicios pendientes.',
    status: 'pending',
  },
];
