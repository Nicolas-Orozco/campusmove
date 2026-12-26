# CampusMove · backend

Backend de CampusMove, un MVP para la hackathon CosmoHacks: un sistema agéntico que genera horarios
universitarios flexibles a partir de las secciones disponibles en matrícula (inicialmente, pregrado
de la UPC) y acompaña al estudiante durante el semestre.

**Estado:** Hito 6A: estabilización e integración del MVP. Guías de [integración del
frontend](docs/INTEGRACION_FRONTEND.md) y de [demo](docs/DEMO.md).

## Requisitos

- Node.js 22 LTS, `>=22.18` (con versiones anteriores, pnpm solo advierte).
- pnpm 10.22.0 (`corepack enable` usa la versión fijada en `package.json`).
- Docker con Docker Compose, con el daemon en ejecución.

La extracción y el agente necesitan `GOOGLE_API_KEY`; sin ella, importar y enviar mensajes responden
`503` y todo lo demás funciona. Las pruebas automatizadas no llaman a ningún LLM.

## Puesta en marcha

Todos los comandos se ejecutan desde `backend/`.

```sh
cd backend
pnpm install --frozen-lockfile
cp .env.example .env      # solo la primera vez; luego define BETTER_AUTH_SECRET
pnpm db:up                # PostgreSQL 17 en 127.0.0.1:5432
pnpm db:migrate           # crea o actualiza las tablas
pnpm dev                  # API en http://localhost:3000
```

En otra terminal:

```sh
curl -i http://127.0.0.1:3000/health
curl http://127.0.0.1:3000/openapi.json
```

`BETTER_AUTH_SECRET` se genera con `openssl rand -hex 32`; pégalo en `.env` con un editor.

`/health` responde `200` si la base de datos contesta y `503` si no.

Si el puerto 5432 está ocupado, cambia `POSTGRES_PORT` **y** el puerto de `DATABASE_URL` en `.env`.

## Integración del frontend

- Guía completa: [docs/INTEGRACION_FRONTEND.md](docs/INTEGRACION_FRONTEND.md).
- Contrato: [docs/openapi.json](docs/openapi.json), igual al de `/openapi.json`.
- Añade el origen del frontend a `FRONTEND_ORIGINS` y envía las peticiones con
  `credentials: 'include'`: la sesión es una cookie.
- Usa `localhost` en ambos lados. Mezclar `localhost` y `127.0.0.1` hace que el navegador no envíe la
  cookie.

```text
POST /api/auth/sign-up/email      crear cuenta (abre sesión)
POST /api/imports                 multipart: text, images (repetible)  -> borrador + issues
PUT  /api/imports/{id}/draft      { version, draft }                   -> borrador corregido
POST /api/imports/{id}/confirm    { version }                          -> { catalogId }
GET  /api/catalogs/{id}           catálogo confirmado
POST /api/schedules/generate      cursos, disponibilidad y preferencias -> hasta 5 horarios
POST /api/conversations           { catalogId }                        -> conversación
POST /api/conversations/{id}/messages   { content }                    -> reply, run, plan, avisos
POST /api/conversations/{id}/changes/{changeId}   { approve }          -> aplica una relajación
POST /api/schedules/confirm       { runId, rank }                      -> horario confirmado
PUT  /api/companion               { enabled, periodStart, periodEnd }  -> acompañamiento
POST /api/tasks                   { title, dueDate?, priority? }       -> pendiente
POST /api/companion/open          (al abrir la aplicación)             -> recomendaciones abiertas
POST /api/recommendations/{id}/decision   { action }                   -> accept, modify, dismiss
GET, DELETE /api/companion/profile                                     -> ver o reiniciar lo aprendido
GET, PUT, DELETE /api/context     { version, context }                 -> contexto declarado
```

Las incidencias con `severity: "error"` impiden confirmar; las `warning` solo informan.

Al generar horarios, revisa `exhaustive` (búsqueda completa o no) y, en cada alternativa,
`travelVerified`. El endpoint admite una búsqueda a la vez y 60 por hora por estudiante (`429`), y
responde `503` o `504` si el motor está saturado o tarda demasiado.

## Comandos

| Comando                 | Qué hace                                              |
| ----------------------- | ----------------------------------------------------- |
| `pnpm dev`              | API con recarga automática                            |
| `pnpm demo:seed`        | Prepara la base de demostración (`--live`, `--reset`) |
| `pnpm demo:serve`       | API sobre la base de demostración                     |
| `pnpm build`            | Compila a `apps/api/dist`                             |
| `pnpm start`            | Ejecuta la versión compilada                          |
| `pnpm check`            | Formato, lint, typecheck, build y todas las pruebas   |
| `pnpm test`             | Pruebas unitarias (sin base de datos ni red)          |
| `pnpm test:integration` | Pruebas de integración (requieren `pnpm db:up`)       |
| `pnpm db:migrate`       | Aplica las migraciones                                |
| `pnpm db:generate`      | Genera una migración desde `src/db/schema.ts`         |
| `pnpm openapi`          | Regenera `docs/openapi.json`                          |
| `pnpm bench`            | Benchmark del motor con catálogos sintéticos          |
| `pnpm smoke:agent`      | Recorrido del agente con Gemini real (manual)         |
| `pnpm smoke:companion`  | Acompañamiento con Gemini real (manual)               |
| `pnpm smoke:adaptive`   | Personalización con Gemini real (manual)              |
| `pnpm format`           | Aplica Prettier                                       |
| `pnpm db:down`          | Detiene PostgreSQL y conserva los datos               |
| `pnpm db:logs`          | Logs de PostgreSQL                                    |

Para **borrar** la base de datos local: `docker compose down -v` (irreversible). Las variables
`POSTGRES_*` solo se aplican al crear el volumen por primera vez.

## Evaluación con Gemini (API real)

`pnpm smoke:gemini` pasa los datos **ficticios** de `apps/api/smoke/fixtures` por el mismo extractor
y las mismas reglas que usa la API, y compara el resultado con la verdad conocida. No forma parte de
`pnpm test` ni de CI; hace seis llamadas reales, que pueden tener costo.

1. Crea una clave en <https://aistudio.google.com/apikey>, restringida a la API de Gemini.
2. Abre `.env` en tu editor y añade `GOOGLE_API_KEY=` seguido de la clave.
3. Ejecuta `pnpm smoke:gemini`. Sale con `0` si pasa, `1` si falla y `2` si falta la clave.

No escribas la clave en un comando (queda en el historial del shell), en `.env.example`, en un
issue ni en un chat. `.env` está ignorado por Git; si una clave se expone, revócala.

El modelo por defecto es `gemini-3.5-flash-lite`; se cambia con `GEMINI_MODEL`. En el nivel gratuito,
Google usa los datos para mejorar sus productos: **no envíes datos de estudiantes reales** con él.

## Agente

`POST /api/conversations/{id}/messages` devuelve el texto del agente y, aparte, datos estructurados.
El frontend representa horarios, preferencias, restricciones y advertencias con los datos
estructurados, nunca analizando `reply`; pide aprobación cuando llega `pendingChange` y confirma solo
desde `proposal` con un botón propio ([contrato](docs/plans/HITO_3.md#contrato-para-el-frontend)). Confirmar en CampusMove no
matricula en la UPC.

`pnpm smoke:agent` recorre extracción, conversación y confirmación con Gemini real y datos ficticios
(requiere `pnpm db:up`; usa una base desechable). Espacia los turnos 30 s por la cuota de la clave
gratuita; dura unos 3 minutos. Con esa cuota, varios usuarios a la vez reciben `503`.

## Acompañamiento

Se activa por periodo. `COMPANION_DAILY_BUDGET` limita las evaluaciones proactivas diarias (0 las
detiene). Tras actualizar, ejecuta `pnpm db:migrate`; pg-boss crea su propio esquema al arrancar
([plan](docs/plans/HITO_4.md)).

## Documentación

- [Producto](docs/PRODUCT.md)
- [Arquitectura](docs/ARCHITECTURE.md)
- [Decisiones técnicas](docs/DECISIONS.md)
- [Roadmap](docs/ROADMAP.md)
- Planes y criterios de aceptación: [Hito 0](docs/plans/HITO_0.md), [Hito 1](docs/plans/HITO_1.md), [Hito 2](docs/plans/HITO_2.md), [Hito 3](docs/plans/HITO_3.md), [Hito 4](docs/plans/HITO_4.md), [Hito 5](docs/plans/HITO_5.md)
- [Reglas para agentes y colaboradores](AGENTS.md)
