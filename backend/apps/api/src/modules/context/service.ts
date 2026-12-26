/** Lectura y escritura del contexto declarado. Solo el estudiante lo escribe. */
import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { confirmedSchedule, studentContext } from '../../db/schema.js';
import { AppError } from '../../lib/errors.js';
import { planProblem } from '../agent/plan.js';
import type { Snapshot, Transaction } from '../scheduling/runs.js';
import { scheduleEffects } from './effects.js';
import { studentContextSchema, type StudentContext } from './schema.js';

export async function readContext(executor: Database | Transaction, userId: string) {
  const [row] = await executor
    .select()
    .from(studentContext)
    .where(eq(studentContext.userId, userId));
  return {
    context: row ? studentContextSchema.parse(row.data) : {},
    version: row?.version ?? 0,
    updatedAt: row?.updatedAt.toISOString() ?? null,
  };
}

/** El contexto junto con sus efectos sobre el horario confirmado vigente. */
export async function readContextEffects(executor: Database | Transaction, userId: string) {
  const stored = await readContext(executor, userId);
  const [schedule] = await executor
    .select()
    .from(confirmedSchedule)
    .where(and(eq(confirmedSchedule.userId, userId), eq(confirmedSchedule.status, 'active')));
  const { classNotices, ...effects } = scheduleEffects(
    stored.context,
    schedule ? (schedule.snapshot as Snapshot) : null,
  );
  return { view: { ...stored, ...effects }, classNotices };
}

export function createContextService(db: Database) {
  /** El mismo cerrojo que al guardar una recomendación: no se cuela entre lectura y escritura. */
  async function write(userId: string, next: StudentContext, expected: number | null) {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`companion:${userId}`}))`);
      const { version } = await readContext(tx, userId);
      if (expected !== null && expected !== version) {
        throw new AppError(409, 'version_conflict', 'El contexto cambió; vuelve a cargarlo.');
      }
      // La versión nunca retrocede, tampoco al borrar: identifica qué contexto se usó.
      const values = { data: next, version: version + 1, updatedAt: new Date() };
      await tx
        .insert(studentContext)
        .values({ userId, ...values })
        .onConflictDoUpdate({ target: studentContext.userId, set: values });
    });
  }

  return {
    get: async (userId: string) => (await readContextEffects(db, userId)).view,

    async replace(userId: string, version: number, next: StudentContext) {
      const problem = planProblem({
        courses: [],
        availability: [],
        commitments: [],
        protectedBlocks: [],
        travelTimes: [],
        preferences: next.preferences ?? [],
      });
      if (problem) throw new AppError(400, 'invalid_context', problem);
      await write(userId, next, version);
      return (await readContextEffects(db, userId)).view;
    },

    async remove(userId: string) {
      await write(userId, {}, null);
    },
  };
}

export type ContextService = ReturnType<typeof createContextService>;
