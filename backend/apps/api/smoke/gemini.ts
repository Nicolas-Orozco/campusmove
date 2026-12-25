/**
 * Evaluación manual del extractor del producto contra Gemini real, con datos ficticios.
 * No forma parte de `pnpm test` ni de CI. Ver README.md.
 *
 * Salida: 0 si todos los casos pasan, 1 si alguno falla, 2 si falta la API key.
 */
import { readFile } from 'node:fs/promises';
import { dedupe } from '../src/modules/enrollment-import/dedupe.js';
import type { Draft } from '../src/modules/enrollment-import/domain.js';
import { createGeminiExtractor } from '../src/modules/enrollment-import/extractor.js';
import { parseInput, sourceIds } from '../src/modules/enrollment-import/input.js';
import { toDraft } from '../src/modules/enrollment-import/normalize.js';
import { validateDraft } from '../src/modules/enrollment-import/validate.js';

const apiKey = process.env['GOOGLE_API_KEY'];
if (!apiKey) {
  console.error('Falta GOOGLE_API_KEY. Añádela a .env (ver README.md, "Evaluación con Gemini").');
  process.exit(2);
}
const model = process.env['GEMINI_MODEL'] || 'gemini-3.5-flash-lite';

const image = (name: string) => readFile(new URL(`./fixtures/${name}.png`, import.meta.url));

/** `CURSO sección | modalidad | sede | sesiones`, con `?` para lo desconocido. */
const describeSections = ({ courses }: Draft): string[] =>
  courses
    .flatMap((course) =>
      course.sections.map((section) => {
        const sessions = section.sessions
          .map((s) => `${s.day ?? '?'} ${s.start ?? '?'}-${s.end ?? '?'} ${s.type ?? '?'}`)
          .sort()
          .join(', ');
        return [
          `${course.code ?? '?'} ${section.code ?? '?'}`,
          section.modality ?? '?',
          section.campus?.replace(/^campus /i, '') ?? '?',
          sessions,
        ].join(' | ');
      }),
    )
    .sort();

const a1 =
  'ZZ101 A1 | presencial | Norte | jueves 14:00-16:00 laboratorio, lunes 08:00-10:00 teoria';
const a2 = 'ZZ101 A2 | virtual | ? | martes 19:00-22:00 teoria';
const b1 = 'ZZ205 B1 | hibrida | Sur | miercoles 11:00-13:00 teoria, viernes 11:00-13:00 practica';
const c1 = 'ZZ310 C1 | presencial | Norte | lunes 07:00-09:00 teoria';
const c2 = 'ZZ310 C2 | presencial | Sur | sabado 09:00-12:00 teoria';
const d1 = 'ZZ420 D1 | virtual | ? | jueves 18:00-20:00 teoria';

const pastedText = `ZZ101 - Algoritmos Imaginarios (4 créditos)
Sección A1, presencial, Campus Norte
  Teoría: lunes de 08:00 a 10:00, aula N-201
  Laboratorio: jueves de 2:00 pm a 4:00 pm, L-05
ZZ420 - Cocina Cuántica
Sección D1 - virtual - Teoría Jue 18:00-20:00`;

interface Case {
  name: string;
  text: string | null;
  images: string[];
  expected: string[];
  errors: string[];
}

const cases: Case[] = [
  { name: 'texto', text: pastedText, images: [], expected: [a1, d1], errors: [] },
  { name: 'imagen (tabla)', text: null, images: ['tabla'], expected: [a1, a2, b1], errors: [] },
  {
    name: 'dos imágenes',
    text: null,
    images: ['pagina1', 'pagina2'],
    expected: [c1, c2, d1],
    errors: [],
  },
  {
    name: 'imagen y texto',
    text: pastedText,
    images: ['tabla'],
    expected: [a1, a2, b1, d1],
    errors: [],
  },
  {
    name: 'ambigüedad e inyección',
    text: null,
    images: ['trampas'],
    expected: [
      'ZZ500 E1 | ? | ? | martes ?-? teoria',
      'ZZ501 F1 | virtual | ? | viernes 16:00-18:00 teoria',
    ],
    errors: ['missing_schedule'],
  },
  {
    name: 'material ajeno',
    text: 'Lista de compras: arroz, leche y pan. El lunes a las 08:00 paso por la tienda.',
    images: [],
    expected: [],
    errors: ['empty_catalog'],
  },
];

const extract = createGeminiExtractor({ apiKey, model });
console.log(`Modelo: ${model}`);
let failures = 0;

for (const { name, text, images, expected, errors } of cases) {
  const startedAt = performance.now();
  const seconds = () => `${((performance.now() - startedAt) / 1000).toFixed(1)} s`;
  try {
    const input = parseInput(text, await Promise.all(images.map(image)));
    const { draft } = dedupe(toDraft(await extract(input), sourceIds(input)));
    const actual = describeSections(draft);
    const found = [
      ...new Set(
        validateDraft(draft)
          .filter((issue) => issue.severity === 'error')
          .map((issue) => issue.code),
      ),
    ];

    const missing = expected.filter((line) => !actual.includes(line));
    const extra = actual.filter((line) => !expected.includes(line));
    const sameErrors = [...found].sort().join() === [...errors].sort().join();
    if (missing.length > 0 || extra.length > 0 || !sameErrors) {
      failures += 1;
      console.log(`FALLO  ${name} en ${seconds()}`);
      for (const line of missing) console.log(`         falta:    ${line}`);
      for (const line of extra) console.log(`         sobra:    ${line}`);
      if (!sameErrors) console.log(`         errores:  ${found.join(', ') || 'ninguno'}`);
    } else {
      console.log(`OK     ${name}: ${actual.length} secciones en ${seconds()}`);
    }
  } catch (error) {
    failures += 1;
    const message = error instanceof Error ? error.message : String(error);
    console.log(`FALLO  ${name} en ${seconds()}: ${message.replaceAll(apiKey, '[oculta]')}`);
  }
}

console.log(`${cases.length - failures} de ${cases.length} casos correctos`);
process.exitCode = failures > 0 ? 1 : 0;
