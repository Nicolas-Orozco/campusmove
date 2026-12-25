import { z } from 'zod';

/** Una variable vacía en `.env` equivale a no definida. */
const optional = z
  .string()
  .optional()
  .transform((value) => value || undefined);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url().default('http://localhost:3000'),
  FRONTEND_ORIGINS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.url().transform((value) => new URL(value).origin))),
  GOOGLE_API_KEY: optional,
  /** Evaluaciones proactivas al día entre todos los estudiantes. */
  COMPANION_DAILY_BUDGET: z.coerce.number().int().min(0).default(100),
  GEMINI_MODEL: optional.transform((value) => value ?? 'gemini-3.5-flash-lite'),
});

export type Env = z.infer<typeof envSchema>;

/** Valida el entorno. El error nombra las variables inválidas, nunca sus valores. */
export function loadEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join('.'));
    throw new Error(`Variables de entorno inválidas o ausentes: ${fields.join(', ')}`);
  }
  return result.data;
}
