# Progreso del frontend

Siguiente: Fase 3 (Importar + revisar).
Pantallas: A Calendario · B Importar + revisar · C Panel del agente · D Perfil · E Alternativas. A, B, C y D sirven también al plan alternativo (importar horario ya matriculado); E se recorta primero.

- [x] 0. Setup: Vite + React + TS con pnpm, Biome, Vitest, fuentes, tokens, estructura, `gen:api` + cliente openapi-fetch, mocks, CI.
- [x] 1. Base: rutas (wouter), barra superior, layout responsive, Button, Chip, Tabs, Toast con "Deshacer".
- [x] 2. Calendario (A): fijo/flexible/libre, mover y editar flexibles, deshacer. Decidir técnica de arrastre (D-007).
- [ ] 3. Importar + revisar (B): captura o texto, progreso, tabla editable junto a la captura, avisos de baja confianza.
- [ ] 4. Panel del agente (C): tarjetas Agendar / Cambiar / Descartar.
- [ ] 5. Perfil (D): onboarding corto con "Completar después".
- [ ] 6. Alternativas (E): máximo 3, razones, "Usar este horario".
- [ ] 7. Reemplazar mocks por la API real, pantalla por pantalla.
- [ ] 8. Demo: recorrido completo, accesibilidad, datos de ejemplo creíbles.

## Bitácora
<!-- AAAA-MM-DD · qué se hizo -->
2026-12-24 · Fase 0: setup Vite + React 19 + TS estricto con pnpm@12.21.0, Biome, Vitest, fuentes @fontsource, `tokens.css` y barra superior en `App.tsx`, estructura de carpetas, script `gen:api` y cliente openapi-fetch (`schema.d.ts` placeholder). Pendiente: backend activo para ejecutar `pnpm gen:api`, poblar `src/mocks/` con tipos del schema real y crear `.github/workflows/frontend.yml` (no existe en el repo).
2026-12-25 · Bloque A (Fase 1): `--font` actualizado a `"Inter Variable"`, rutas con `wouter` (`/`, `/importar`, `/perfil`, `/alternativas`, `/ui` solo en DEV), `AppLayout` responsive con panel lateral en escritorio y barra inferior desplegable en ≤768px.
2026-12-25 · Bloque A (cont.): creados `Button`, `Chip`, `Tabs` (flechas), `Toast` (`useToast`, `role="status"`, acción "Deshacer", 5 s) y `EmptyState`, más galería `/ui`. Checks: `pnpm check`, `typecheck`, `test` y `build` OK.
2026-12-25 · Bloque B (modelo y lógica): añadidos `src/types/calendar.ts` (modelo de vista provisional), D-008 en `docs/DECISIONS.md` y mocks ficticios en `src/mocks/calendar.ts` (5 cursos, 2 flexibles, 2 sugerencias, matriz de traslados mock).
2026-12-25 · Bloque B (cont.): funciones puras y tests Vitest en `src/lib/` (`time`, `findOverlaps`, `getFreeSlots`, `checkTransfer`, `historyReducer`). Checks: `pnpm check`, `typecheck`, `test` (20 tests) y `build` OK.
2026-12-25 · Bloque C (Fase 2, parte 1): `WeekCalendar` de solo lectura (LU–SA, 07:00–22:00, filas de 30 min, `tabular-nums`, bordes `--tag-n`, huecos ≥60 min con `getFreeSlots`, tabs de días en ≤768px, sin arrastre por D-007).
2026-12-25 · Bloque C (cont.): `AgentPanel` conectado a `historyReducer` en `App.tsx` con `Agendar` / `Cambiar` (deshabilitado, "Próximamente") / `Descartar` y toast con `Deshacer`. Checks: `pnpm check`, `typecheck`, `test` y `build` OK.
2026-12-25 · Fase 2.2 · Bloque A: campus reales en tipos/mocks (traslados marcados como mock), `DESIGN.md` actualizado ("Uno por contexto; en listas repetidas, secundario") y `D-007` resuelta (pointer events nativos con snap de 30 min; teclado vía formulario). Checks OK.
2026-12-25 · Fase 2.2 · Bloque B: `src/lib/alerts.ts` (+ tests) con `findOverlaps` y `checkTransfer`; borde `--danger` e ícono accesible en bloques afectados y sección condicional "Avisos" en `AgentPanel`. Checks OK.
2026-12-25 · Fase 2.2 · Bloque C: `Dialog` nativo (también en `/ui`), `validateBlock` (+ tests), `BlockForm` y `ScheduleDialog` para crear/editar/eliminar flexibles, ver fijos en solo lectura y ajustar sugerencias (`status: "modificada"`), más atajos `Ctrl/Cmd+Z` y `Shift+Z`. Checks OK.
2026-12-25 · Fase 2.2 · Bloque D: `src/lib/dragMath.ts` (+ tests) y `useBlockDrag` con pointer events nativos (`setPointerCapture`), snap de 30 min, vista previa de cruces/traslados, `Esc` cancela, `--dur` con `prefers-reduced-motion`, toast "Movido" con "Deshacer". Checks OK.
2026-12-25 · Fase 3 · Bloque A: eliminadas etiquetas "N h libres" del calendario (conservando `getFreeSlots` en `src/lib/`), `DESIGN.md` actualizado y arrastre táctil `(pointer: coarse)` restringido al asa (≥44px, `aria-label="Mover bloque"`, `touch-action: none`). Nota: `.agents/rules/ui.md` no existe en el repo. Checks OK.
2026-12-25 · Fase 3 · Bloque B: `.env.example` y `.gitignore` actualizados, `gen:api` con fallback a `http://localhost:5173/openapi.json`. `curl http://localhost:5173/health` no responde en esta VM remota, por lo que `src/api/schema.d.ts` sigue placeholder (sin inventar endpoints). Checks OK.
2026-12-25 · Fase 3 · Bloque C: `src/api/client.ts` (`credentials: 'include'`), `src/api/config.ts` (`VITE_USE_MOCKS`), `src/api/errors.ts` (códigos → textos UI) y helpers puros de `src/api/mappers.ts` (+ tests). Pendiente: tipar contra `schema.d.ts` real tras ejecutar `pnpm gen:api`. Checks OK.
2026-12-25 · Fase 3 · Bloques D y E: pendientes/bloqueados porque `http://localhost:5173/health` no es accesible en esta VM remota y `src/api/schema.d.ts` sigue placeholder (no se inventan endpoints de auth ni de datos).
2026-12-25 · Fase 3 · Bloque F: `suggestionContext.ts` (+ tests), `SuggestionCard` según spec, `Button` variante `soft` (también en `/ui`), verbos `Aceptar`/`Ajustar`/`Descartar` → `Aceptada`/`Ajustada`/`Descartada`, `place` en propuesta fantasma, mocks y `DESIGN.md` actualizados. Checks OK.
