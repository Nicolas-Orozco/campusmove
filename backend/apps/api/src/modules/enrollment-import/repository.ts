/** Escritura y lectura del catálogo confirmado (curso → secciones → sesiones). */
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { catalog, catalogCourse, catalogSection, catalogSession } from '../../db/schema.js';
import type { Draft, Source } from './domain.js';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

function single<T>(rows: T[]): T {
  const [row] = rows;
  if (!row) throw new Error('La inserción no devolvió filas');
  return row;
}

export async function insertCatalog(
  tx: Transaction,
  owner: { userId: string; importId: string },
  draft: Draft,
): Promise<string> {
  const { id: catalogId } = single(await tx.insert(catalog).values(owner).returning());

  for (const [position, course] of draft.courses.entries()) {
    const { code, name, credits } = course;
    const { id: courseId } = single(
      await tx
        .insert(catalogCourse)
        .values({ catalogId, position, code, name, credits })
        .returning(),
    );
    for (const [sectionPosition, section] of course.sections.entries()) {
      const { modality, campus, instructor, vacancies, sources } = section;
      if (section.code === null) throw new Error('Sección sin código en un borrador validado');
      const { id: sectionId } = single(
        await tx
          .insert(catalogSection)
          .values({
            courseId,
            position: sectionPosition,
            code: section.code,
            modality,
            campus,
            instructor,
            vacancies,
            sources,
          })
          .returning(),
      );
      await tx.insert(catalogSession).values(
        section.sessions.map((session, sessionPosition) => ({
          sectionId,
          position: sessionPosition,
          day: session.day,
          startTime: session.start,
          endTime: session.end,
          type: session.type,
          modality: session.modality,
          location: session.location,
          frequency: session.frequency,
          asynchronous: session.asynchronous,
        })),
      );
    }
  }
  return catalogId;
}

export async function findCatalog(db: Database, userId: string, catalogId: string) {
  const [header] = await db
    .select()
    .from(catalog)
    .where(and(eq(catalog.id, catalogId), eq(catalog.userId, userId)));
  if (!header) return null;

  const courses = await db
    .select()
    .from(catalogCourse)
    .where(eq(catalogCourse.catalogId, header.id))
    .orderBy(asc(catalogCourse.position));
  const sections = await db
    .select()
    .from(catalogSection)
    .where(
      inArray(
        catalogSection.courseId,
        courses.map((course) => course.id),
      ),
    )
    .orderBy(asc(catalogSection.position));
  const sessions = await db
    .select()
    .from(catalogSession)
    .where(
      inArray(
        catalogSession.sectionId,
        sections.map((section) => section.id),
      ),
    )
    .orderBy(asc(catalogSession.position));

  return {
    id: header.id,
    importId: header.importId,
    createdAt: header.createdAt.toISOString(),
    courses: courses.map(({ id, code, name, credits }) => ({
      id,
      code,
      name,
      credits,
      sections: sections
        .filter((section) => section.courseId === id)
        .map((section) => ({
          id: section.id,
          code: section.code,
          modality: section.modality,
          campus: section.campus,
          instructor: section.instructor,
          vacancies: section.vacancies,
          sources: section.sources as Source[],
          sessions: sessions
            .filter((session) => session.sectionId === section.id)
            .map((session) => ({
              id: session.id,
              day: session.day,
              start: session.startTime,
              end: session.endTime,
              type: session.type,
              modality: session.modality,
              location: session.location,
              frequency: session.frequency,
              asynchronous: session.asynchronous,
              raw: null,
            })),
        })),
    })),
  };
}
