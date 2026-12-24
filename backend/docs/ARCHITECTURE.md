# Arquitectura

Monolito modular, local-first y portable a producción: un proceso Node.js y una base PostgreSQL.

## Estado actual (Hito 0)

```text
apps/api/
  src/
    server.ts            arranque y apagado ordenado
    app.ts               composición de la app Hono y OpenAPI
    config/env.ts        validación del entorno con Zod
    db/pool.ts           pool de node-postgres
    modules/health/      GET /health
  test/
    unit/                sin base de datos ni red
    integration/         contra PostgreSQL 17
    support/             bases desechables y esquemas de prueba
```

LangChain, Gemini, Drizzle, pg-boss y Better Auth están instalados y verificados con pruebas, pero
**todavía no están conectados a la aplicación**.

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
- El núcleo del motor es código puro: sin base de datos, red, reloj ni LLM. La misma entrada produce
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
