# CLAUDE.md

Las reglas del backend están en AGENTS.md y aplican íntegras:

@AGENTS.md

## Referencia rápida

- Comandos: `pnpm db:up`, `pnpm dev`, `pnpm check` (ver `README.md`).
- Código: `apps/api/src`; módulos de dominio en `src/modules/<nombre>`.
- Trampas conocidas: parche de tipos de LangGraph (ADR-006) y bloques multimodales con
  `contentBlocks` (ADR-007), en `docs/DECISIONS.md`.
