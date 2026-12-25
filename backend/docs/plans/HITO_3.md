# Hito 3 · CampusMove Agent: planificación agéntica

**Aprobado por los supervisores para el MVP (2026-12-24).**

El estudiante conversa, define preferencias, genera horarios con el motor del Hito 2, los refina y
confirma el que elige. **Un único agente** (LangChain.js + Gemini), sin subagentes ni personalidades.
Los hitos siguientes le añadirán herramientas.

## Principio

El modelo interpreta y explica. Todo lo que puede hacer daño se garantiza con código, no con el
prompt.

| Garantía                            | Mecanismo                                                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| No confirma ni sustituye horarios   | No existe herramienta para ello; solo una petición autenticada del estudiante                                 |
| No relaja restricciones             | Una relajación queda pendiente hasta que el estudiante la aprueba por API                                     |
| No inventa horarios ni puntuaciones | Las alternativas salen del motor y la API las devuelve desde los datos, no desde el texto del modelo          |
| El texto no contradice los datos    | Una respuesta con horas o puntuaciones que no estén en las fuentes, o que diga haber confirmado, se sustituye |
| No accede a datos ajenos            | Las herramientas reciben `userId` y catálogo del servidor; el modelo no puede elegirlos                       |
| Sin SQL, archivos ni red            | Solo existen las herramientas de la tabla siguiente                                                           |

## Arquitectura

```text
apps/api/src/modules/
  agent/
    plan.ts          borrador de preferencias y detección de relajaciones (puro)
    tools.ts         herramientas sobre los servicios del dominio
    runner.ts        createAgent de LangChain y sus límites
    grounding.ts     comprobación determinista de la respuesta
    service.ts       turnos de conversación y persistencia
    routes.ts        contrato HTTP
  scheduling/
    runs.ts          búsquedas guardadas y confirmación (sin LLM)
```

El agente llama a `SchedulingService` (mismo motor, mismo pool de hilos y mismo límite por
estudiante) y a `ImportService.getCatalog`. La API determinista no cambia.

## Herramientas

| Herramienta            | Función                                                       | Escribe                |
| ---------------------- | ------------------------------------------------------------- | ---------------------- |
| `get_catalog`          | Cursos; con `courseId`, sus secciones y sesiones              | No                     |
| `get_plan`             | Cursos, disponibilidad, compromisos, preferencias, pendientes | No                     |
| `update_plan`          | Sustituye los campos enviados del borrador                    | Borrador (o pendiente) |
| `optimize_schedules`   | Ejecuta el motor                                              | La búsqueda            |
| `get_alternatives`     | Alternativas de la última búsqueda                            | No                     |
| `compare_alternatives` | Diferencias calculadas entre dos o más                        | No                     |
| `get_free_time`        | Espacios libres de una alternativa                            | No                     |
| `propose_confirmation` | Señala la elegida para que el estudiante la confirme          | La propuesta, nada más |

Los argumentos se validan con Zod; un argumento inválido vuelve al modelo como error.

## Relajaciones

Aplicar un cambio directamente solo es posible si no puede admitir ningún horario que antes se
rechazaba. Requieren aprobación: ampliar disponibilidad; quitar o reducir compromisos, bloques,
traslados o `remotePlace`; quitar un curso o ampliar sus modalidades; y quitar, volver flexible o
suavizar una preferencia obligatoria. Quitar `homePlace` con `freeTime` obligatoria también. Añadir o
endurecer se aplica al momento. Si un cambio mezcla ambas cosas, queda entero pendiente.

## Persistencia

| Tabla                  | Contenido                                                                        |
| ---------------------- | -------------------------------------------------------------------------------- |
| `conversation`         | estudiante, catálogo, borrador, `plan_revision`, pendiente, propuesta, `version` |
| `conversation_message` | rol, texto, avisos, búsqueda asociada                                            |
| `schedule_run`         | entrada y resultado completos de una búsqueda, revisión, `superseded_at`         |
| `confirmed_schedule`   | copia de la alternativa y su entrada, `active` o `replaced`                      |
| `catalog_session`      | nueva columna `modality` (nula en catálogos anteriores)                          |

- Un turno se guarda entero al terminar o no se guarda. Si la conversación cambió entretanto, `409`.
- No se guardan mensajes de herramientas ni razonamiento del modelo. El contexto de cada turno es el
  borrador, el resumen de la última búsqueda y los 12 últimos mensajes.
- No hay memoria entre conversaciones: nada se infiere como preferencia permanente.
- Borrar una importación borra sus conversaciones y búsquedas; los horarios confirmados se conservan.
- Como máximo un horario `active` por estudiante.

## Modalidad por sesión

`presencial`, `virtual` o `null`. El extractor solo la transcribe si la fuente la indica para esa
sesión. Catálogos y borradores anteriores quedan en `null`, y el motor aplica la regla del Hito 2
(sección, o aula que diga expresamente que es a distancia).

## Contratos

Todas exigen sesión; lo ajeno responde `404`.

| Método y ruta                                           | Función                                        |
| ------------------------------------------------------- | ---------------------------------------------- |
| `POST /api/conversations`                               | `{ catalogId }` → conversación                 |
| `GET /api/conversations`, `GET /api/conversations/{id}` | Lista; detalle con mensajes y borrador         |
| `POST /api/conversations/{id}/messages`                 | `{ content }` → turno                          |
| `POST /api/conversations/{id}/changes/{changeId}`       | `{ approve }` aplica o descarta una relajación |
| `DELETE /api/conversations/{id}`                        | Borra la conversación                          |
| `GET /api/schedule-runs/{id}`                           | Alternativas estructuradas                     |
| `POST /api/schedules/confirm`                           | `{ runId, rank, replaces?, accept… }`          |
| `GET /api/schedules/confirmed`                          | Horario activo e historial                     |

La respuesta de un turno trae `reply`, `notices`, `run` (si hubo búsqueda), `plan`, `pendingChange`,
`proposal` y `usage`.

Confirmar exige: búsqueda propia y vigente (`409 stale_run` si cambió el borrador o hubo otra),
alternativa existente, `acceptUnverifiedTravel` si hay traslados sin verificar, `acceptOlderCatalog`
si hay un catálogo más reciente y `replaces` con el id del horario activo, si lo hay. **Confirmar en
CampusMove no matricula en la UPC.**

## Límites

| Límite                            | Valor                   |
| --------------------------------- | ----------------------- |
| Mensaje                           | 2 000 caracteres        |
| Llamadas al modelo / herramientas | 8 / 12 por turno        |
| Búsquedas                         | 2 por turno             |
| Duración de un turno              | 60 s                    |
| Turnos por estudiante             | 1 a la vez, 40 por hora |
| Turnos simultáneos en el proceso  | 4                       |

Sin `GOOGLE_API_KEY`, enviar mensajes responde `503`; el resto funciona. Si el proveedor rechaza por
cuota o no responde, el turno termina en `503 agent_unavailable` sin guardar nada.

## Seguridad

El catálogo y los mensajes son datos no confiables: los textos del catálogo se recortan y se
entregan como datos de herramientas. No se registran mensajes, contenidos ni claves. Las trazas de
LangSmith están desactivadas.

## Criterios de aceptación

1. Con un modelo simulado: de la conversación a una configuración válida, búsqueda real, refinamiento,
   incompatibilidad, búsqueda incompleta, propuesta y confirmación por API.
2. Un modelo que obedece una inyección no puede confirmar, relajar ni acceder a datos ajenos.
3. Aislamiento entre estudiantes y persistencia en PostgreSQL.
4. Si el detector no ve relajación, ningún horario nuevo es viable (fast-check con el motor).
5. Los catálogos anteriores siguen funcionando.
6. Smoke de extremo a extremo con Gemini real y datos sintéticos.
7. `pnpm check` pasa y OpenAPI está sincronizado.

## Fuera de alcance

Recomendaciones proactivas, Plan B, pg-boss para acompañamiento, aprendizaje de comportamiento y
frontend.

## Resultados

Verificado el 2026-12-24.

| Comprobación                           | Resultado                                           |
| -------------------------------------- | --------------------------------------------------- |
| `pnpm check` en Node 22.22.2 y 22.18.0 | 144 unitarias y 37 de integración correctas         |
| Pruebas del agente                     | Modelo guionizado; motor, hilos y PostgreSQL reales |
| `pnpm smoke:agent` (Gemini real)       | 12 de 12 comprobaciones en las 3 últimas corridas   |
| `pnpm smoke:gemini` (extracción)       | 5 de 6 en una corrida y 6 de 6 en la siguiente      |

Las corridas de `smoke:agent` sin pausas entre turnos fallaron varias veces: el proveedor respondió
`429` (cuota de la clave gratuita). Con 30 s entre turnos pasaron las tres. En una de las fallidas el
modelo además marcó como obligatorio un "prefiero" y registró menos de tres cursos; se precisaron las
instrucciones y no se repitió en las tres corridas posteriores. No es una garantía.

## Consumo y latencia del smoke

Tres corridas correctas de `smoke:agent` con `gemini-3.5-flash-lite`, un estudiante y 30 s entre
turnos (la pausa no cuenta en la latencia).

| Interacción                             | Llamadas al modelo | Herramientas | Latencia (s), por corrida |
| --------------------------------------- | ------------------ | ------------ | ------------------------- |
| 1. Configurar y generar                 | 4                  | 3            | 6,1 · 45,3 · 6,2          |
| 2. Cambiar preferencia y regenerar      | 3                  | 2            | 7,2 · 3,2 · 5,1           |
| 3. Pedir una relajación                 | 2                  | 1            | 3,0 · 3,1 · 2,8           |
| 4. Reoptimizar y comparar (ya aprobado) | 4                  | 3            | 11,2 · 6,7 · 5,6          |
| 5. Elegir y proponer confirmación       | 2                  | 1            | 7,4 · 3,1 · 2,7           |

- Una conversación completa consume 15 llamadas del agente, más 1 de extracción al importar.
- Latencia mediana 5,6 s. Máxima 45,3 s, cerca del límite de 60 s; no se determinó la causa.
- Se cuentan llamadas del agente: un reintento interno del cliente de Gemini (máximo uno) no se ve.
- Aprobar y confirmar no llaman al modelo.

## Pausas

La aplicación no añade pausas entre turnos. Los 30 s existen solo en `smoke/agent.ts`, ajustables con
`SMOKE_PAUSE_MS`. Las únicas esperas del código son la espera progresiva entre reintentos de la
extracción ante un fallo transitorio, el tiempo límite del motor y el apagado del servidor.

## Error 429 y reintento

El turno se guarda en una sola transacción al final. Una prueba de integración provoca un `429`
después de cambiar preferencias, buscar y proponer (y tras pedir una relajación): responde
`503 agent_unavailable`, conversación, borrador, propuesta, pendiente y búsquedas quedan idénticos, y
el mismo mensaje funciona al reintentar. El turno fallido sí cuenta para los límites por hora de
turnos y de búsquedas, y su mensaje no se guarda: el frontend debe conservarlo para reenviarlo.

## Contrato para el frontend

Horarios, preferencias, restricciones y advertencias se representan **solo** con datos estructurados.
`reply` es texto de apoyo y no se debe analizar.

| Qué mostrar             | De dónde                                                                  |
| ----------------------- | ------------------------------------------------------------------------- |
| Horarios y puntuaciones | `run.result.alternatives` (`sections`, `score`, `breakdown`, `freeSlots`) |
| Preferencias            | `plan.preferences` (`required` distingue obligatoria de flexible)         |
| Restricciones           | `plan.availability`, `commitments`, `protectedBlocks`, `travelTimes`      |
| Advertencias            | `travelVerified` y `warnings` por alternativa; `exhaustive` y `diagnosis` |
| Avisos del turno        | `notices`                                                                 |
| Relajación por aprobar  | `pendingChange` (`reasons`, `plan` propuesto) y un control explícito      |
| Propuesta por confirmar | `proposal` y un botón que llame a `POST /api/schedules/confirm`           |
| Horario confirmado      | `GET /api/schedules/confirmed`                                            |

**Relajar una restricción obligatoria exige siempre la aprobación en la interfaz**
(`POST /api/conversations/{id}/changes/{changeId}`); un "sí" en el chat no la aplica.

## Riesgo pendiente para la demo

**Cuota de Gemini.** Con la clave gratuita, turnos seguidos o varios estudiantes a la vez provocan
`429`. Cada turno usa entre 2 y 4 llamadas. Antes de la demo hay que contratar una cuota suficiente
o planificar el ritmo; sin resolver.

## Limitaciones conocidas

- **Interpretación:** convertir lenguaje natural en preferencias depende del modelo y puede fallar.
  El frontend debe mostrar `plan` para que el estudiante lo revise.
- **Comprobación del texto:** parcial. Cubre horas, puntuaciones, "confirmado" y el aviso de
  traslados; otras afirmaciones erróneas pueden pasar. Los datos fiables son los de `run`.
- **Aprobar relajaciones** requiere el botón (API); un "sí" en el chat no basta.
- **Límites por proceso:** concurrencia y turnos por hora viven en memoria.
- Solo se confirman búsquedas hechas por el agente, no las de `POST /api/schedules/generate`.
- La búsqueda incompleta se prueba simulando la marca del motor, no agotando su presupuesto.
- Siguen vigentes las limitaciones de los hitos [1](HITO_1.md#limitaciones-conocidas) y
  [2](HITO_2.md#limitaciones-conocidas).
