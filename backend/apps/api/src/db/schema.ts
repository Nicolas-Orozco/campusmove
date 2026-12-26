import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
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
    modality: text({ enum: ['presencial', 'virtual'] }),
    location: text(),
    frequency: text(),
    asynchronous: boolean().notNull().default(false),
  },
  (table) => [index().on(table.sectionId)],
);

// --- Agente y horarios -------------------------------------------------------

export const conversation = pgTable(
  'conversation',
  {
    id: id(),
    userId: userId(),
    catalogId: uuid()
      .notNull()
      .references(() => catalog.id, { onDelete: 'cascade' }),
    plan: jsonb().notNull(),
    planRevision: integer().notNull().default(1),
    pendingChange: jsonb(),
    proposal: jsonb(),
    version: integer().notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index().on(table.userId, table.updatedAt), index().on(table.catalogId)],
);

export const conversationMessage = pgTable(
  'conversation_message',
  {
    id: id(),
    conversationId: uuid()
      .notNull()
      .references(() => conversation.id, { onDelete: 'cascade' }),
    position: position(),
    role: text({ enum: ['user', 'assistant'] }).notNull(),
    content: text().notNull(),
    notices: jsonb().notNull(),
    runId: uuid(),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex().on(table.conversationId, table.position)],
);

export const scheduleRun = pgTable(
  'schedule_run',
  {
    id: id(),
    userId: userId(),
    conversationId: uuid()
      .notNull()
      .references(() => conversation.id, { onDelete: 'cascade' }),
    catalogId: uuid()
      .notNull()
      .references(() => catalog.id, { onDelete: 'cascade' }),
    planRevision: integer().notNull(),
    input: jsonb().notNull(),
    result: jsonb().notNull(),
    supersededAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [index().on(table.conversationId), index().on(table.userId)],
);

export const confirmedSchedule = pgTable(
  'confirmed_schedule',
  {
    id: id(),
    userId: userId(),
    // Sin borrado en cascada: la decisión del estudiante sobrevive al catálogo.
    catalogId: uuid().references(() => catalog.id, { onDelete: 'set null' }),
    runId: uuid().references(() => scheduleRun.id, { onDelete: 'set null' }),
    rank: integer().notNull(),
    snapshot: jsonb().notNull(),
    status: text({ enum: ['active', 'replaced'] })
      .notNull()
      .default('active'),
    confirmedAt: createdAt(),
  },
  (table) => [
    index().on(table.userId, table.confirmedAt),
    uniqueIndex()
      .on(table.userId)
      .where(sql`status = 'active'`),
  ],
);

// --- Acompañamiento ----------------------------------------------------------

export const companionSettings = pgTable('companion_settings', {
  userId: userId().primaryKey(),
  enabled: boolean().notNull().default(false),
  /** Fechas `AAAA-MM-DD` en America/Lima. */
  periodStart: text().notNull(),
  periodEnd: text().notNull(),
  updatedAt: updatedAt(),
});

export const task = pgTable(
  'task',
  {
    id: id(),
    userId: userId(),
    title: text().notNull(),
    dueDate: text(),
    estimatedMinutes: integer(),
    priority: text({ enum: ['low', 'medium', 'high'] })
      .notNull()
      .default('medium'),
    status: text({ enum: ['pending', 'completed'] })
      .notNull()
      .default('pending'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index().on(table.userId, table.status)],
);

export const companionEvaluation = pgTable(
  'companion_evaluation',
  {
    id: id(),
    userId: userId(),
    fingerprint: text().notNull(),
    trigger: text().notNull(),
    status: text({ enum: ['running', 'suggested', 'nothing', 'stale', 'failed'] }).notNull(),
    /** Invocaciones del agente; es lo que cuenta para los límites diarios. */
    attempts: integer().notNull().default(1),
    modelCalls: integer().notNull().default(0),
    toolCalls: integer().notNull().default(0),
    /** Día de Lima del último intento. */
    day: text().notNull(),
    attemptedAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex().on(table.userId, table.fingerprint),
    index().on(table.day),
    index().on(table.userId, table.attemptedAt),
  ],
);

export const recommendation = pgTable(
  'recommendation',
  {
    id: id(),
    userId: userId(),
    scheduleId: uuid()
      .notNull()
      .references(() => confirmedSchedule.id, { onDelete: 'cascade' }),
    source: text({ enum: ['proactive', 'chat'] }).notNull(),
    kind: text({
      enum: ['study', 'task', 'rest', 'physical', 'leisure', 'food', 'social', 'personal', 'other'],
    }).notNull(),
    title: text().notNull(),
    reason: text().notNull(),
    taskId: uuid().references(() => task.id, { onDelete: 'set null' }),
    date: text().notNull(),
    start: text().notNull(),
    minutes: integer().notNull(),
    /** Motivos con que se sugirió; el contexto del que se aprende. */
    signals: jsonb().notNull().default([]),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    travelVerified: boolean().notNull(),
    status: text({ enum: ['active', 'accepted', 'dismissed', 'cancelled'] })
      .notNull()
      .default('active'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index().on(table.userId, table.date)],
);

export const recommendationDecision = pgTable(
  'recommendation_decision',
  {
    id: id(),
    userId: userId(),
    recommendationId: uuid()
      .notNull()
      .references(() => recommendation.id, { onDelete: 'cascade' }),
    action: text({ enum: ['accept', 'modify', 'dismiss'] }).notNull(),
    before: jsonb().notNull(),
    after: jsonb().notNull(),
    createdAt: createdAt(),
  },
  (table) => [index().on(table.userId, table.createdAt)],
);

/** Las decisiones anteriores a `resetAt` se conservan, pero el perfil no las usa. */
export const adaptiveReset = pgTable('adaptive_reset', {
  userId: userId().primaryKey(),
  resetAt: timestamp({ withTimezone: true }).notNull(),
});

// --- Contexto personal -------------------------------------------------------

/** Lo que el estudiante declara. `data` se valida con `studentContextSchema`. */
export const studentContext = pgTable('student_context', {
  userId: userId().primaryKey(),
  data: jsonb().notNull(),
  version: integer().notNull(),
  updatedAt: updatedAt(),
});
