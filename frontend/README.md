# frontend

Interfaz web de CampusMove. Todos los comandos se ejecutan desde `frontend/`.

Requisitos: Node 24 LTS y pnpm.

```bash
cp .env.example .env
pnpm install
pnpm dev        # desarrollo
pnpm gen:api    # regenera src/api/schema.d.ts (backend en ejecución)
pnpm check      # Biome
pnpm test       # Vitest
pnpm build
```

Diseño: [docs/DESIGN.md](docs/DESIGN.md) · Progreso: [docs/PROGRESS.md](docs/PROGRESS.md) · Decisiones: [docs/DECISIONS.md](docs/DECISIONS.md)
