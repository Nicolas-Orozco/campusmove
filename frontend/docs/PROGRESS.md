# Progreso del frontend

Siguiente: Fase 1 (antes, regenerar `src/api/schema.d.ts` con `pnpm gen:api`, poblar `src/mocks/` y añadir `.github/workflows/frontend.yml`).
Pantallas: A Calendario · B Importar + revisar · C Panel del agente · D Perfil · E Alternativas. A, B, C y D sirven también al plan alternativo (importar horario ya matriculado); E se recorta primero.

- [x] 0. Setup: Vite + React + TS con pnpm, Biome, Vitest, fuentes, tokens, estructura, `gen:api` + cliente openapi-fetch, mocks, CI.
- [ ] 1. Base: rutas (wouter), barra superior, layout responsive, Button, Chip, Tabs, Toast con "Deshacer".
- [ ] 2. Calendario (A): fijo/flexible/libre, mover y editar flexibles, deshacer. Decidir técnica de arrastre (D-007).
- [ ] 3. Importar + revisar (B): captura o texto, progreso, tabla editable junto a la captura, avisos de baja confianza.
- [ ] 4. Panel del agente (C): tarjetas Agendar / Cambiar / Descartar.
- [ ] 5. Perfil (D): onboarding corto con "Completar después".
- [ ] 6. Alternativas (E): máximo 3, razones, "Usar este horario".
- [ ] 7. Reemplazar mocks por la API real, pantalla por pantalla.
- [ ] 8. Demo: recorrido completo, accesibilidad, datos de ejemplo creíbles.

## Bitácora
<!-- AAAA-MM-DD · qué se hizo -->
2026-12-24 · Fase 0: setup Vite + React 19 + TS estricto con pnpm@12.21.0, Biome, Vitest, fuentes @fontsource, `tokens.css` y barra superior en `App.tsx`, estructura de carpetas, script `gen:api` y cliente openapi-fetch (`schema.d.ts` placeholder). Pendiente: backend activo para ejecutar `pnpm gen:api`, poblar `src/mocks/` con tipos del schema real y crear `.github/workflows/frontend.yml` (no existe en el repo).
