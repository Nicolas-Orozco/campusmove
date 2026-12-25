import { z } from '@hono/zod-openapi';
import { KINDS } from './tools.js';

export const recommendationSchema = z
  .object({
    id: z.uuid(),
    source: z.enum(['proactive', 'chat']),
    kind: z.enum(KINDS),
    title: z.string(),
    reason: z.string(),
    taskId: z.uuid().nullable(),
    date: z.string(),
    start: z.string(),
    end: z.string(),
    minutes: z.number().int(),
    travelVerified: z.boolean(),
    status: z.enum(['active', 'accepted', 'dismissed', 'cancelled', 'expired', 'obsolete']),
    expiresAt: z.string(),
    createdAt: z.string(),
  })
  .openapi('Recommendation');
