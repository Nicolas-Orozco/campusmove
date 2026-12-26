/**
 * Datos de demostración. Cursos, horarios, docentes, traslados, trabajo y pendientes son
 * INVENTADOS; solo los nombres de sede y distrito son de lugares reales.
 */
import type { Extraction } from '../src/modules/enrollment-import/extraction-schema.js';
import type { Plan } from '../src/modules/agent/plan.js';

type Session = Extraction['courses'][number]['sections'][number]['sessions'][number];

const session = (
  day: string,
  start: string,
  end: string,
  type = 'Teoría',
  modality: string | null = null,
): Session => ({
  day,
  start,
  end,
  type,
  modality,
  location: null,
  frequency: null,
  asynchronous: false,
});

function course(
  code: string,
  name: string,
  credits: string,
  sections: [code: string, modality: string, campus: string | null, sessions: Session[]][],
): Extraction['courses'][number] {
  return {
    code,
    name,
    credits,
    sections: sections.map(([section, modality, campus, sessions]) => ({
      code: section,
      modality,
      campus,
      instructor: null,
      vacancies: null,
      sources: [{ source: 'text', excerpt: `${code} ${section}` }],
      sessions,
    })),
  };
}

export const extraction: Extraction = {
  courses: [
    course('DM101', 'Cálculo Aplicado', '4', [
      [
        'A1',
        'Presencial',
        'Monterrico',
        [session('Lunes', '07:00', '09:00'), session('Miércoles', '07:00', '09:00')],
      ],
      ['B2', 'Presencial', 'San Isidro', [session('Martes', '19:00', '22:00')]],
      ['V3', 'Virtual', null, [session('Jueves', '07:00', '10:00')]],
    ]),
    course('DM205', 'Algoritmos y Estructuras', '5', [
      [
        'A1',
        'Presencial',
        'Monterrico',
        [session('Lunes', '09:00', '11:00'), session('Viernes', '09:00', '11:00', 'Laboratorio')],
      ],
      [
        'H2',
        'Híbrida',
        'San Miguel',
        [
          session('Miércoles', '19:00', '21:00', 'Teoría', 'Presencial'),
          session('Sábado', '08:00', '10:00', 'Laboratorio', 'Virtual'),
        ],
      ],
    ]),
    course('DM310', 'Bases de Datos', '4', [
      [
        'V1',
        'Virtual',
        null,
        [session('Martes', '07:00', '09:00'), session('Jueves', '17:00', '19:00', 'Práctica')],
      ],
      ['B1', 'Presencial', 'Villa', [session('Viernes', '14:00', '17:00')]],
    ]),
    course('DM150', 'Comunicación Profesional', '3', [
      ['C1', 'Presencial', 'San Isidro', [session('Miércoles', '11:00', '13:00')]],
      ['V2', 'Virtual', null, [session('Sábado', '10:00', '12:00')]],
    ]),
    course('DM220', 'Estadística', '4', [
      [
        'A1',
        'Presencial',
        'Monterrico',
        [session('Martes', '09:00', '11:00'), session('Jueves', '11:00', '13:00')],
      ],
      ['V2', 'Virtual', null, [session('Lunes', '19:00', '22:00')]],
    ]),
  ],
};

/** El material que un estudiante pegaría: la misma oferta, en texto. */
export function renderMaterial({ courses }: Extraction): string {
  const lines = ['Oferta de matrícula de pregrado (datos ficticios)', ''];
  for (const c of courses) {
    lines.push(`Curso ${c.code ?? ''} - ${c.name ?? ''} (${c.credits ?? ''} créditos)`);
    for (const s of c.sections) {
      lines.push(
        `  Sección ${s.code ?? ''} | ${s.modality ?? ''}${s.campus ? ` | Sede: ${s.campus}` : ''}`,
      );
      for (const x of s.sessions) {
        const mode = x.modality ? ` (${x.modality})` : '';
        lines.push(`    ${x.day ?? ''} ${x.start ?? ''}-${x.end ?? ''} ${x.type ?? ''}${mode}`);
      }
    }
    lines.push('');
  }
  return lines.join('\n');
}

const PLACES = ['Casa', 'Monterrico', 'San Isidro', 'San Miguel', 'Villa', 'Miraflores'];
/** Minutos inventados entre cada par, en el orden de `PLACES`. */
const MINUTES = [
  [0, 45, 30, 35, 50, 20],
  [45, 0, 35, 55, 40, 40],
  [30, 35, 0, 30, 55, 15],
  [35, 55, 30, 0, 65, 30],
  [50, 40, 55, 65, 0, 45],
  [20, 40, 15, 30, 45, 0],
];

const travelTimes = PLACES.flatMap((from, i) =>
  PLACES.flatMap((to, j) => (i === j ? [] : [{ from, to, minutes: MINUTES[i]?.[j] ?? 0 }])),
);

const week = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'] as const;

/** Preferencias y restricciones que la demo declara por el estudiante. */
export const plan: Omit<Plan, 'courses'> = {
  availability: [
    ...week.map((day) => ({ day, start: '07:00', end: '22:00' })),
    { day: 'domingo', start: '08:00', end: '20:00' },
  ],
  commitments: (['lunes', 'miercoles', 'viernes'] as const).map((day) => ({
    day,
    start: '14:00',
    end: '18:00',
    place: 'Miraflores',
  })),
  protectedBlocks: week.map((day) => ({ day, start: '13:00', end: '14:00' })),
  travelTimes,
  homePlace: 'Casa',
  remotePlace: 'Casa',
  preferences: [
    { type: 'shift', shift: 'morning', required: false, weight: 5 },
    { type: 'travel', maxCampusDays: 3, required: false, weight: 8 },
    { type: 'balance', maxDailyMinutes: 480, required: false, weight: 3 },
  ],
};

export const tasks = [
  { title: 'Informe de Bases de Datos', priority: 'high', estimatedMinutes: 90, dueInDays: 5 },
  { title: 'Práctica de Estadística', priority: 'medium', estimatedMinutes: 120, dueInDays: 12 },
] as const;

export const DEMO_USER = {
  name: 'Estudiante Demo',
  email: 'demo@example.com',
  password: 'demo-campusmove-2026',
};
