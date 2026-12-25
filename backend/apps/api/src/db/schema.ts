import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const id = () => uuid().primaryKey().defaultRandom();
const position = () => integer().notNull();

// --- Better Auth -------------------------------------------------------------

export const user = pgTable('user', {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

const userId = () =>
  text()
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' });

export const session = pgTable(
  'session',
  {
    id: text().primaryKey(),
    userId: userId(),
    token: text().notNull().unique(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    ipAddress: text(),
    userAgent: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index().on(table.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text().primaryKey(),
    userId: userId(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index().on(table.userId)],
);

export const verification = pgTable(
  'verification',
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index().on(table.identifier)],
);

// --- Importación y catálogo --------------------------------------------------

export const enrollmentImport = pgTable(
  'enrollment_import',
  {
    id: id(),
    userId: userId(),
    status: text({ enum: ['draft', 'confirmed'] })
      .notNull()
      .default('draft'),
    version: integer().notNull().default(1),
    draft: jsonb().notNull(),
    notes: jsonb().notNull(),
    sources: jsonb().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index().on(table.userId, table.createdAt)],
);

export const catalog = pgTable(
  'catalog',
  {
    id: id(),
    userId: userId(),
    importId: uuid()
      .notNull()
      .unique()
      .references(() => enrollmentImport.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (table) => [index().on(table.userId, table.createdAt)],
);

export const catalogCourse = pgTable(
  'catalog_course',
  {
    id: id(),
    catalogId: uuid()
      .notNull()
      .references(() => catalog.id, { onDelete: 'cascade' }),
    position: position(),
    code: text(),
    name: text(),
    credits: integer(),
  },
  (table) => [index().on(table.catalogId)],
);

export const catalogSection = pgTable(
  'catalog_section',
  {
    id: id(),
    courseId: uuid()
      .notNull()
      .references(() => catalogCourse.id, { onDelete: 'cascade' }),
    position: position(),
    code: text().notNull(),
    modality: text({ enum: ['presencial', 'virtual', 'hibrida'] }),
    campus: text(),
    instructor: text(),
    vacancies: integer(),
    sources: jsonb().notNull(),
  },
  (table) => [index().on(table.courseId)],
);

export const catalogSession = pgTable(
  'catalog_session',
  {
    id: id(),
    sectionId: uuid()
      .notNull()
      .references(() => catalogSection.id, { onDelete: 'cascade' }),
    position: position(),
    day: text({
      enum: ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'],
    }),
    startTime: text(),
    endTime: text(),
    type: text({ enum: ['teoria', 'practica', 'laboratorio'] }),
    location: text(),
    frequency: text(),
    asynchronous: boolean().notNull().default(false),
  },
  (table) => [index().on(table.sectionId)],
);
