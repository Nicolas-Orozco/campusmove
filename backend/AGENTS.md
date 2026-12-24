# Reglas del backend

Se suman a las de `../AGENTS.md`. Las rutas y comandos son relativos a `backend/`. Antes de cambiar algo, lee
`docs/PRODUCT.md`, `docs/ARCHITECTURE.md` y `docs/DECISIONS.md`.

## Alcance

- Esta carpeta contiene el backend. El frontend es de otro desarrollador: no implementes ni
  decidas su stack.
- Trabaja solo en el hito aprobado (`docs/ROADMAP.md`). Al terminarlo, detente y espera revisión.
- No hagas push ni merge sin autorización.

## Stack aprobado

TypeScript strict, Node.js 22 (>=22.18), pnpm workspaces, Hono, Zod, OpenAPI, PostgreSQL 17,
Drizzle ORM, node-postgres, LangChain.js, Gemini, pg-boss, Better Auth, Vitest, fast-check, Docker
Compose y GitHub Actions. Railway es una opción futura.

**Prohibido sin aprobación:** Supabase, Trigger.dev, Redis, microservicios o cualquier tecnología
nueva. Si algo del stack resulta incompatible, detente y presenta alternativas.

## Invariantes del producto

- El agente nunca modifica un horario confirmado sin autorización explícita del estudiante.
- Ignorar una recomendación no equivale a rechazarla.
- La optimización de horarios es determinista y no la decide el LLM.
- Lo que extrae el LLM no es un dato válido hasta que se valida y el estudiante lo confirma.

## Código

- Sin abstracciones prematuras ni dependencias innecesarias.
- Identificadores en inglés; documentación y mensajes al usuario en español.
- Esquemas Zod en los límites del sistema (HTTP, entorno, salidas del LLM).
- Nunca registres ni subas API keys, credenciales o datos personales. Cada variable nueva va en
  `.env.example` con un valor ficticio.

## Pruebas

- `pnpm check` debe pasar antes de entregar. No declares resultados que no hayas ejecutado.
- Ninguna prueba automatizada llama a un LLM real ni necesita API key. `pnpm smoke:gemini` es
  manual y usa solo datos ficticios.
- Con fast-check, usa siempre `await fc.assert(...)`.
- Las pruebas de integración usan bases de datos desechables, nunca la de desarrollo.
