import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { Database } from '../../db/client.js';
import * as schema from '../../db/schema.js';

export interface AuthOptions {
  db: Database;
  secret: string;
  baseURL: string;
  trustedOrigins: string[];
}

/** Lo único que el resto de la aplicación necesita de la autenticación. */
export interface AuthGateway {
  handler: (request: Request) => Promise<Response>;
  getUserId: (headers: Headers) => Promise<string | null>;
}

export function createAuth({ db, secret, baseURL, trustedOrigins }: AuthOptions): AuthGateway {
  const auth = betterAuth({
    secret,
    baseURL,
    trustedOrigins,
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    emailAndPassword: { enabled: true },
    telemetry: { enabled: false },
    // Solo el mensaje: los argumentos del logger pueden incluir correos.
    logger: {
      level: 'error',
      log: (level, message) => {
        console.error(`[auth] ${level}: ${message}`);
      },
    },
  });

  return {
    handler: (request) => auth.handler(request),
    getUserId: async (headers) => (await auth.api.getSession({ headers }))?.user.id ?? null,
  };
}
