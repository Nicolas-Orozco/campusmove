import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { drizzle } from 'drizzle-orm/node-postgres';
import { boolean, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../../src/db/pool.js';
import { applySchema } from '../support/drizzle-schema.js';
import { createTempDatabase, type TempDatabase } from '../support/temp-database.js';

const createdAt = () => timestamp().notNull().defaultNow();
const updatedAt = () => timestamp().notNull().defaultNow();

// Esquema mínimo solo para la prueba; el definitivo se diseña al integrar autenticación.
const user = pgTable('user', {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
const session = pgTable('session', {
  id: text().primaryKey(),
  userId: text()
    .notNull()
    .references(() => user.id),
  token: text().notNull().unique(),
  expiresAt: timestamp().notNull(),
  ipAddress: text(),
  userAgent: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
const account = pgTable('account', {
  id: text().primaryKey(),
  userId: text()
    .notNull()
    .references(() => user.id),
  accountId: text().notNull(),
  providerId: text().notNull(),
  accessToken: text(),
  refreshToken: text(),
  idToken: text(),
  accessTokenExpiresAt: timestamp(),
  refreshTokenExpiresAt: timestamp(),
  scope: text(),
  password: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
const verification = pgTable('verification', {
  id: text().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
const schema = { user, session, account, verification };

let database: TempDatabase;
let pool: pg.Pool;

beforeAll(async () => {
  database = await createTempDatabase();
  pool = createPool(database.url);
  await applySchema(pool, schema);
});

afterAll(async () => {
  await pool.end();
  await database.drop();
});

describe('Better Auth', () => {
  it('registra un usuario y recupera su sesión usando Drizzle', async () => {
    const auth = betterAuth({
      baseURL: 'http://localhost:3000',
      secret: 'solo-para-pruebas-0123456789-abcdefghij',
      database: drizzleAdapter(drizzle(pool), { provider: 'pg', schema }),
      emailAndPassword: { enabled: true },
      telemetry: { enabled: false },
    });

    const signUp = await auth.api.signUpEmail({
      body: { name: 'Ana', email: 'ana@example.com', password: 'contraseña-de-prueba' },
      asResponse: true,
    });
    const cookie = signUp.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ');
    const current = await auth.api.getSession({ headers: new Headers({ cookie }) });

    expect(signUp.status).toBe(200);
    expect(current?.user.email).toBe('ana@example.com');
  });
});
