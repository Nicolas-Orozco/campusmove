# Decisiones del frontend

**D-001 Calendario primero.** Lo usan ambos planes; si la generación de horarios falla, la demo sigue en pie.
**D-002 Lo libre es ausencia de bloques.** La UI no lo rellena ni lo trata como error. Si la API lo modela distinto, se adapta la vista, no el principio.
**D-003 Contrato = OpenAPI del backend.** Tipos generados con openapi-typescript (`src/api/schema.d.ts`, versionado) y cliente openapi-fetch. Mocks tipados con esos tipos mientras un endpoint no exista. Descartado: tipos escritos a mano.
**D-004 Diseño Linear, solo oscuro.** Un acento (`--primary`) para acciones y agente; colores de curso solo como borde de 3px.
**D-005 Stack liviano.** Vite (arranque y HMR instantáneos) + React 19 (lo que Nick domina y lo que los modelos conocen mejor: menos errores y tokens) + TS estricto + CSS Modules (los tokens ya son el sistema). wouter (~2 KB) para rutas, Biome (lint y formato en una sola herramienta rápida), Vitest (nativo de Vite), pnpm, fuentes con @fontsource (la demo no depende del wifi). Descartado: Next.js (SSR innecesario), Tailwind (duplica tokens), librerías de UI, Redux/Zustand, TanStack Query (por ahora).
**D-006 Todo en `frontend/`.** Docs, reglas del agente y env del frontend viven en su carpeta, según `../AGENTS.md`. Workspace de Antigravity: `frontend/`.
**D-007 Arrastre.** Pointer events nativos con snap de 30 min; teclado y accesibilidad vía formulario. (Descartado: dnd-kit por peso y porque no aporta sobre una grilla fija de 30 min.)
**D-008 Modelo de vista provisional.** Modelo de vista provisional en `src/types/`, separado del schema de la API; se mapeará en `src/api/` cuando existan los endpoints.

<!-- **D-00X Título.** Decisión. Por qué. (Descartado: …) -->
