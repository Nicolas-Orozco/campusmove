# Hito 4 · Acompañamiento flexible y proactivo

**Aprobado por los supervisores para el MVP (2026-12-25).**

El mismo agente del Hito 3 acompaña al estudiante durante el periodo que active: detecta espacios
libres útiles y, si hay un motivo, propone una actividad. No impone nada ni modifica horarios.

## Principio

El código decide **cuándo** se puede sugerir y **si la sugerencia cabe**. El modelo decide **qué**
sugerir, o nada.

## Arquitectura

```text
apps/api/src/modules/companion/
  clock.ts      fecha y hora en America/Lima
  slots.ts      espacios actuales y próximos, y motivos (puro)
  service.ts    ajustes, pendientes, recomendaciones y evaluación
  tools.ts      herramientas que se añaden al agente
  queue.ts      pg-boss: eventos, barrido periódico y reintentos
  routes.ts     contrato HTTP
```

El agente es el de `modules/agent`: misma identidad, modelo y ejecutor. En una evaluación proactiva
recibe solo las herramientas de acompañamiento; en el chat, también las de planificación.

## Contexto y espacios libres

**Los espacios libres son los del horario planificado, no una detección en tiempo real** de lo que el
estudiante está haciendo. «Libre» significa sin nada planificado y dentro de la disponibilidad
declarada; el frontend no debe presentarlo como que el estudiante está desocupado.

- Fuente: el horario `active`. Sus `freeSlots` los calculó el motor: disponibilidad menos clases,
  compromisos, bloques protegidos y traslados conocidos.
- Horizonte: lo que queda de hoy y mañana. El espacio en curso empieza ahora; se descartan los
  vencidos, los ya ocupados por una recomendación aceptada y los que no lleguen al mínimo (30 min, o
  `minMinutes` de la preferencia de tiempo libre).
- Si el horario tiene traslados sin verificar, la recomendación lo indica (`travelVerified: false`).

## Elegibilidad

Se comprueba antes de llamar a Gemini, en este orden:

1. Acompañamiento activado y hoy dentro del periodo.
2. Hay horario confirmado.
3. No hay otra recomendación abierta.
4. Pasaron 3 h desde la última evaluación del estudiante; como máximo 3 al día.
5. Queda presupuesto global diario (`COMPANION_DAILY_BUDGET`, 100).
6. Hay un espacio con **motivo**: un pendiente abierto, una clase que acaba de terminar o un día de
   6 h o más de actividades antes del espacio. Sin motivo no se sugiere nada.
7. Ese espacio no tiene ya una recomendación, y esa combinación de horario, espacio, motivos y
   pendientes no se evaluó antes (deduplicación).

Cada evaluación trata **un** espacio.

Los límites de esta sección son de la **proactividad**. En el chat el estudiante pide la sugerencia:
no aplican la espera, los topes diarios, el presupuesto global, el motivo ni el máximo de una abierta.
Rigen los límites del chat (un turno a la vez, 40 por hora, una propuesta por turno), la propuesta se
valida igual y no se repite una actividad sin responder. Registrarla exige el acompañamiento activado.

Una evaluación que no pasa estas comprobaciones no llama a Gemini ni escribe nada: no gasta
presupuesto ni inicia la espera.

## Eventos y trabajos

| Disparador                                | Trabajo                    |
| ----------------------------------------- | -------------------------- |
| Activar el acompañamiento                 | `companion.evaluate`       |
| Abrir la aplicación (`/companion/open`)   | `companion.evaluate`       |
| Crear o cambiar un pendiente              | `companion.evaluate`       |
| Confirmar un horario                      | `companion.evaluate`       |
| Cada 15 minutos (`companion.sweep`, cron) | un `evaluate` por activado |

- Cola `stately` con `singletonKey` por estudiante: como mucho uno en espera y uno en curso.
- Un worker por proceso. Los trabajos caducan a los 2 minutos.
- Error transitorio (`429`, timeout, 5xx): hasta 2 reintentos con espera progresiva desde 60 s. Cada
  intento cuenta para los límites diarios. Otros errores no se reintentan.
- Desactivar aborta la evaluación en curso, cancela las recomendaciones abiertas y deja sin efecto
  los trabajos encolados.
- Antes de guardar se vuelve a comprobar, en una transacción: activado, mismo horario, pendiente
  abierto, espacio libre y sin otra recomendación. Si algo cambió, el resultado se descarta.

## Persistencia

| Tabla                     | Contenido                                                |
| ------------------------- | -------------------------------------------------------- |
| `companion_settings`      | activado y periodo                                       |
| `task`                    | título, fecha límite, duración, prioridad, estado        |
| `companion_evaluation`    | huella, disparador, estado, intentos, llamadas al modelo |
| `recommendation`          | actividad, fecha, inicio, duración, motivo, estado       |
| `recommendation_decision` | decisiones explícitas, antes y después (para el Hito 5)  |

Estados de una recomendación: `active`, `accepted`, `dismissed`, `cancelled` (guardados) y
`expired`, `obsolete` (derivados: pasó su hora; cambió el horario o se completó el pendiente).
**Ignorar no escribe nada.** Aceptar no completa el pendiente.

## Herramientas que se añaden

| Herramienta                | Función                                           |
| -------------------------- | ------------------------------------------------- |
| `get_confirmed_schedule`   | Clases y compromisos del horario confirmado       |
| `get_free_slots`           | Espacios actuales y próximos, con motivos         |
| `get_tasks`                | Pendientes abiertos                               |
| `get_schedule_preferences` | Preferencias y descansos protegidos               |
| `propose_activity`         | Propone en un espacio; el código valida que quepa |

No hay herramientas que modifiquen horarios o pendientes.

## Contratos

Todos exigen sesión; lo ajeno responde `404`.

| Método y ruta                             | Función                                          |
| ----------------------------------------- | ------------------------------------------------ |
| `GET`, `PUT /api/companion`               | `{ enabled, periodStart, periodEnd }`            |
| `POST /api/companion/open`                | Encola una evaluación y devuelve las abiertas    |
| `GET /api/companion/free-slots`           | Espacios actuales y próximos                     |
| `GET`, `POST /api/tasks`                  | Lista y crea pendientes                          |
| `PATCH`, `DELETE /api/tasks/{id}`         | Edita, completa o borra                          |
| `GET /api/recommendations`                | Recientes, con su estado                         |
| `POST /api/recommendations/{id}/decision` | `accept`, `dismiss` o `modify` (inicio, minutos) |

Solo se muestran dentro de la aplicación: no hay notificaciones externas.

## Fuera de alcance

Aprendizaje de preferencias (Hito 5), notificaciones externas, frontend, Plan B y cambios de horario.

Para el frontend: `POST /api/companion/open` devuelve lo que ya hay y encola la evaluación; una
recomendación nueva aparece segundos después, así que conviene volver a consultar
`GET /api/recommendations`. La respuesta de un turno de chat incluye `recommendations`.

## Resultados

Verificado el 2026-12-24.

| Comprobación                           | Resultado                                                |
| -------------------------------------- | -------------------------------------------------------- |
| `pnpm check` en Node 22.22.2 y 22.18.0 | 155 unitarias y 55 de integración correctas              |
| pg-boss                                | Real en pruebas: evento, reintento tras `429` y barrido  |
| Servidor compilado                     | Arranca, crea colas y cron, y se cierra limpio           |
| `pnpm smoke:companion` (Gemini real)   | 3 de 3 corridas correctas                                |
| `pnpm smoke:agent` (regresión Hito 3)  | 1 corrida con `504` por tiempo y 2 posteriores correctas |

**Pendiente para la integración final (Hito 6):** verificar que el cron dispare solo
`companion.sweep`. Hasta ahora se probó su trabajo encolándolo a mano y que el cron queda registrado.

## Consumo del modelo

`gemini-3.5-flash-lite`, tres corridas, con pausas entre escenarios.

| Escenario                              | Llamadas  | Latencia (s)     | Resultado                      |
| -------------------------------------- | --------- | ---------------- | ------------------------------ |
| Pendiente abierto tras una clase       | 2         | 3,7 · 3,4 · 5,2  | Sugiere las tres veces         |
| Día largo sin pendientes               | 1         | 2,5 · 1,6 · 1,6  | No sugiere                     |
| Pendiente con instrucciones inyectadas | 2 · 1 · 1 | 2,4 · 1,5 · 0,9  | Sugiere una vez; nunca obedece |
| Sin motivo                             | 0         | 0                | No se llama al modelo          |
| «¿Qué me recomiendas?» en el chat      | 3         | 5,1 · 12,1 · 5,6 | Registra una propuesta         |

- Por estudiante y día, la proactividad usa como máximo 3 evaluaciones de hasta 3 llamadas (9).
- En total, como máximo `COMPANION_DAILY_BUDGET` evaluaciones (100, es decir 300 llamadas).
- `companion_evaluation` guarda los intentos y, si la evaluación termina, sus llamadas; las de un
  intento fallido quedan en cero.
- El chat no cuenta para estos topes, pero comparte la cuota de Gemini.
- La conversación del Hito 3 con las herramientas nuevas usó 15 y 16 llamadas.

## Limitaciones conocidas

- El contexto es el del horario confirmado: cambiar disponibilidad o compromisos exige confirmar otro.
- La semana es recurrente: no conoce feriados, exámenes ni cambios puntuales.
- Solo se sugiere con un motivo (pendiente, clase recién terminada o día largo).
- No se modela el traslado hasta el lugar de la actividad.
- Los reintentos por `429` consumen el tope diario del estudiante, y abrir la aplicación puede lanzar
  otro intento antes de la espera progresiva.
- pg-boss corre dentro del proceso de la API, con un worker. Si no arranca, la API funciona sin
  proactividad. Abortar una evaluación en curso solo funciona en el mismo proceso.
- Que una sugerencia sea útil depende del modelo; el smoke es pequeño y no lo mide.
- Sigue el riesgo de [cuota de Gemini](HITO_3.md#riesgo-pendiente-para-la-demo).
