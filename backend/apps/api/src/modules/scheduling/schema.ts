/** Contrato HTTP del motor: horas como `HH:MM`; el motor trabaja en minutos. */
import { z } from '@hono/zod-openapi';
import { DAYS, MODALITIES, sectionSchema } from '../enrollment-import/domain.js';

export const SCHEDULE_LIMITS = {
  courses: 12,
  intervals: 50,
  travelTimes: 100,
  requestBytes: 64 * 1024,
} as const;

export const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .openapi({ example: '08:00' });
export const place = z.string().trim().min(1).max(200);
const modality = z.enum(MODALITIES);
const day = z.enum(DAYS);

export const interval = z
  .strictObject({ day, start: time, end: time })
  .refine((value) => value.start < value.end, 'El inicio debe ser anterior al fin.')
  .openapi('Interval');
const intervals = z.array(interval).max(SCHEDULE_LIMITS.intervals);

export const commitment = z
  .strictObject({ day, start: time, end: time, place: place.optional() })
  .refine((value) => value.start < value.end, 'El inicio debe ser anterior al fin.')
  .openapi('Commitment');

const minutes = (max: number) => z.number().int().min(0).max(max);
const strength = {
  required: z.boolean().default(false),
  weight: z.number().int().min(1).max(10).default(1),
};

export const preference = z
  .discriminatedUnion('type', [
    z.strictObject({
      type: z.literal('shift'),
      shift: z.enum(['morning', 'afternoon', 'evening']),
      ...strength,
    }),
    z.strictObject({ type: z.literal('modality'), modality, ...strength }),
    z.strictObject({
      type: z.literal('travel'),
      maxCampusDays: minutes(7).optional(),
      ...strength,
    }),
    z.strictObject({
      type: z.literal('distribution'),
      mode: z.enum(['concentrate', 'spread']),
      maxDays: minutes(7).optional(),
      minDays: minutes(7).optional(),
      ...strength,
    }),
    z.strictObject({
      type: z.literal('freeTime'),
      minMinutes: z.number().int().min(1).max(1440),
      minWeeklyMinutes: minutes(7 * 1440).optional(),
      ...strength,
    }),
    z.strictObject({
      type: z.literal('balance'),
      maxDailyMinutes: minutes(1440).optional(),
      ...strength,
    }),
  ])
  .openapi('Preference');

export const courseChoice = z.strictObject({
  courseId: z.uuid(),
  modalities: z.array(modality).min(1).max(MODALITIES.length).optional(),
});

export const travelTime = z.strictObject({ from: place, to: place, minutes: minutes(1440) });

export const scheduleRequestSchema = z
  .strictObject({
    catalogId: z.uuid(),
    courses: z.array(courseChoice).min(1).max(SCHEDULE_LIMITS.courses),
    availability: intervals.min(1),
    commitments: z.array(commitment).max(SCHEDULE_LIMITS.intervals).default([]),
    protectedBlocks: intervals.default([]),
    travelTimes: z.array(travelTime).max(SCHEDULE_LIMITS.travelTimes).default([]),
    homePlace: place.optional(),
    remotePlace: place.optional(),
    preferences: z.array(preference).max(6).default([]),
    maxResults: z.number().int().min(1).max(5).default(5),
  })
  .openapi('ScheduleRequest');

const count = z.number().int().min(0);
const slot = z.object({ day, start: z.string(), end: z.string(), minutes: count });

const alternative = z.object({
  rank: z.number().int().min(1),
  score: z.number().min(0).max(100),
  breakdown: z.array(
    z.object({
      type: z.enum(['shift', 'modality', 'travel', 'distribution', 'freeTime', 'balance']),
      weight: z.number().int(),
      satisfaction: z.number().min(0).max(1),
      points: z.number(),
    }),
  ),
  sections: z.array(
    z.object({
      courseId: z.uuid(),
      courseCode: z.string().nullable(),
      courseName: z.string().nullable(),
      section: sectionSchema.omit({ sources: true }),
      equivalentSections: z.array(
        z.object({ id: z.uuid(), code: z.string().nullable(), instructor: z.string().nullable() }),
      ),
    }),
  ),
  freeSlots: z.array(slot),
  travelVerified: z.boolean(),
  warnings: z.array(
    z.object({
      code: z.enum([
        'unknown_travel',
        'unknown_place',
        'special_frequency',
        'hybrid_assumed_onsite',
      ]),
      message: z.string(),
      sectionId: z.uuid().optional(),
      places: z.array(z.string()).optional(),
    }),
  ),
});

export const scheduleResponseSchema = z
  .object({
    timezone: z.literal('America/Lima'),
    outcome: z.enum(['found', 'infeasible', 'none_in_budget']),
    exhaustive: z.boolean(),
    message: z.string(),
    search: z.object({
      nodesExplored: count,
      branchesPruned: count,
      boundPruned: count,
      combinationsEvaluated: count,
      feasibleCombinations: count,
      maxNodes: count,
    }),
    alternatives: z.array(alternative),
    excludedSections: z.array(
      z.object({
        courseId: z.uuid(),
        sectionId: z.uuid(),
        reasons: z.array(
          z.enum([
            'missing_schedule',
            'no_vacancies',
            'modality',
            'shift',
            'outside_availability',
            'internal_overlap',
            'commitment_overlap',
            'protected_block',
            'travel',
            'limit',
          ]),
        ),
      }),
    ),
    diagnosis: z.object({
      coursesWithoutOptions: z.array(z.uuid()),
      incompatibleCoursePairs: z.array(z.array(z.uuid()).length(2)),
    }),
  })
  .openapi('ScheduleResponse');

export type ScheduleInput = z.infer<typeof scheduleRequestSchema>;
export type ScheduleResponse = z.infer<typeof scheduleResponseSchema>;
