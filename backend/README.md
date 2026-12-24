# CampusMove · backend

Backend de CampusMove, un MVP para la hackathon CosmoHacks: un sistema agéntico que genera horarios
universitarios flexibles a partir de las secciones disponibles en matrícula (inicialmente, pregrado
de la UPC) y acompaña al estudiante durante el semestre.

**Estado:** Hito 0 (base técnica). Solo existen `GET /health` y la especificación OpenAPI.

## Requisitos

- Node.js 22 LTS, `>=22.18` (con versiones anteriores, pnpm solo advierte).
- pnpm 10.22.0 (`corepack enable` usa la versión fijada en `package.json`).
- Docker con Docker Compose, con el daemon en ejecución.

No se necesita ninguna API key: ningún comando del Hito 0 llama a un LLM.

## Puesta en marcha

Todos los comandos se ejecutan desde `backend/`.

```sh
cd backend
pnpm install --frozen-lockfile
cp .env.example .env      # solo la primera vez
pnpm db:up                # PostgreSQL 17 en 127.0.0.1:5432
pnpm dev                  # API en http://127.0.0.1:3000
```

En otra terminal:

```sh
curl -i http://127.0.0.1:3000/health
curl http://127.0.0.1:3000/openapi.json
```

`/health` responde `200` si la base de datos contesta y `503` si no.

Si el puerto 5432 está ocupado, cambia `POSTGRES_PORT` **y** el puerto de `DATABASE_URL` en `.env`.

## Comandos

| Comando                 | Qué hace                                            |
| ----------------------- | --------------------------------------------------- |
| `pnpm dev`              | API con recarga automática                          |
| `pnpm build`            | Compila a `apps/api/dist`                           |
| `pnpm start`            | Ejecuta la versión compilada                        |
| `pnpm check`            | Formato, lint, typecheck, build y todas las pruebas |
| `pnpm test`             | Pruebas unitarias (sin base de datos ni red)        |
| `pnpm test:integration` | Pruebas de integración (requieren `pnpm db:up`)     |
| `pnpm format`           | Aplica Prettier                                     |
| `pnpm db:down`          | Detiene PostgreSQL y conserva los datos             |
| `pnpm db:logs`          | Logs de PostgreSQL                                  |

Para **borrar** la base de datos local: `docker compose down -v` (irreversible). Las variables
`POSTGRES_*` solo se aplican al crear el volumen por primera vez.

## Smoke test de Gemini (API real)

Prueba manual de extracción desde texto, imagen y ambos, con los datos **ficticios** de
`apps/api/smoke/`. No forma parte de `pnpm test` ni de CI; hace tres llamadas reales, que pueden
tener costo.

1. Crea una clave en <https://aistudio.google.com/apikey>, restringida a la API de Gemini.
2. Abre `.env` en tu editor y añade `GOOGLE_API_KEY=` seguido de la clave.
3. Ejecuta `pnpm smoke:gemini`. Sale con `0` si pasa, `1` si falla y `2` si falta la clave.

No escribas la clave en un comando (queda en el historial del shell), en `.env.example`, en un
issue ni en un chat. `.env` está ignorado por Git; si una clave se expone, revócala.

El modelo por defecto es `gemini-3.5-flash-lite`; se cambia con `GEMINI_MODEL`. En el nivel gratuito,
Google usa los datos para mejorar sus productos: **no envíes datos de estudiantes reales** con él.

## Documentación

- [Producto](docs/PRODUCT.md)
- [Arquitectura](docs/ARCHITECTURE.md)
- [Decisiones técnicas](docs/DECISIONS.md)
- [Roadmap](docs/ROADMAP.md)
- [Plan y criterios de aceptación del Hito 0](docs/plans/HITO_0.md)
- [Reglas para agentes y colaboradores](AGENTS.md)
