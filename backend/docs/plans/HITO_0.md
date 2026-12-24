# Hito 0 · Base técnica

**Aprobado por los supervisores.**

## Plan

1. Inspeccionar el repositorio y partir de `main` (un commit inicial con `README.md`).
2. Fijar versiones compatibles e inicializar el workspace.
3. API mínima, entorno y PostgreSQL local.
4. Pruebas de compatibilidad, lint, formato y CI.
5. Documentación y verificación.

## Criterios de aceptación

| Criterio                                                 | Verificación local (2026-12-23)    |
| -------------------------------------------------------- | ---------------------------------- |
| `pnpm install --frozen-lockfile` funciona                | Cumple                             |
| PostgreSQL 17 arranca sano y conserva datos al recrearse | Cumple                             |
| `GET /health` responde 200, y 503 sin base de datos      | Cumple                             |
| `/openapi.json` documenta `/health`                      | Cumple                             |
| Formato, lint, typecheck y build sin errores             | Cumple                             |
| Pruebas unitarias sin red ni API key                     | Cumple (16)                        |
| Integración: Drizzle, pg-boss, Better Auth               | Cumple (6)                         |
| LangChain + Gemini: texto e imagen, salida estructurada  | Cumple **con respuesta simulada**  |
| Agente LangChain ejecuta una herramienta                 | Cumple con modelo falso            |
| `pnpm check` en Node 22.18.0 (mínimo)                    | Cumple                             |
| Smoke test de Gemini real (texto, imagen y ambos)        | Cumple con `gemini-3.5-flash-lite` |
| Workflow de CI en GitHub Actions                         | Se verifica en el pull request     |

## Riesgos y pendientes

- Gemini solo se probó con tres casos ficticios y muy limpios: falta medir calidad, cuotas y latencia
  con capturas reales anonimizadas.
- El esquema de Better Auth de las pruebas es mínimo; el definitivo se genera al integrar `auth`.
- CORS y cookies dependen del origen del frontend, aún sin definir.
- Parche de tipos de LangGraph: reduce el tipado de `.register()` (ADR-006).
- Aviso moderado de `esbuild`: se instala también en producción, pero no se carga (ADR-012).
- Las imágenes de matrícula pueden contener datos personales que se enviarán a Gemini. Antes de usar
  datos reales hay que definir consentimiento y retención (en Perú, Ley 29733).

## Smoke test real (2026-12-23)

Tiempos totales por caso, incluidos los reintentos (no hizo falta ninguno con `flash-lite`).

| Modelo                  | Texto        | Imagen       | Imagen y texto | Resultado |
| ----------------------- | ------------ | ------------ | -------------- | --------- |
| `gemini-3.8-flash`      | timeout 60 s | timeout 60 s | timeout 60 s   | 0 de 3    |
| `gemini-3.5-flash-lite` | 4,2 s        | 3,5 s        | 3,8 s          | 3 de 3    |
| `gemini-3.5-flash-lite` | 1,4 s        | 1,7 s        | 1,8 s          | 3 de 3    |
| `gemini-3.5-flash-lite` | 3,1 s        | 2,9 s        | 2,3 s          | 3 de 3    |

Las dos primeras filas usan el script anterior (límite compartido de 60 s); las otras, el actual. La
causa del timeout está en ADR-014.
