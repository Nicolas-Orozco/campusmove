/** Casos de uso. Toda consulta filtra por `userId`: un recurso ajeno no existe. */
import { and, desc, eq } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { catalog, enrollmentImport } from '../../db/schema.js';
import { AppError } from '../../lib/errors.js';
import { createUsageLimiter } from '../../lib/usage-limiter.js';
import { dedupe } from './dedupe.js';
import type { Draft, Issue } from './domain.js';
import type { Extractor } from './extractor.js';
import { parseInput, sourceIds } from './input.js';
import { toDraft } from './normalize.js';
import { findCatalog, insertCatalog } from './repository.js';
import { findUnsupportedCodes, validateDraft } from './validate.js';

export interface ImportServiceOptions {
  db: Database;
  extractor: Extractor;
  maxImportsPerHour?: number;
}

type Row = typeof enrollmentImport.$inferSelect;

const notFound = () => new AppError(404, 'not_found', 'No existe.');

/** Las notas de extracción solo valen mientras exista la sección a la que se refieren. */
function issuesFor(draft: Draft, notes: Issue[]): Issue[] {
  const ids = new Set(draft.courses.flatMap((c) => [c.id, ...c.sections.map((s) => s.id)]));
  return [
    ...validateDraft(draft),
    ...notes.filter((note) => ids.has(note.sectionId ?? note.courseId ?? '')),
  ];
}

/** Los borradores anteriores a la modalidad por sesión no traen el campo. */
function storedDraft(value: unknown): Draft {
  const draft = value as Draft;
  return {
    courses: draft.courses.map((course) => ({
      ...course,
      sections: course.sections.map((section) => ({
        ...section,
        sessions: section.sessions.map((s) => ({ ...s, modality: s.modality ?? null })),
      })),
    })),
  };
}

function toImport(row: Row, catalogId: string | null) {
  const draft = storedDraft(row.draft);
  return {
    id: row.id,
    status: row.status,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    sources: row.sources as string[],
    catalogId,
    draft,
    issues: issuesFor(draft, row.notes as Issue[]),
  };
}

export type ImportView = ReturnType<typeof toImport>;

export function createImportService({
  db,
  extractor,
  maxImportsPerHour = 20,
}: ImportServiceOptions) {
  const limit = createUsageLimiter(maxImportsPerHour, {
    busy: { code: 'import_in_progress', message: 'Ya tienes una importación en curso.' },
    quota: { code: 'too_many_imports', message: 'Alcanzaste el límite de importaciones por hora.' },
  });

  const owned = (userId: string, id: string) =>
    and(eq(enrollmentImport.id, id), eq(enrollmentImport.userId, userId));

  /** Explica por qué una escritura condicionada no afectó ninguna fila. */
  async function rejection(userId: string, id: string): Promise<AppError> {
    const [row] = await db.select().from(enrollmentImport).where(owned(userId, id));
    if (!row) return notFound();
    if (row.status === 'confirmed') {
      return new AppError(409, 'already_confirmed', 'La importación ya fue confirmada.');
    }
    return new AppError(409, 'version_conflict', 'El borrador cambió; vuelve a cargarlo.');
  }

  return {
    async create(userId: string, text: string | null, files: Uint8Array[]) {
      const input = parseInput(text, files);
      const extraction = await limit(userId, () => extractor(input));
      const sources = sourceIds(input);
      const { draft, notes } = dedupe(toDraft(extraction, sources));
      if (draft.courses.length === 0) {
        throw new AppError(422, 'nothing_found', 'No se encontraron cursos en el material.');
      }
      if (input.text) notes.push(...findUnsupportedCodes(draft, input.text));

      const [row] = await db
        .insert(enrollmentImport)
        .values({ userId, draft, notes, sources })
        .returning();
      if (!row) throw new Error('La inserción no devolvió filas');
      return toImport(row, null);
    },

    async list(userId: string) {
      const rows = await db
        .select({
          id: enrollmentImport.id,
          status: enrollmentImport.status,
          version: enrollmentImport.version,
          createdAt: enrollmentImport.createdAt,
        })
        .from(enrollmentImport)
        .where(eq(enrollmentImport.userId, userId))
        .orderBy(desc(enrollmentImport.createdAt))
        .limit(50);
      return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
    },

    async get(userId: string, id: string) {
      const [row] = await db
        .select({ import: enrollmentImport, catalogId: catalog.id })
        .from(enrollmentImport)
        .leftJoin(catalog, eq(catalog.importId, enrollmentImport.id))
        .where(owned(userId, id));
      if (!row) throw notFound();
      return toImport(row.import, row.catalogId);
    },

    async updateDraft(userId: string, id: string, version: number, draft: Draft) {
      const ids = draft.courses.flatMap((course) => [
        course.id,
        ...course.sections.flatMap((s) => [s.id, ...s.sessions.map((session) => session.id)]),
      ]);
      if (new Set(ids).size !== ids.length) {
        throw new AppError(400, 'duplicate_ids', 'Hay identificadores repetidos.');
      }

      const [row] = await db
        .update(enrollmentImport)
        .set({ draft, version: version + 1, updatedAt: new Date() })
        .where(
          and(
            owned(userId, id),
            eq(enrollmentImport.status, 'draft'),
            eq(enrollmentImport.version, version),
          ),
        )
        .returning();
      if (!row) throw await rejection(userId, id);
      return toImport(row, null);
    },

    async confirm(userId: string, id: string, version: number) {
      const catalogId = await db.transaction(async (tx) => {
        // El bloqueo evita dos confirmaciones o una edición simultánea.
        const [row] = await tx
          .select()
          .from(enrollmentImport)
          .where(owned(userId, id))
          .for('update');
        if (!row || row.status !== 'draft' || row.version !== version) return null;

        const draft = storedDraft(row.draft);
        const errors = validateDraft(draft).filter((issue) => issue.severity === 'error');
        if (errors.length > 0) {
          throw new AppError(
            422,
            'draft_has_errors',
            'Corrige los errores antes de confirmar.',
            errors,
          );
        }
        const inserted = await insertCatalog(tx, { userId, importId: id }, draft);
        await tx
          .update(enrollmentImport)
          .set({ status: 'confirmed', updatedAt: new Date() })
          .where(owned(userId, id));
        return inserted;
      });
      if (catalogId === null) throw await rejection(userId, id);
      return { catalogId };
    },

    async remove(userId: string, id: string) {
      const rows = await db.delete(enrollmentImport).where(owned(userId, id)).returning();
      if (rows.length === 0) throw notFound();
    },

    async listCatalogs(userId: string) {
      const rows = await db
        .select()
        .from(catalog)
        .where(eq(catalog.userId, userId))
        .orderBy(desc(catalog.createdAt))
        .limit(50);
      return rows.map(({ id, importId, createdAt }) => ({
        id,
        importId,
        createdAt: createdAt.toISOString(),
      }));
    },

    async getCatalog(userId: string, id: string) {
      const found = await findCatalog(db, userId, id);
      if (!found) throw notFound();
      return found;
    },
  };
}

export type ImportService = ReturnType<typeof createImportService>;
