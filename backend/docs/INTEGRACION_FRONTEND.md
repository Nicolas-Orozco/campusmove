# Guía de integración para el frontend

Revisada contra la rama `frontend1` en `f02a29d` (solo lectura; no se modificó nada en `frontend/`).

**Contrato:** [openapi.json](openapi.json), igual al que sirve `GET /openapi.json`. Esta guía explica
lo que el contrato no dice.

## Puesta en marcha

En `backend/.env` (ver [`.env.example`](../.env.example)):

| Variable           | Valor para desarrollo   | Para qué                                        |
| ------------------ | ----------------------- | ----------------------------------------------- |
| `FRONTEND_ORIGINS` | `http://localhost:5173` | **Obligatoria.** Viene comentada en el ejemplo  |
| `BETTER_AUTH_URL`  | `http://localhost:3000` | Debe coincidir con la URL y el puerto de la API |
| `GOOGLE_API_KEY`   | la clave, nunca en Git  | Importación, chat y sugerencias                 |

En el frontend: `VITE_API_URL=http://localhost:3000`. Usa `localhost` en ambos lados: mezclarlo con
`127.0.0.1` hace que el navegador no envíe la cookie.

## Sesión, cookies y CORS

- La sesión es la cookie `better-auth.session_token`: `HttpOnly`, `SameSite=Lax`, 7 días. No hay
  token que guardar en el navegador.
- **Todas las peticiones necesitan `credentials: 'include'`.**
- CORS solo cubre `/api/*` y solo para `FRONTEND_ORIGINS`. Las escrituras con otro `Origin` reciben
  `403 forbidden_origin`.
- Frontend y API en dominios distintos necesitarán otra política de cookies: se decide en el Hito 7.

```ts
export const api = createClient<paths>({ baseUrl, credentials: 'include' });
```

```ts
// Importación: es `multipart/form-data`, no JSON.
const form = new FormData();
if (text) form.set('text', text);
for (const image of images) form.append('images', image);
await api.POST('/api/imports', { body: {}, bodySerializer: () => form });
```

`pnpm gen:api` funciona con el contrato actual (probado con `openapi-typescript` 7.10.1: 27 rutas).

## Flujos

```text
Cuenta        POST /api/auth/sign-up/email | sign-in/email   GET /api/auth/get-session
Importar      POST /api/imports                    -> borrador + issues (puede tardar 90 s)
              PUT  /api/imports/{id}/draft         { version, draft }
              POST /api/imports/{id}/confirm       { version }        -> { catalogId }
Horario       POST /api/conversations              { catalogId }
              POST /api/conversations/{id}/messages { content }       -> Turn
              POST /api/schedules/confirm          { runId, rank }    -> ConfirmedSchedule
              GET  /api/schedules/confirmed                           -> { schedules }
Acompañar     PUT  /api/companion                  { enabled, periodStart, periodEnd }
              POST /api/tasks                      { title, dueDate?, estimatedMinutes?, priority? }
              POST /api/companion/open             al abrir la aplicación
              GET  /api/recommendations
              POST /api/recommendations/{id}/decision
              GET, DELETE /api/companion/profile
```

- **Confirmar exige un `runId` del chat** (`Turn.run.id`). `POST /api/schedules/generate` calcula
  alternativas pero no las guarda ni devuelve `runId`.
- Al confirmar: `409 travel_unverified` pide `acceptUnverifiedTravel`; `409 confirmed_exists` pide
  `replaces` con `details.activeId`.
- `POST /api/companion/open` responde enseguida con lo que ya hay; la sugerencia nueva se genera en
  segundo plano. Vuelve a pedir `GET /api/recommendations` a los pocos segundos.

## Qué datos son fiables

- **Horarios:** `run.result`, `GET /api/schedule-runs/{id}` y `GET /api/schedules/confirmed`.
- **Recomendaciones:** `recommendations` del turno y `GET /api/recommendations`.
- **`notices` debe mostrarse siempre al estudiante**: avisa de traslados sin verificar, cambios
  pendientes de aprobación, búsquedas incompletas y propuestas que no se registraron.
- `reply` es texto del modelo. No extraigas de él horas, secciones ni sugerencias; puede dar por
  hecha una propuesta que no se guardó.
- En el calendario, `confirmed.alternative.sections[].section.sessions[]` son las clases y
  `confirmed.input.commitments` los compromisos. Una sesión puede ser asíncrona o no tener día u hora.
- Las recomendaciones tienen fecha concreta: no se repiten cada semana.
- Los espacios libres son tramos sin clases ni compromisos registrados. No los presentes como
  «estás libre», ni asumas dónde está el estudiante.
- Cerrar o ignorar una recomendación **no** debe enviar `dismiss`: ignorar es neutral.

## Contexto personal

```text
GET    /api/context   -> { context, version, updatedAt, conflicts, reoptimization }
PUT    /api/context   { version, context }   sustituye TODO; devuelve lo mismo que GET
DELETE /api/context   borra lo declarado
```

`availability` recorta los espacios para sugerencias: fuera de ella no se sugiere, modifica ni acepta.
**Omite el campo si el estudiante no la declaró**; `[]` significa que no tiene ningún momento
disponible y deja de haber sugerencias.

`version` es `0` si nunca se guardó. Envía la que leíste; `409 version_conflict` obliga a recargar.
Como `PUT` sustituye, envía el objeto completo. Un campo ausente significa «no declarado»; una lista
vacía, «no tengo».

| Campo de `context`                        | Valores                                                                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `availability`, `protectedBlocks`         | `[{ day, start, end }]`, máximo 50                                                                                        |
| `commitments`                             | `[{ day, start, end, place? }]`                                                                                           |
| `travelTimes`, `homePlace`, `remotePlace` | Como en generar horarios; **mismos nombres** que el catálogo                                                              |
| `preferences`                             | Las 6 de generar horarios, una por tipo                                                                                   |
| `activities`                              | Por `study`, `rest`, `physical`, `leisure`, `food`, `social`, `personal`: `{ interest: "yes" o "no", minutes? (15–240) }` |
| `afterLastClass`                          | `go_home`, `study`, `rest`, `physical`, `leisure`, `social`, `varies`                                                     |

No hay campos de texto libre; uno desconocido responde `400`.

Lo que la pantalla debe mostrar:

- «Guardar no cambia tu horario confirmado».
- Si una clase queda fuera de `availability`, se informa en `reoptimization.reasons` (la nombra),
  no en `conflicts`: muestra los motivos aunque `conflicts` esté vacío.
- `reoptimization.reasons` cuando `needed`, y cada `conflicts` (`day`, `start`, `end`, `block`,
  `classLabel`, `classStart`, `classEnd`). Para un horario nuevo se genera, se confirma y se envía
  `replaces`.
- Intereses como opcionales, sin sugerir que hay que completarlos.
- El perfil aprendido (`/api/companion/profile`), aparte y en solo lectura.

`Recommendation.kind` tiene valores nuevos: `physical`, `food`, `social`, `personal`. Para
`POST /api/schedules/generate`, rellena el formulario con este contexto: el backend no lo hace solo.
Regenera los tipos con `pnpm gen:api`.

## Discrepancias con `frontend1`

| #   | Frontend hoy                                             | Backend                                                                      | Qué hacer                                                                      |
| --- | -------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 1   | `api/client.ts` sin `credentials`                        | Sesión por cookie                                                            | Añadir `credentials: 'include'`; sin eso todo es `401`                         |
| 2   | No hay registro ni inicio de sesión                      | Casi todo exige sesión                                                       | Pantalla mínima de acceso                                                      |
| 3   | Crear, mover, editar y borrar bloques flexibles          | **No hay endpoint para guardarlos**                                          | Ver abajo                                                                      |
| 4   | "Deshacer" tras Agendar o Descartar                      | `dismiss` es definitivo; no hay deshacer                                     | Enviar la decisión al cerrarse el aviso                                        |
| 5   | "Cambiar" agenda el bloque ajustado                      | `modify` cambia hora o duración, **no acepta**                               | Enviar `modify` y luego `accept`                                               |
| 6   | Estados `pending`, `accepted`, `dismissed`, `modificada` | `active`, `accepted`, `dismissed`, `cancelled`, `expired`, `obsolete`        | Mapear; ocultar las tres últimas                                               |
| 7   | Sugerencia con `day`, `end`, `courseCode`                | `date`, `start`, `end`, `minutes`; sin curso                                 | Derivar el día de `date`                                                       |
| 8   | Días `LU`…`SA`                                           | `lunes`…`domingo`, sin tildes                                                | Mapear e incluir domingo                                                       |
| 9   | Sedes como lista cerrada (`san-isidro`)                  | Texto libre del catálogo ("San Isidro")                                      | Usar el texto tal cual                                                         |
| 10  | Matriz de traslados fija y ficticia                      | `travelTimes` lo declara el estudiante                                       | Pedirlos con los nombres del catálogo (se ignora un «Sede» o «Campus» inicial) |
| 11  | Alertas de cruce y traslado calculadas en el cliente     | `travelVerified` y `warnings`                                                | Priorizar lo del backend                                                       |
| 12  | "Alternativas": máximo 3                                 | Hasta 5                                                                      | Mostrar las 3 primeras o pedir `maxResults: 3`                                 |
| 13  | Perfil con preferencias propias                          | `/api/context` guarda lo declarado; `/api/companion/profile` es lo aprendido | Usar ambas en la pantalla de perfil                                            |
| 14  | Calendario 07:00–22:00                                   | Sin ese límite                                                               | Comprobar clases fuera del rango                                               |

**Sobre la 3 (la más importante).** El backend solo guarda compromisos como entrada de la
optimización. Los bloques que el estudiante cree en el calendario se perderían al recargar y el
agente no los conocería. Opciones sin ampliar el backend: (a) quitar la edición en el MVP, o (b)
tratarlos como compromisos antes de optimizar. Guardarlos exigiría una funcionalidad nueva, que no
está autorizada.

Otros: `ImportScreen`, `ProfileScreen` y `AlternativesScreen` aún están vacías; el frontend usa Node
24 y pnpm 12, y el backend Node 22 y pnpm 10 (carpetas independientes).

## Errores y límites

Formato: `{ "error": { "code", "message", "details?" } }`; `message` está en español y se puede
mostrar. Las rutas `/api/auth/*` responden `{ "code", "message" }`.

| Operación        | Límite por estudiante               | Errores a tratar                                    |
| ---------------- | ----------------------------------- | --------------------------------------------------- |
| Importar         | 20/h; 5 imágenes, 20 000 caracteres | `429`, `503`, `504`                                 |
| Generar horarios | 1 a la vez, 60/h                    | `429`, `503`, `504`                                 |
| Chat             | 1 a la vez, 40/h                    | `429`, `503 agent_unavailable`, `504 agent_timeout` |

Un turno de chat fallido no guarda nada: se puede reenviar.
