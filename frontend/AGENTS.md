# Frontend — CampusMove

Equipo: Nick. Web app de la hackathon CosmoHacks: horarios universitarios flexibles con Agentic AI para estudiantes de la UPC. También aplican las reglas comunes de `../AGENTS.md`.

## Contexto (léelo solo si la tarea lo necesita)
- Producto: `../backend/docs/PRODUCT.md` (fuente de verdad, solo lectura).
- API: `src/api/schema.d.ts`, generado con `pnpm gen:api` desde el OpenAPI del backend. No lo edites ni leas `../backend/` para deducir tipos.
- Diseño y textos: `docs/DESIGN.md` · valores: `src/styles/tokens.css`.
- Estado y siguiente paso: `docs/PROGRESS.md` · decisiones: `docs/DECISIONS.md`.

## Stack
pnpm · Vite · React 19 · TypeScript estricto · CSS Modules + tokens · wouter (rutas) · openapi-fetch (cliente API) · Biome (lint y formato) · Vitest (solo `src/lib/`) · fuentes con @fontsource.
Sin librerías de UI, de estado global ni de estilos utilitarios.
Comandos: `pnpm dev` · `pnpm check` · `pnpm typecheck` · `pnpm test` · `pnpm build` · `pnpm gen:api`.

## Estructura
`src/api/` cliente y schema · `src/components/` UI reutilizable · `src/screens/` pantallas · `src/lib/` lógica pura con tests (cruces, tiempo libre, traslados, deshacer) · `src/mocks/` datos tipados con el schema · `src/styles/`.

## Reglas
1. Una tarea a la vez. Si toca más de 2 archivos o es ambigua: plan de máximo 5 pasos y espera "ok" (salvo que el prompt diga lo contrario).
2. Cambios mínimos. No reescribas archivos enteros ni refactorices fuera de la tarea.
3. Solo edita `frontend/`.
4. Si la tarea contradice el producto o `docs/DESIGN.md`, avisa en una línea antes de actuar.
5. API: si un endpoint aún no existe, usa `src/mocks/`. Si falta un campo, pregunta; nunca lo inventes ni inventes datos reales de la UPC.
6. No agregues dependencias sin preguntar.
7. No uses el navegador ni capturas para verificar salvo pedido.
8. Al cerrar una tarea: 1–3 líneas en la bitácora de `docs/PROGRESS.md`; decisiones de arquitectura en `docs/DECISIONS.md`.

## Código
- Componentes ≤150 líneas, uno por archivo. Código en inglés, textos de UI en español.
- Solo variables de `tokens.css`: nada de colores, fuentes ni radios sueltos.
- HTML semántico, `label` en cada input, foco visible, touch ≥44px, funciona desde 360px.
- Variables de entorno solo con prefijo `VITE_` y documentadas en `.env.example`.

## Respuestas
- Español, directo, sin saludos ni repetir el pedido.
- Tras un cambio: archivos tocados (una línea cada uno) + cómo probarlo.
- Decisiones no obvias: una línea. Riesgos fuera de la tarea: menciónalos, no los arregles.
- No pegues archivos completos tras editarlos.
- Cierra con un mensaje de commit (Conventional Commits). Nick hace commit y push.
