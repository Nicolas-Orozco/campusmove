# Decisiones técnicas

Todas quedan sujetas a la revisión de los supervisores.

## ADR-001 · Monolito modular con un solo paquete

Workspace pnpm con `apps/api`. No se crean paquetes compartidos hasta que exista un segundo
consumidor.

## ADR-002 · Versiones

| Componente | Elegido | Motivo                                                                     |
| ---------- | ------- | -------------------------------------------------------------------------- |
| TypeScript | 6.0     | `typescript-eslint` aún no admite TypeScript 7 (`<6.1.0`)                  |
| Hono       | 4.x     | La 5.0 se publicó el 2026-12-08; se prefiere la línea estable y muy rodada |
| Zod        | 4.x     | Requerido por `@hono/zod-openapi` 1.x                                      |
| Drizzle    | 0.45    | Última estable; la 1.0 sigue en RC                                         |
| Vitest     | 5.x     | Estable desde 2026-09                                                      |

El lockfile fija las versiones exactas.

## ADR-003 · ESM con `tsc`

`module: NodeNext`. El build usa `tsc`; en desarrollo se usa `tsx`, que resuelve los imports con
extensión `.js` hacia los archivos `.ts` (Node no lo hace). El `.env` se carga con `--env-file-if-exists` de Node, sin `dotenv`.

## ADR-004 · PostgreSQL local

`postgres:17-alpine` en Docker Compose, con volumen con nombre y puerto publicado solo en
`127.0.0.1`. La API corre fuera de Docker.

## ADR-005 · Salud y OpenAPI

`GET /health` comprueba la base de datos: `200` si responde, `503` si no. La especificación OpenAPI
3.1 se sirve en `/openapi.json`. No se añadió interfaz visual (Swagger UI o similar) para no sumar
dependencias.

## ADR-006 · Parche de tipos sobre LangGraph

**Problema.** `langchain` trae `@langchain/langgraph`, cuyas declaraciones extienden `ZodType` desde
`zod/v4`. `@asteasolutions/zod-to-openapi` (usado por `@hono/zod-openapi`) extiende la misma
interfaz desde `zod`. Con TypeScript 6, el resultado depende del orden de carga: `.openapi()`
desaparece de los tipos en cuanto algo importa `langchain`. `skipLibCheck` oculta el error de
origen.

**Decisión.** `pnpm patch` que elimina de `zod-registry.d.ts` (y `.d.cts`) las dos extensiones de
LangGraph. Solo cambia tipos, no el código ejecutado.

**Alcance exacto.** Solo se quitan la firma adicional de `register` en `ZodType` (`zod/v4`) y en
`ZodMiniType` (`zod/v4-mini`). El JavaScript instalado es idéntico al publicado.

**Consecuencias.** Sí se pierde precisión de tipos en un caso: `schema.register(registry, meta)` con
el registro de LangGraph devuelve el tipo plano del esquema, sin el tipo de entrada del reducer
(comprobado compilando con y sin parche). Hoy nadie lo usa. **Para estado de LangGraph con reducers,
usar `withLangGraph(schema, meta)`**, que conserva los tipos. El parche está atado a la versión 1.8.2: al actualizar, `pnpm install` avisará y habrá que
rehacerlo o comprobar si ya no hace falta.

**Descartado.** Fijar otra versión de Zod (no lo resuelve con una sola copia), forzar el orden de
importación (frágil) y abandonar `langchain` (pertenece al stack aprobado).

## ADR-007 · Gemini con `@langchain/google`

Es el paquete que LangChain indica como reemplazo de `@langchain/google-genai`, que depende del SDK
`@google/generative-ai`. Está en 0.2.x, así que puede cambiar entre versiones menores.

**Importante:** las imágenes deben enviarse con `new HumanMessage({ contentBlocks: [...] })`. Con
`content`, un bloque `{ type: 'image', mimeType, data }` se envía sin convertir a `inlineData`, sin
error local. Una prueba cubre el formato correcto.

El modelo concreto de Gemini se decide en el hito de importación.

## ADR-008 · Pruebas

Proyectos `unit` (sin base de datos ni red) e `integration` (PostgreSQL real, una base desechable
por archivo). El LLM se simula interceptando `fetch` o con `FakeToolCallingModel`.

## ADR-009 · Lint y formato

ESLint 10 con las reglas `strictTypeChecked` de `typescript-eslint`, y Prettier. ESLint 10 exige
Node `>=22.13`, y su caché arrastra paquetes que exigen `>=22.18` (ver ADR-011).

## ADR-010 · Cadena de suministro

`minimumReleaseAge` de 24 h y `onlyBuiltDependencies` limitado a `esbuild`.

## ADR-011 · Node mínimo 22.18.0

Un solo mínimo para `engines`, CI (22.18.0 y la última 22) y documentación, sin bloqueo automático: con una versión
anterior pnpm solo advierte. El stack aprobado decía `>=22.12`; se sube porque `hookified` y `hashery`
(dependencias de ESLint) declaran `>=22.18`. El código de producción no lo necesita.

## ADR-012 · Aviso de `esbuild` (GHSA-67mh-4wv8-2f99), aceptado

`esbuild` 0.18.20 llega por `drizzle-kit` → `@esbuild-kit`. Como `drizzle-kit` es un peer opcional de
`better-auth`, **también se instala con `pnpm install --prod`** y aparece en `pnpm audit --prod`.

No se carga en runtime (comprobado registrando los módulos cargados al importar la app y sus
librerías), y la vulnerabilidad afecta al servidor `serve` de `esbuild`, que no se usa.

No se fuerza otra versión con `overrides`. `drizzle-kit` 1.0 RC ya no depende de `@esbuild-kit`,
pero exige `drizzle-orm` 1.0 RC. Revisar al publicarse la 1.0 estable o al preparar el despliegue.

## ADR-013 · Monorepo de equipos independientes

Todo lo del backend vive en `backend/`, con su propio workspace pnpm y lockfile. En la raíz quedan
solo README, reglas comunes, `.gitignore`, `.editorconfig` y los workflows. No hay workspace pnpm
raíz, para no imponer herramientas al frontend.

El nombre del proyecto Compose sigue fijado en `campusmove`, así que se reutiliza el volumen
`campusmove_postgres_data` y no se pierden datos al cambiar de carpeta.

El workflow se filtra por rutas. Por decisión de los supervisores, `backend-ci` **no** se marca como
check obligatorio hasta definir con el equipo frontend la estrategia de CI del monorepo: hoy, los PR
que no toquen `backend/` quedarían esperando.

## ADR-014 · Modelo Gemini, timeouts y reintentos

Modelo por defecto: `gemini-3.5-flash-lite`, configurable con `GEMINI_MODEL`.

**Causa del timeout (2026-12-23).** `gemini-3.8-flash` tardó 60 a 68 s en responder un prompt trivial,
también con razonamiento `low`, y más de 150 s con salida estructurada; `flash-lite` respondió en
1,5 s con la misma red y clave. La demora está en el servicio de ese modelo para esta clave; no se
pudo determinar el motivo. Además, el script compartía un único límite de 60 s entre el intento y el
reintento, así que el reintento fallaba al instante.

**Política.** 30 s por intento y hasta 3 intentos, con espera exponencial, solo ante timeout, fallo de
red, 408, 429 o 5xx. Los reintentos internos de LangChain se desactivan (`maxRetries: 0`). Hoy vive
en `apps/api/smoke/`; el Hito 1 decidirá los valores del extractor.

## ADR-015 · Extracción síncrona, sin guardar el material

`POST /api/imports` extrae dentro de la petición (hasta unos 90 s). Con pg-boss habría que guardar
las imágenes en la base de datos. Se persisten solo el borrador y fragmentos breves como fuente.

## ADR-016 · La IA transcribe; el código decide

Gemini devuelve el texto tal como lo lee. Días, horas, modalidad, duplicados y validez se resuelven
con funciones puras. Ante una ambigüedad, el valor queda desconocido y se conserva lo leído.

## ADR-017 · Sesión por cookie y control de origen

Better Auth con correo y contraseña. Las escrituras con un `Origin` que no sea la propia API ni esté
en `FRONTEND_ORIGINS` se rechazan con `403`, porque un formulario `multipart` no pasa por preflight.

## ADR-018 · Límites en memoria

Una extracción simultánea y 20 por hora por estudiante, en memoria del proceso. Si la API pasa a
tener varias instancias, el contador debe ir a PostgreSQL.

## ADR-019 · Nombres en la base de datos

Tablas y columnas en `snake_case` mediante `casing` de Drizzle; en TypeScript, `camelCase`.

## ADR-020 · El motor es un paquete sin dependencias

`@campusmove/scheduling-engine` no conoce HTTP, base de datos ni LLM, para que la API y el futuro
agente lo compartan. La condición de exportación `@campusmove/source` hace que typecheck, pruebas y
`dev` lean su código fuente; la versión compilada usa `dist`.

## ADR-021 · Presupuesto en nodos y poda solo monótona

Un límite de tiempo haría que el resultado dependiera de la máquina. Solo se poda con reglas que un
horario parcial ya incumple para siempre, y por eso los traslados se comprueban entre todos los
pares de actividades del día.

## ADR-022 · Horarios equivalentes agrupados

Las secciones de un curso con el mismo horario, lugar y modalidad son una sola opción. Las cinco
propuestas son así horarios distintos, y las demás secciones se listan como alternativas.

## ADR-023 · El motor se ejecuta en Worker Threads

Es CPU síncrona y bloqueaba la API. Un pool propio y pequeño basta: hilos y cola acotados, y cancelar
significa terminar el hilo. No requiere dependencias ni procesos aparte.

## ADR-024 · Poda por puntuación con cotas por preferencia

Se poda solo si la cota es estrictamente peor que la K-ésima solución, así que el resultado es el de
la búsqueda completa. `freeTime` no tiene cota útil segura y se acota por 1.

## ADR-025 · Un único agente con `createAgent`

Un agente de LangChain con ocho herramientas sobre los servicios del dominio; sin subagentes. Los
límites por turno van en un middleware propio porque los tipos de los de LangGraph no resuelven con
esta combinación de Zod (ver ADR-006). Los hitos siguientes añaden herramientas.

## ADR-026 · Las garantías no dependen del prompt

No existe herramienta de confirmación. Las relajaciones se detectan con código y esperan aprobación
por API. El texto del modelo se contrasta (horas, puntuaciones, confirmaciones, avisos de traslado)
y los horarios se entregan como datos estructurados.

## ADR-027 · Memoria: borrador y mensajes, sin trazas de herramientas

El contexto de un turno es el borrador, si hay búsqueda vigente y los últimos 12 mensajes. No se
guardan llamadas ni razonamiento del modelo, y nada se comparte entre conversaciones.

## ADR-028 · Espacios libres desde la instantánea confirmada

El acompañamiento usa los `freeSlots` que el motor guardó en el horario confirmado. Una sola
definición de «libre», sin recalcular.

## ADR-029 · Elegibilidad determinista antes del modelo

Sin un motivo calculado no se llama a Gemini. Espera, topes por estudiante, presupuesto global y
huella de contexto viven en PostgreSQL y se reservan bajo un cerrojo antes de invocar.

## ADR-030 · pg-boss en el proceso de la API

Cola `stately` con `singletonKey` por estudiante, barrido por cron y reintentos ante fallos
transitorios. El mismo agente atiende chat y evaluaciones; cambia el conjunto de herramientas.

## ADR-031 · Perfil adaptativo calculado, no almacenado

Se deriva al leer de las decisiones explícitas, una evidencia por recomendación, con reglas
deterministas. Evita contadores que se desincronicen. Restablecer guarda un punto de reinicio (`adaptive_reset`): el historial se conserva y deja de
influir.

## ADR-032 · Lo aprendido orienta, no restringe

No cambia la elegibilidad. Ordena espacios, informa al agente sin llamadas extra y ajusta solo la
duración proactiva. La duración estimada la limita por código; la petición del chat no se sobrescribe,
pero respetarla depende del modelo.

## ADR-033 · Las peticiones a Gemini se cuentan en el transporte

`ChatGoogle` recibe un `apiClient` propio que registra cada petición HTTP por origen. Los contadores
del agente solo veían respuestas completas: no los reintentos ni los fallos. Sin tabla ni endpoint:
basta el registro del proceso. Si cambia la librería, `test/unit/model-meter.test.ts` lo detecta.

## ADR-034 · Una evaluación abandonada no activa la espera

Una evaluación «en curso» con más de 10 minutos se trata como un fallo, también para la espera de 3
horas. El tope diario la sigue contando.

## ADR-035 · La demo usa una base propia y la API real

`demo:seed` crea `campusmove_demo` y la llena llamando a la API, con el modelo sustituido donde no se
pida `--live`. Así los datos cumplen las mismas reglas que los reales y el recorrido es una prueba de
punta a punta.

## ADR-036 · La justificación guardada no presume nada del estudiante

El sistema solo conoce el horario, no dónde está ni qué quiere hacer. Además de pedirlo al modelo, el
código exige que la justificación sea condicional y sin afirmaciones de lugar, disponibilidad u
obligación; si no, usa un texto propio. Es una comprobación por patrones, parcial: puede sustituir
frases válidas, y eso se prefiere a lo contrario. No se aplica a `reply`, que sustituir entero por una
frase sería peor que el riesgo.

## ADR-037 · El contexto declarado solo restringe

`student_context` guarda lo que el estudiante dice de sí mismo, validado con los mismos esquemas que
el plan. Sobre el horario confirmado solo resta tiempo (compromisos, descansos y lo que queda fuera de
la disponibilidad declarada): liberar un compromiso quitado exigiría
recalcular traslados y disponibilidad, así que se pide generar y confirmar un horario nuevo. No tiene
texto libre ni herramienta de escritura para el agente. La versión nunca retrocede, para poder
descartar lo generado con un contexto anterior.
