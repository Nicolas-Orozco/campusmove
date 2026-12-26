# Arquitectura

Monolito modular, local-first y portable a producción: un proceso Node.js y una base PostgreSQL.

## Estado actual (Hito 5)

```text
packages/scheduling-engine/   motor de horarios: TypeScript puro, sin dependencias
apps/api/
  src/
    server.ts, app.ts        arranque, composición, CORS, errores y sesión
    config/, lib/            entorno, errores, reintentos
    db/                      esquema Drizzle, pool y migraciones
    modules/auth/            Better Auth
    modules/enrollment-import/
      input.ts               límites y tipo de archivo
      extractor.ts           única llamada a Gemini
      normalize, dedupe, validate   reglas deterministas, sin red ni base de datos
      service.ts, repository.ts     casos de uso y persistencia
      routes.ts              contrato HTTP
    modules/scheduling/      contrato, caso de uso, Worker Threads, búsquedas y confirmación
    modules/agent/           agente único: herramientas, borrador, conversaciones
    modules/companion/       espacios libres, pendientes, recomendaciones y colas de pg-boss
    modules/context/         contexto personal declarado y sus efectos
    modules/health/
  drizzle/                   migraciones SQL
  smoke/                     evaluación con Gemini real
  test/                      unit, integration, support
```

pg-boss ejecuta las evaluaciones proactivas dentro del proceso de la API.

## Diseño previsto

Lo siguiente es la guía para los próximos hitos; cada carpeta se crea cuando tenga código.

```mermaid
flowchart LR
  FE[Frontend] -->|HTTP + OpenAPI| API[Hono]
  API --> AUTH[auth]
  API --> IMP[enrollment-import]
  API --> SCH[scheduling]
  API --> AG[agent]
  IMP -->|extracción| GEM[Gemini]
  AG -->|razonamiento| GEM
  AG -->|herramientas| SCH
  AG --> REC[recommendations]
  JOBS[pg-boss] --> IMP
  JOBS --> REC
  AUTH --> DB[(PostgreSQL)]
  IMP --> DB
  SCH --> DB
  REC --> DB
  JOBS --> DB
```

| Módulo              | Responsabilidad                                              |
| ------------------- | ------------------------------------------------------------ |
| `auth`              | Sesiones con Better Auth                                     |
| `enrollment-import` | Extracción, validación, deduplicación y confirmación         |
| `scheduling`        | Motor determinista, restricciones, preferencias, horarios    |
| `agent`             | Orquestación con LangChain; solo actúa mediante herramientas |
| `recommendations`   | Generación y estado de las recomendaciones                   |

## Reglas de dependencia

- Cada módulo vive en `src/modules/<nombre>` y expone funciones de servicio; no se leen tablas de
  otro módulo directamente.
- El núcleo del motor (`packages/scheduling-engine`) es código puro: sin base de datos, red, reloj ni LLM. La misma entrada produce
  la misma salida, con desempates estables. Es el principal objetivo de fast-check.
- Las herramientas del agente llaman a los mismos servicios que la API y aplican las mismas reglas
  de autorización. El agente no escribe en la base de datos por su cuenta.
- La autorización sobre horarios confirmados se exige en el servicio, no en el prompt: el agente
  crea una propuesta y solo una acción autenticada del estudiante la aplica.
- Las recomendaciones distinguen, como mínimo, pendiente, aceptada, rechazada e ignorada.

## Operación

- Configuración solo por variables de entorno, validadas al arrancar.
- pg-boss usa la misma base PostgreSQL; no hay Redis.
- Portabilidad: sin dependencias de un proveedor. Railway es una opción futura.
