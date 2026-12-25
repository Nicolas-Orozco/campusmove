/** Búsquedas guardadas y confirmación explícita. Aquí no interviene ningún modelo. */
import { and, desc, eq, isNull, ne } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { confirmedSchedule, scheduleRun } from '../../db/schema.js';
import { AppError } from '../../lib/errors.js';
import type { ImportService } from '../enrollment-import/service.js';
import type { ScheduleInput, ScheduleResponse } from './schema.js';

export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export interface NewRun {
  id: string;
  planRevision: number;
  input: ScheduleInput;
  result: ScheduleResponse;
}

export interface Confirmation {
  runId: string;
  rank: number;
  replaces?: string | undefined;
  acceptUnverifiedTravel?: boolean | undefined;
  acceptOlderCatalog?: boolean | undefined;
}

type RunRow = typeof scheduleRun.$inferSelect;
type ConfirmedRow = typeof confirmedSchedule.$inferSelect;
export interface Snapshot {
  input: ScheduleInput;
  alternative: ScheduleResponse['alternatives'][number];
}

export const toRun = (row: RunRow) => ({
  id: row.id,
  conversationId: row.conversationId,
  catalogId: row.catalogId,
  planRevision: row.planRevision,
  createdAt: row.createdAt.toISOString(),
  current: row.supersededAt === null,
  result: row.result as ScheduleResponse,
});

export type RunView = ReturnType<typeof toRun>;

const toConfirmed = (row: ConfirmedRow) => ({
  id: row.id,
  runId: row.runId,
  catalogId: row.catalogId,
  rank: row.rank,
  status: row.status,
  confirmedAt: row.confirmedAt.toISOString(),
  ...(row.snapshot as Snapshot),
});

const conflict = (code: string, message: string, details?: unknown) =>
  new AppError(409, code, message, details);

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Error &&
  (('code' in error && error.code === '23505') || isUniqueViolation(error.cause));

export function createRunService(deps: {
  db: Database;
  listCatalogs: ImportService['listCatalogs'];
  /** Aviso posterior a una confirmación; no debe fallar. */
  onConfirmed?: (userId: string) => Promise<void>;
}) {
  const { db } = deps;

  return {
    /** Guarda las búsquedas de un turno y deja vigente solo la última de la revisión actual. */
    async save(
      tx: Transaction,
      owner: { userId: string; conversationId: string; catalogId: string },
      runs: readonly NewRun[],
      planRevision: number,
    ): Promise<void> {
      const latest = runs.findLast((run) => run.planRevision === planRevision);
      await tx
        .update(scheduleRun)
        .set({ supersededAt: new Date() })
        .where(
          and(
            eq(scheduleRun.conversationId, owner.conversationId),
            isNull(scheduleRun.supersededAt),
            latest ? ne(scheduleRun.id, latest.id) : ne(scheduleRun.planRevision, planRevision),
          ),
        );
      for (const run of runs) {
        await tx.insert(scheduleRun).values({
          ...owner,
          ...run,
          supersededAt: run === latest ? null : new Date(),
        });
      }
    },

    async latest(userId: string, conversationId: string): Promise<RunView | null> {
      const [row] = await db
        .select()
        .from(scheduleRun)
        .where(and(eq(scheduleRun.userId, userId), eq(scheduleRun.conversationId, conversationId)))
        .orderBy(desc(scheduleRun.createdAt))
        .limit(1);
      return row ? toRun(row) : null;
    },

    async get(userId: string, id: string): Promise<RunView> {
      const [row] = await db
        .select()
        .from(scheduleRun)
        .where(and(eq(scheduleRun.id, id), eq(scheduleRun.userId, userId)));
      if (!row) throw new AppError(404, 'not_found', 'No existe.');
      return toRun(row);
    },

    async confirm(userId: string, request: Confirmation) {
      const catalogs = await deps.listCatalogs(userId);
      try {
        const confirmed = await db.transaction(async (tx) => {
          // El bloqueo impide que la búsqueda quede obsoleta a mitad de la confirmación.
          const [run] = await tx
            .select()
            .from(scheduleRun)
            .where(and(eq(scheduleRun.id, request.runId), eq(scheduleRun.userId, userId)))
            .for('update');
          if (!run) throw new AppError(404, 'not_found', 'No existe.');
          if (run.supersededAt) {
            throw conflict(
              'stale_run',
              'El borrador cambió o hay una búsqueda más reciente; vuelve a optimizar.',
            );
          }
          const alternative = (run.result as ScheduleResponse).alternatives[request.rank - 1];
          if (!alternative) {
            throw new AppError(400, 'unknown_alternative', 'Esa alternativa no existe.');
          }
          if (!alternative.travelVerified && !request.acceptUnverifiedTravel) {
            throw conflict(
              'travel_unverified',
              'Hay traslados sin verificar. Confirma que lo aceptas (acceptUnverifiedTravel).',
            );
          }
          if (catalogs[0] && catalogs[0].id !== run.catalogId && !request.acceptOlderCatalog) {
            throw conflict(
              'newer_catalog',
              'Importaste una oferta más reciente. Confirma que quieres usar la anterior (acceptOlderCatalog).',
            );
          }

          const [active] = await tx
            .select()
            .from(confirmedSchedule)
            .where(
              and(eq(confirmedSchedule.userId, userId), eq(confirmedSchedule.status, 'active')),
            )
            .for('update');
          if (active && request.replaces !== active.id) {
            throw conflict(
              'confirmed_exists',
              'Ya tienes un horario confirmado. Indica que quieres sustituirlo (replaces).',
              { activeId: active.id },
            );
          }
          if (!active && request.replaces) {
            throw conflict(
              'stale_replacement',
              'El horario que querías sustituir ya no está activo.',
            );
          }
          if (active) {
            await tx
              .update(confirmedSchedule)
              .set({ status: 'replaced' })
              .where(eq(confirmedSchedule.id, active.id));
          }
          const [row] = await tx
            .insert(confirmedSchedule)
            .values({
              userId,
              catalogId: run.catalogId,
              runId: run.id,
              rank: request.rank,
              snapshot: { input: run.input as ScheduleInput, alternative } satisfies Snapshot,
            })
            .returning();
          if (!row) throw new Error('La inserción no devolvió filas');
          return toConfirmed(row);
        });
        await deps.onConfirmed?.(userId);
        return confirmed;
      } catch (error) {
        // Dos confirmaciones simultáneas: el índice único deja pasar solo una.
        if (isUniqueViolation(error)) {
          throw conflict('confirmed_exists', 'Ya tienes un horario confirmado.');
        }
        throw error;
      }
    },

    async listConfirmed(userId: string) {
      const rows = await db
        .select()
        .from(confirmedSchedule)
        .where(eq(confirmedSchedule.userId, userId))
        .orderBy(desc(confirmedSchedule.confirmedAt))
        .limit(20);
      return rows.map(toConfirmed);
    },
  };
}

export type RunService = ReturnType<typeof createRunService>;
