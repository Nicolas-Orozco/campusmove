/** Modelo del borrador: curso → secciones → sesiones. `null` significa desconocido. */
import { z } from '@hono/zod-openapi';

export const DAYS = [
  'lunes',
  'martes',
  'miercoles',
  'jueves',
  'viernes',
  'sabado',
  'domingo',
] as const;
export const MODALITIES = ['presencial', 'virtual', 'hibrida'] as const;
export const SESSION_MODALITIES = ['presencial', 'virtual'] as const;
export const SESSION_TYPES = ['teoria', 'practica', 'laboratorio'] as const;

export const LIMITS = {
  courses: 60,
  sectionsPerCourse: 40,
  sessionsPerSection: 14,
  sourcesPerSection: 8,
  text: 200,
} as const;

const shortText = z.string().trim().min(1).max(LIMITS.text).nullable();
const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .nullable()
  .openapi({ example: '08:00' });
const id = z.uuid();

export const sourceSchema = z
  .object({
    source: z
      .string()
      .regex(/^(text|image-\d)$/)
      .openapi({ example: 'image-1' }),
    excerpt: z.string().max(LIMITS.text).nullable(),
  })
  .openapi('Source');

export const sessionSchema = z
  .object({
    id,
    day: z.enum(DAYS).nullable(),
    start: time,
    end: time,
    type: z.enum(SESSION_TYPES).nullable(),
    /** Solo si la fuente la indica para esta sesión; `null` en catálogos anteriores. */
    modality: z.enum(SESSION_MODALITIES).nullable().default(null),
    location: shortText,
    frequency: shortText,
    asynchronous: z.boolean(),
    /** Lo leído en el material cuando no se pudo interpretar. */
    raw: z.object({ day: shortText, start: shortText, end: shortText }).nullable(),
  })
  .openapi('Session');

export const sectionSchema = z
  .object({
    id,
    code: shortText,
    modality: z.enum(MODALITIES).nullable(),
    campus: shortText,
    instructor: shortText,
    vacancies: z.number().int().min(0).max(9999).nullable(),
    sessions: z.array(sessionSchema).max(LIMITS.sessionsPerSection),
    sources: z.array(sourceSchema).max(LIMITS.sourcesPerSection),
  })
  .openapi('Section');

export const courseSchema = z
  .object({
    id,
    code: shortText,
    name: shortText,
    credits: z.number().int().min(0).max(40).nullable(),
    sections: z.array(sectionSchema).max(LIMITS.sectionsPerCourse),
  })
  .openapi('Course');

export const draftSchema = z
  .object({ courses: z.array(courseSchema).max(LIMITS.courses) })
  .openapi('Draft');

export const issueSchema = z
  .object({
    code: z.string(),
    severity: z.enum(['error', 'warning']),
    message: z.string(),
    courseId: z.string().nullable(),
    sectionId: z.string().nullable(),
    sessionId: z.string().nullable(),
  })
  .openapi('Issue');

export type Day = (typeof DAYS)[number];
export type Source = z.infer<typeof sourceSchema>;
export type Session = z.infer<typeof sessionSchema>;
export type Section = z.infer<typeof sectionSchema>;
export type Course = z.infer<typeof courseSchema>;
export type Draft = z.infer<typeof draftSchema>;
export type Issue = z.infer<typeof issueSchema>;
