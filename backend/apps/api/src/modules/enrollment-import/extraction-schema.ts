/**
 * Lo que se le pide a Gemini: transcripción literal. Sin formatos ni reglas, que se aplican
 * después de forma determinista.
 */
import { z } from 'zod';
import { LIMITS } from './domain.js';

const read = z.string().nullable();

export const extractionSchema = z.object({
  courses: z.array(
    z.object({
      code: read.describe('Código del curso, solo si aparece'),
      name: read,
      credits: read,
      sections: z.array(
        z.object({
          code: read.describe('Código o nombre de la sección o NRC'),
          modality: read,
          campus: read.describe('Sede o campus'),
          instructor: read,
          vacancies: read,
          sources: z.array(
            z.object({
              source: z.string().describe('Etiqueta de la fuente: text, image-1, image-2…'),
              excerpt: read.describe('Fragmento breve y literal donde aparece la sección'),
            }),
          ),
          sessions: z.array(
            z.object({
              day: read,
              start: read.describe('Hora de inicio tal como está escrita'),
              end: read.describe('Hora de fin tal como está escrita'),
              type: read.describe('Teoría, práctica o laboratorio, solo si se indica'),
              location: read.describe('Aula o ambiente'),
              modality: read.describe('Presencial o virtual, solo si se indica para esta sesión'),
              frequency: read,
              asynchronous: z.boolean().describe('true solo si se indica que es asíncrona'),
            }),
          ),
        }),
      ),
    }),
  ),
});

export type Extraction = z.infer<typeof extractionSchema>;

/** Cotas sobre la respuesta: una salida desmesurada se rechaza. */
export function isWithinLimits({ courses }: Extraction): boolean {
  return (
    courses.length <= LIMITS.courses &&
    courses.every(
      (course) =>
        course.sections.length <= LIMITS.sectionsPerCourse &&
        course.sections.every((section) => section.sessions.length <= LIMITS.sessionsPerSection),
    )
  );
}
