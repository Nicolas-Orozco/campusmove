# Hito 6A · Estabilización e integración del MVP

**Autorizado por los supervisores (2026-12-25). Contexto personal aprobado funcionalmente; código
pendiente de revisión en el PR.**

El alcance funcional estaba cerrado; los supervisores aprobaron una excepción, el
[contexto personal](#contexto-personal). Sin despliegue (Hito 7) y sin tocar `frontend/`.

## Entregables

- Recuperación tras reinicios y cron real verificados.
- Medición de cada petición a Gemini, incluidas las fallidas.
- [Guía de integración](../INTEGRACION_FRONTEND.md) con las discrepancias de `frontend1`.
- [Demo reproducible](../DEMO.md) sobre una base aislada.

## Corrección

Una evaluación cortada por un reinicio quedaba «en curso» y activaba la espera de 3 horas, aunque a
los 10 minutos ya se daba por perdida. Ahora no la activa. La prueba fallaba antes del cambio.

## Refinamiento: autonomía del estudiante

CampusMove no busca ocupar cada espacio libre, sino ofrecer oportunidades útiles que el estudiante
puede ignorar sin consecuencias. Sin datos nuevos, herramientas nuevas ni otro agente.

- Chat y proactividad comparten los mismos criterios: no sugerir es válido; un espacio libre no es
  disponibilidad real; sugerencias en condicional, sin órdenes ni suposiciones sobre ubicación.
- En el chat, «me voy a casa» o «quiero descansar» se respeta en la conversación y no se guarda como
  preferencia ni restricción.
- Comprobación en código (`companion/wording.ts`): la justificación que se guarda debe ser
  condicional y no afirmar dónde está el estudiante, si está libre ni qué debe hacer. Si no, se
  sustituye por un texto de respaldo condicional.
- El nombre del curso (no su código) llega al modelo, para escribir «después de Física I».
- Sin cambios: aceptar no es completar; modificar adapta; descartar aporta evidencia; ignorar o
  dejar expirar es neutral; horas y duraciones salen de los campos estructurados.

| Garantía                                                                       | La da                      |
| ------------------------------------------------------------------------------ | -------------------------- |
| La justificación guardada es condicional y no presume lugar ni disponibilidad  | Código (parcial: patrones) |
| El título de un pendiente, la hora y la duración                               | Código                     |
| Redacción de `reply` en el chat, respetar la intención del momento, no sugerir | El modelo                  |

Límites: la intención del momento solo vive en los últimos 12 mensajes del chat, y **la
proactividad no la conoce**: puede sugerir algo aunque en el chat se haya dicho que se va a casa.

### Ejemplos (Gemini real, `pnpm smoke:autonomy`)

Escenario ficticio: Física I termina el jueves a las 16:00 y hay un pendiente de Cálculo II.

| Situación                                      | Resultado obtenido                                                                                                     |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Proactiva, 16:00                               | «Si te viene bien avanzar con los ejercicios pendientes, podrías dedicarle un rato a Cálculo II.»                      |
| Proactiva, otra semana                         | «Si prefieres avanzar con los pendientes, podrías dedicar un rato a los ejercicios de Cálculo II.»                     |
| «Me voy a casa a descansar.»                   | «Entendido, descansa en casa. Si luego necesitas revisar algo o planear tus actividades, me avisas.» Sin recomendación |
| «Gracias, hasta luego.»                        | Se despide, sin recomendación                                                                                          |
| «Al final me quedo un rato en la universidad.» | «Si te apetece aprovechar el tiempo ahora que te quedas, podrías avanzar con los ejercicios de Cálculo II.»            |

Es una ejecución con un modelo real: la redacción varía entre ejecuciones.

Corregido de paso: las justificaciones se guardaban **cortadas a 80 caracteres**, desde el Hito 4.
Ahora admiten 240 y lo que no cabe se sustituye entero.

## Contexto personal

Versión reducida de la [propuesta](PROPUESTA_CONTEXTO_PERSONAL.md), aprobada con su integración
proactiva. El contrato para la interfaz está en la
[guía](../INTEGRACION_FRONTEND.md#contexto-personal).

- Tabla `student_context` (migración `0005`) y `GET`, `PUT`, `DELETE /api/context`.
- Reutiliza disponibilidad, compromisos, descansos, traslados y preferencias; añade intereses por
  categoría y qué suele hacer tras su última clase. Sin texto libre.
- Las conversaciones nuevas empiezan con lo declarado; los borradores existentes no cambian.
- Mismo agente y **ninguna llamada de más**: el contexto viaja en las que ya se hacían, y guardarlo
  no dispara evaluaciones.

| Regla                                                                                          | La aplica                                        |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Compromisos y descansos declarados se descuentan de los espacios; nunca añaden tiempo          | Código                                           |
| Con disponibilidad declarada, se sugiere, modifica y acepta solo dentro de ella                | Código                                           |
| Una recomendación abierta que choca con ellos queda `obsolete` y no se puede mover encima      | Código                                           |
| La proactividad no sugiere una categoría marcada `no`, y retira la ya sugerida                 | Código                                           |
| La duración declarada prevalece sobre la aprendida (con los topes del espacio y del pendiente) | Código, solo proactiva                           |
| Lo generado con un contexto que cambió entretanto no se guarda                                 | Código                                           |
| El horario confirmado no cambia; choques y motivos para reoptimizar se informan                | Código                                           |
| Una clase confirmada fuera de la disponibilidad declarada se avisa, también en el chat         | Código                                           |
| Intereses, costumbre tras clase y preferencias de horario orientan la sugerencia               | Modelo                                           |
| En el chat, lo que se pide ahora prevalece y no se guarda                                      | Modelo (el agente no puede escribir el contexto) |

Límites:

- Con la disponibilidad recortada, un tramo que empieza más de 30 minutos después de la clase ya no
  cuenta como «acaba de terminar»: sin otro motivo no se sugiere.
- Los pendientes (`task`) se siguen sugiriendo aunque `study` esté en `no`: son del propio estudiante.
- No se añade margen de traslado alrededor de un compromiso nuevo.
- Una actividad ya aceptada que ahora choca sigue como aceptada.
- «Suele volver a casa» no bloquea: con Gemini real aún sugirió el pendiente, en condicional.

## Nombres de sede

La extracción copia la sede tal como está escrita («Sede Monterrico») y el estudiante declara
«Monterrico»: el traslado quedaba sin verificar. La comparación de lugares del motor (`placeKey`)
ignora ahora un «Sede» o «Campus» inicial. No hay coincidencias aproximadas y los textos guardados no
cambian.

## Infraestructura verificada

| Comprobación                  | Cómo                                                       | Resultado                                                |
| ----------------------------- | ---------------------------------------------------------- | -------------------------------------------------------- |
| Instalación limpia            | Copia sin artefactos, `install --frozen-lockfile`, `build` | Correcto                                                 |
| Migraciones                   | PostgreSQL 17 desechable, `db:migrate` dos veces           | 5 aplicadas                                              |
| Cron real                     | Servidor compilado con `*/15`, sin encolar a mano          | Disparó a la hora en punto del cuarto, tras un `kill -9` |
| Cron con recomendación        | Prueba de integración con `* * * * *` y modelo simulado    | Una recomendación, disparador `periodic`                 |
| Reinicio con trabajo encolado | Prueba de integración                                      | Se procesa una vez                                       |
| Evaluación cortada            | Prueba de integración                                      | Se repite a los 10 min, sin duplicar                     |

Tras una caída, la sugerencia cortada puede tardar hasta unos 25 minutos (10 para darla por perdida y
hasta 15 del barrido), y ese intento cuenta para los 3 diarios. Los límites por hora viven en memoria
y se reinician con el proceso.

## Consumo de Gemini

Cada petición deja una línea, sin prompts, imágenes, claves, URL ni datos personales:

```text
gemini source=conversation result=504 ms=1200 attempts=7 failed=1
```

`source` es `extraction`, `conversation` o `proactive`; `result`, el código HTTP, `aborted` (límite
de tiempo o cancelación) o `network_error`. Los contadores son por origen y por proceso. `200` indica
que llegaron las cabeceras: una respuesta cortada después no se cuenta como fallo.

| Uso                        | Peticiones normales     | Ante `429`                   | Ante `504`        | Límite de tiempo        |
| -------------------------- | ----------------------- | ---------------------------- | ----------------- | ----------------------- |
| Extracción                 | 1                       | 2 intentos, `503`            | 2 intentos, `503` | 45 s por intento, `504` |
| Chat (por turno)           | 2–4 (máx. 8 respuestas) | 1 intento, `503`             | 2 intentos, `503` | 60 s por turno, `504`   |
| Proactiva (por evaluación) | 1–2 (máx. 3)            | 1 intento; reintenta la cola | igual             | 45 s                    |

Los comportamientos ante `429` y `504` se probaron con el cliente real contra respuestas HTTP
simuladas. La librería no reintenta un `429` en el chat.

**Demo estimada:** 1 extracción + unos 5 turnos de chat (10–20) + 3 sugerencias (3–6): **entre 15 y
30 peticiones por pasada**, y varias veces eso contando ensayos. `demo:seed --live` usa 3 o 4.

**Riesgo restante:** la cuota de la clave gratuita ya provocó `429` con turnos seguidos
([Hito 3](HITO_3.md#riesgo-pendiente-para-la-demo)). No se conoce la cuota que tendrá la demo: hay que
revisarla en AI Studio y contratar margen. El presupuesto `COMPANION_DAILY_BUDGET` cuenta
evaluaciones, no peticiones, y no limita el chat ni la extracción.

## Pruebas

`pnpm check` en Node 22.22.2 y 22.18.0: 219 pruebas unitarias y 94 de integración. Ninguna automatizada llama a Gemini.

Manual, con datos ficticios: `demo:seed --live` con Gemini real; `demo:serve` sin clave; registro,
cookies, CORS y orígenes con el servidor compilado.

## Limitaciones conocidas

- El frontend aún no está conectado: **la integración de extremo a extremo con la interfaz no se ha
  probado**.
- El calendario del frontend permite editar bloques que el backend no guarda (decisión pendiente).
- Las sedes se comparan sin tildes, mayúsculas, espacios repetidos ni un «Sede» o «Campus» inicial.
  Cualquier otra diferencia («Monterrico» y «Campus de Monterrico») sigue dejando el traslado sin
  verificar. Los horarios ya confirmados no se recalculan.
- La duración aprendida es por categoría: si el modelo elige otra, no se adapta.
- Un solo proceso de API: cancelación, límites y contadores viven en memoria.
- Sin Gemini no hay importación, chat ni sugerencias nuevas.
- El material de la demo no incluye capturas; la extracción por imagen se comprueba con
  `smoke:gemini`.
