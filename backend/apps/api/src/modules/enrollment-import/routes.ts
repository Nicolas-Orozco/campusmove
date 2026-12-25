import { createRoute, z, type OpenAPIHono } from '@hono/zod-openapi';
import { bodyLimit } from 'hono/body-limit';
import { createMiddleware } from 'hono/factory';
import { AppError } from '../../lib/errors.js';
import type { AppEnv } from '../../lib/http.js';
import { errorResponses, jsonContent } from '../../lib/http.js';
import { courseSchema, draftSchema, issueSchema } from './domain.js';
import { INPUT_LIMITS } from './input.js';
import type { ImportService } from './service.js';

const summary = z.object({
  id: z.uuid(),
  status: z.enum(['draft', 'confirmed']),
  version: z.number().int(),
  createdAt: z.string(),
});
const importView = summary
  .extend({
    sources: z.array(z.string()),
    catalogId: z.uuid().nullable(),
    draft: draftSchema,
    issues: z.array(issueSchema),
  })
  .openapi('Import');
const catalogSummary = z.object({ id: z.uuid(), importId: z.uuid(), createdAt: z.string() });
const catalogView = catalogSummary.extend({ courses: z.array(courseSchema) }).openapi('Catalog');

const params = z.object({ id: z.uuid() });
const version = z.number().int().min(1);
const security = [{ cookieAuth: [] }];

const createImport = createRoute({
  method: 'post',
  path: '/api/imports',
  tags: ['imports'],
  summary: 'Extrae un borrador desde texto, imágenes o ambos',
  description:
    'Máximo 5 imágenes PNG, JPEG o WebP (4 MiB cada una, 10 MiB en total) y 20 000 caracteres. ' +
    'Puede tardar hasta unos 90 segundos.',
  security,
  request: {
    body: {
      required: true,
      content: {
        'multipart/form-data': {
          // Esquema OpenAPI puro: la validación real está en `parseInput`.
          schema: {
            type: 'object',
            properties: {
              text: { type: 'string' },
              images: { type: 'array', items: { type: 'string', format: 'binary' } },
            },
          },
        },
      },
    },
  },
  responses: {
    201: { description: 'Borrador creado', content: jsonContent(importView) },
    ...errorResponses(400, 401, 403, 413, 415, 422, 429, 502, 503, 504),
  },
});

const listImports = createRoute({
  method: 'get',
  path: '/api/imports',
  tags: ['imports'],
  security,
  responses: {
    200: {
      description: 'Importaciones propias',
      content: jsonContent(z.object({ imports: z.array(summary) })),
    },
    ...errorResponses(401),
  },
});

const getImport = createRoute({
  method: 'get',
  path: '/api/imports/{id}',
  tags: ['imports'],
  security,
  request: { params },
  responses: {
    200: { description: 'Borrador e incidencias', content: jsonContent(importView) },
    ...errorResponses(400, 401, 404),
  },
});

const updateDraft = createRoute({
  method: 'put',
  path: '/api/imports/{id}/draft',
  tags: ['imports'],
  summary: 'Reemplaza el borrador con las correcciones del estudiante',
  security,
  request: {
    params,
    body: { required: true, content: jsonContent(z.object({ version, draft: draftSchema })) },
  },
  responses: {
    200: { description: 'Borrador actualizado', content: jsonContent(importView) },
    ...errorResponses(400, 401, 403, 404, 409, 413),
  },
});

const confirmImport = createRoute({
  method: 'post',
  path: '/api/imports/{id}/confirm',
  tags: ['imports'],
  summary: 'Confirma el borrador y crea el catálogo',
  security,
  request: { params, body: { required: true, content: jsonContent(z.object({ version })) } },
  responses: {
    201: {
      description: 'Catálogo creado',
      content: jsonContent(z.object({ catalogId: z.uuid() })),
    },
    ...errorResponses(400, 401, 403, 404, 409, 422),
  },
});

const deleteImport = createRoute({
  method: 'delete',
  path: '/api/imports/{id}',
  tags: ['imports'],
  summary: 'Borra la importación y su catálogo',
  security,
  request: { params },
  responses: { 204: { description: 'Borrado' }, ...errorResponses(400, 401, 403, 404) },
});

const listCatalogs = createRoute({
  method: 'get',
  path: '/api/catalogs',
  tags: ['catalogs'],
  security,
  responses: {
    200: {
      description: 'Catálogos confirmados',
      content: jsonContent(z.object({ catalogs: z.array(catalogSummary) })),
    },
    ...errorResponses(401),
  },
});

const getCatalog = createRoute({
  method: 'get',
  path: '/api/catalogs/{id}',
  tags: ['catalogs'],
  security,
  request: { params },
  responses: {
    200: { description: 'Catálogo completo', content: jsonContent(catalogView) },
    ...errorResponses(400, 401, 404),
  },
});

const tooLarge = () => {
  throw new AppError(413, 'request_too_large', 'La petición es demasiado grande.');
};

async function readForm(request: { parseBody: (o: { all: true }) => Promise<object> }) {
  const form = (await request.parseBody({ all: true }).catch(() => {
    throw new AppError(400, 'invalid_request', 'Formulario multipart no válido.');
  })) as Record<string, string | File | (string | File)[] | undefined>;

  const values = (name: string) => [form[name] ?? []].flat();
  const texts = values('text');
  const images = values('images');
  if (texts.length > 1 || texts.some((value) => typeof value !== 'string')) {
    throw new AppError(400, 'invalid_request', '`text` debe ser un único campo de texto.');
  }
  // Se comprueba antes de leer los archivos a memoria.
  if (images.length > INPUT_LIMITS.images) {
    throw new AppError(413, 'too_many_images', 'Se admiten como máximo 5 imágenes.');
  }
  const files = await Promise.all(
    images.map(async (value) => {
      if (typeof value === 'string') {
        throw new AppError(400, 'invalid_request', '`images` debe contener archivos.');
      }
      return new Uint8Array(await value.arrayBuffer());
    }),
  );
  return { text: (texts[0] as string | undefined) ?? null, files };
}

export function registerImportRoutes(app: OpenAPIHono<AppEnv>, service: ImportService): void {
  // Un solo middleware: en Hono, `/api/imports/*` también coincide con `/api/imports`.
  app.use(
    '/api/imports/*',
    createMiddleware<AppEnv>(async (c, next) => {
      const maxSize = c.req.path === '/api/imports' ? INPUT_LIMITS.requestBytes : 2 * 1024 * 1024;
      return bodyLimit({ maxSize, onError: tooLarge })(c, next);
    }),
  );

  app.openapi(createImport, async (c) => {
    const { text, files } = await readForm(c.req);
    return c.json(await service.create(c.get('userId'), text, files), 201);
  });
  app.openapi(listImports, async (c) =>
    c.json({ imports: await service.list(c.get('userId')) }, 200),
  );
  app.openapi(getImport, async (c) =>
    c.json(await service.get(c.get('userId'), c.req.valid('param').id), 200),
  );
  app.openapi(updateDraft, async (c) => {
    const body = c.req.valid('json');
    const { id } = c.req.valid('param');
    return c.json(await service.updateDraft(c.get('userId'), id, body.version, body.draft), 200);
  });
  app.openapi(confirmImport, async (c) => {
    const { id } = c.req.valid('param');
    return c.json(await service.confirm(c.get('userId'), id, c.req.valid('json').version), 201);
  });
  app.openapi(deleteImport, async (c) => {
    await service.remove(c.get('userId'), c.req.valid('param').id);
    return c.body(null, 204);
  });
  app.openapi(listCatalogs, async (c) =>
    c.json({ catalogs: await service.listCatalogs(c.get('userId')) }, 200),
  );
  app.openapi(getCatalog, async (c) =>
    c.json(await service.getCatalog(c.get('userId'), c.req.valid('param').id), 200),
  );
}
