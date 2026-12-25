import type { Extraction } from '../../src/modules/enrollment-import/extraction-schema.js';

type Course = Extraction['courses'][number];
type Section = Course['sections'][number];
type Session = Section['sessions'][number];

export const session = (patch: Partial<Session> = {}): Session => ({
  day: 'Lunes',
  start: '08:00',
  end: '10:00',
  type: 'Teoría',
  location: null,
  modality: null,
  frequency: null,
  asynchronous: false,
  ...patch,
});

export const section = (patch: Partial<Section> = {}): Section => ({
  code: 'A1',
  modality: 'Presencial',
  campus: 'Monterrico',
  instructor: null,
  vacancies: null,
  sources: [{ source: 'text', excerpt: 'ZZ101 A1' }],
  sessions: [session()],
  ...patch,
});

export const course = (patch: Partial<Course> = {}): Course => ({
  code: 'ZZ101',
  name: 'Algoritmos Imaginarios',
  credits: '4',
  sections: [section()],
  ...patch,
});

/** Una sección con teoría y laboratorio, ambas obligatorias. */
export const sampleExtraction = (): Extraction => ({
  courses: [
    course({
      sections: [
        section({
          sessions: [
            session(),
            session({ day: 'Jueves', start: '14:00', end: '16:00', type: 'Laboratorio' }),
          ],
        }),
      ],
    }),
  ],
});
