/**
 * Contexto que el estudiante declara sobre sí mismo. Todo es opcional: un campo ausente significa
 * «no declarado». Sin texto libre: solo horarios, lugares y opciones cerradas.
 */
import { z } from '@hono/zod-openapi';
import {
  commitment,
  interval,
  place,
  preference,
  SCHEDULE_LIMITS,
  travelTime,
} from '../scheduling/schema.js';

export const ACTIVITY_CATEGORIES = [
  'study',
  'rest',
  'physical',
  'leisure',
  'food',
  'social',
  'personal',
] as const;

export const AFTER_LAST_CLASS = [
  'go_home',
  'study',
  'rest',
  'physical',
  'leisure',
  'social',
  'varies',
] as const;

const activity = z.strictObject({
  interest: z.enum(['yes', 'no']),
  minutes: z.number().int().min(15).max(240).optional(),
});

const intervals = z.array(interval).max(SCHEDULE_LIMITS.intervals);

export const studentContextSchema = z
  .strictObject({
    availability: intervals.optional(),
    commitments: z.array(commitment).max(SCHEDULE_LIMITS.intervals).optional(),
    protectedBlocks: intervals.optional(),
    travelTimes: z.array(travelTime).max(SCHEDULE_LIMITS.travelTimes).optional(),
    homePlace: place.optional(),
    remotePlace: place.optional(),
    preferences: z.array(preference).max(6).optional(),
    activities: z
      .strictObject({
        study: activity.optional(),
        rest: activity.optional(),
        physical: activity.optional(),
        leisure: activity.optional(),
        food: activity.optional(),
        social: activity.optional(),
        personal: activity.optional(),
      })
      .optional(),
    afterLastClass: z.enum(AFTER_LAST_CLASS).optional(),
  })
  .openapi('StudentContext');

export type StudentContext = z.infer<typeof studentContextSchema>;

const overlap = z.object({
  day: z.string(),
  start: z.string(),
  end: z.string(),
  block: z.enum(['commitment', 'rest']),
  classLabel: z.string(),
  classStart: z.string(),
  classEnd: z.string(),
});

export const contextViewSchema = z
  .object({
    context: studentContextSchema,
    /** 0 si nunca se guardó; se envía al reemplazar. */
    version: z.number().int().min(0),
    updatedAt: z.string().nullable(),
    conflicts: z.array(overlap),
    reoptimization: z.object({ needed: z.boolean(), reasons: z.array(z.string()) }),
  })
  .openapi('StudentContextView');
