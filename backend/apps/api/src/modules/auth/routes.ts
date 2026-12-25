import { z, type OpenAPIHono } from '@hono/zod-openapi';
import { bodyLimit } from 'hono/body-limit';
import { AppError } from '../../lib/errors.js';
import { jsonContent, type AppEnv } from '../../lib/http.js';
import type { AuthGateway } from './auth.js';

const user = z.object({ id: z.string(), name: z.string(), email: z.email() });
const email = z.email();
const password = z.string().min(8).max(128);
// Better Auth responde los errores con su propia forma, distinta de la del resto de la API.
const authError = z
  .object({ code: z.string().optional(), message: z.string() })
  .openapi('AuthError');
const authErrorResponse = { description: 'Error', content: jsonContent(authError) };

/** Las rutas las atiende Better Auth; aquí solo se documentan las que usa el frontend. */
function documentAuth(app: OpenAPIHono<AppEnv>): void {
  app.openAPIRegistry.registerComponent('securitySchemes', 'cookieAuth', {
    type: 'apiKey',
    in: 'cookie',
    name: 'better-auth.session_token',
  });

  const routes = [
    {
      method: 'post' as const,
      path: '/api/auth/sign-up/email',
      summary: 'Registro; abre sesión',
      body: z.object({ name: z.string().min(1), email, password }),
      response: z.object({ user }),
    },
    {
      method: 'post' as const,
      path: '/api/auth/sign-in/email',
      summary: 'Inicio de sesión',
      body: z.object({ email, password }),
      response: z.object({ user }),
    },
    {
      method: 'post' as const,
      path: '/api/auth/sign-out',
      summary: 'Cierre de sesión',
      body: z.object({}),
      response: z.object({ success: z.boolean() }),
    },
    {
      method: 'get' as const,
      path: '/api/auth/get-session',
      summary: 'Sesión actual, o null',
      response: z.object({ user, session: z.object({ expiresAt: z.string() }) }).nullable(),
    },
  ];

  for (const { method, path, summary, body, response } of routes) {
    app.openAPIRegistry.registerPath({
      method,
      path,
      summary,
      tags: ['auth'],
      ...(body && { request: { body: { required: true, content: jsonContent(body) } } }),
      responses: {
        200: { description: 'Correcto', content: jsonContent(response) },
        400: authErrorResponse,
        401: authErrorResponse,
        403: authErrorResponse,
        422: authErrorResponse,
        429: authErrorResponse,
      },
    });
  }
}

export function registerAuthRoutes(app: OpenAPIHono<AppEnv>, auth: AuthGateway): void {
  app.use(
    '/api/auth/*',
    bodyLimit({
      maxSize: 16 * 1024,
      onError: () => {
        throw new AppError(413, 'request_too_large', 'La petición es demasiado grande.');
      },
    }),
  );
  app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw));
  documentAuth(app);
}
