/**
 * Benchmark con catálogos sintéticos y reproducibles: `pnpm bench [presupuesto]`.
 * Con `BASELINE=/ruta/a/otro/dist/index.js` compara contra esa versión del motor.
 */
import { cpus } from 'node:os';
import { performance } from 'node:perf_hooks';
import { DAYS, generateSchedules, type ScheduleRequest } from '../src/index.js';

/** Generador pseudoaleatorio con semilla (mulberry32). */
function random(seed: number) {
  let state = seed;
  return (max: number) => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * max);
  };
}

function scenario(
  courses: number,
  sections: number,
  seed: number,
  preferences: ScheduleRequest['preferences'],
): ScheduleRequest {
  const pick = random(seed * 100_000 + courses * 1000 + sections);
  const week = DAYS.slice(0, 6);
  const campuses = ['Monterrico', 'San Isidro', 'Villa'];
  const session = (id: string) => {
    const start = (7 + pick(14)) * 60;
    return {
      id,
      day: week[pick(week.length)] ?? 'lunes',
      start,
      end: start + 120,
      asynchronous: false,
      frequency: null,
    };
  };
  return {
    courses: Array.from({ length: courses }, (_, c) => ({
      id: `c${String(c).padStart(2, '0')}`,
      sections: Array.from({ length: sections }, (_, s) => {
        const id = `c${String(c)}-s${String(s)}`;
        return {
          id,
          code: id,
          modality: pick(4) === 0 ? ('virtual' as const) : ('presencial' as const),
          campus: campuses[pick(campuses.length)] ?? null,
          vacancies: null,
          sessions: [session('a'), session('b')],
        };
      }),
    })),
    availability: week.map((day) => ({ day, start: 7 * 60, end: 23 * 60 })),
    commitments: [{ day: 'miercoles', start: 9 * 60, end: 13 * 60, place: 'Trabajo' }],
    travelTimes: [
      { from: 'Monterrico', to: 'San Isidro', minutes: 40 },
      { from: 'Monterrico', to: 'Villa', minutes: 60 },
      { from: 'San Isidro', to: 'Villa', minutes: 50 },
      { from: 'Trabajo', to: 'Monterrico', minutes: 45 },
      { from: 'Casa', to: 'Monterrico', minutes: 30 },
    ],
    homePlace: 'Casa',
    preferences: preferences ?? [],
    maxNodes: budget,
  };
}

const budget = Number(process.argv[2] ?? 50_000);
const SEEDS = [1, 2, 3, 4, 5];
const flexible = { required: false } as const;

const PROFILES: Record<string, ScheduleRequest['preferences']> = {
  mixto: [
    { type: 'shift', shift: 'morning', weight: 3, ...flexible },
    { type: 'travel', weight: 2, ...flexible },
    { type: 'distribution', mode: 'concentrate', weight: 2, ...flexible },
    { type: 'freeTime', minMinutes: 90, weight: 1, ...flexible },
    { type: 'balance', weight: 1, ...flexible },
  ],
  'turno+concentrar': [
    { type: 'shift', shift: 'morning', weight: 3, ...flexible },
    { type: 'distribution', mode: 'concentrate', weight: 2, ...flexible },
    { type: 'travel', weight: 1, ...flexible },
  ],
};

const SIZES = [
  [4, 5],
  [5, 8],
  [6, 8],
  [6, 15],
  [7, 20],
  [8, 30],
  [10, 30],
  [12, 40],
] as const;

type Engine = typeof generateSchedules;
const baselinePath = process.env['BASELINE'];
const baseline = baselinePath
  ? ((await import(baselinePath)) as { generateSchedules: Engine }).generateSchedules
  : undefined;

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const average = (values: number[]) =>
  values.reduce((total, value) => total + value, 0) / Math.max(1, values.length);

/** Cinco catálogos por tamaño: tiempo mediano, casos completos y puntuaciones medias. */
function measure(engine: Engine, requests: ScheduleRequest[]) {
  const times: number[] = [];
  const results = requests.map((request) => {
    const start = performance.now();
    const result = engine(request);
    times.push(performance.now() - start);
    return result;
  });
  const scores = results.map((r) => r.alternatives.map((a) => a.score));
  return [
    median(times).toFixed(0),
    Math.max(...times).toFixed(0),
    `${String(results.filter((r) => r.exhaustive).length)}/${String(results.length)}`,
    average(scores.map((s) => s[0] ?? 0)).toFixed(2),
    average(scores.map(average)).toFixed(2),
  ];
}

console.log(`Node ${process.version} · ${cpus()[0]?.model ?? '?'} · presupuesto ${String(budget)}`);
const columns = ['mediana ms', 'máx. ms', 'completas', 'mejor', 'media top 5'];
const versions = baseline ? ['antes', 'ahora'] : ['ahora'];
for (const [profile, preferences] of Object.entries(PROFILES)) {
  console.log(`\n### ${profile}\n`);
  const header = versions.flatMap((v) => columns.map((c) => `${v}: ${c}`));
  console.log(`| Cursos × secciones | ${header.join(' | ')} |`);
  console.log(`| --- |${' --- |'.repeat(header.length)}`);
  for (const [courses, sections] of SIZES) {
    const requests = SEEDS.map((seed) => scenario(courses, sections, seed, preferences));
    const cells = [
      ...(baseline ? measure(baseline, requests) : []),
      ...measure(generateSchedules, requests),
    ];
    console.log(`| ${String(courses)} × ${String(sections)} | ${cells.join(' | ')} |`);
  }
}
