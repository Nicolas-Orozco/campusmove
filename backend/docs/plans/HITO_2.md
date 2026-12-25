# Hito 2 · Motor determinista de optimización de horarios

**Aprobado por los supervisores (2026-12-24), aceptando para el MVP las
[limitaciones documentadas](#limitaciones-conocidas).** La verificación en CI se hace en el pull request.

A partir de un catálogo confirmado y los cursos que el estudiante quiere llevar, proponer hasta cinco
horarios viables, ordenados según sus preferencias y explicados. No confirma ni modifica nada.

## Arquitectura

```text
packages/scheduling-engine/   TypeScript puro, sin dependencias: restricciones, búsqueda, puntuación
apps/api/src/modules/scheduling/
  schema.ts                   contrato Zod/OpenAPI
  engine-pool.ts, worker.ts   el motor se ejecuta en Worker Threads
  service.ts                  lee el catálogo propio y traduce al motor (futura herramienta del agente)
  routes.ts                   POST /api/schedules/generate
```

`worker.dev.mjs` solo existe para registrar `tsx` en el hilo durante desarrollo y pruebas.

El motor no usa red, base de datos, reloj ni LLM. Trabaja con **minutos enteros** desde la
medianoche. Los horarios son semanales y en hora de pared de `America/Lima`; no hay fechas.

## Restricciones obligatorias

Una sección se elige completa: todas sus sesiones.

| Regla                  | Definición                                                                        |
| ---------------------- | --------------------------------------------------------------------------------- |
| Sin cruces             | Ninguna sesión se solapa con otra. Terminar a las 10:00 y empezar ahí vale        |
| Disponibilidad         | Cada sesión cabe entera en una ventana declarada                                  |
| Compromisos y bloques  | No se solapan con clases                                                          |
| Modalidad por curso    | Si se exige, la sección y sus sesiones deben tenerla; lo desconocido no la cumple |
| Vacantes               | `0` excluye la sección; desconocido no                                            |
| Traslados              | El tiempo **libre** entre dos actividades debe cubrir el traslado declarado       |
| Preferencia `required` | Ver la tabla de preferencias                                                      |

Solo se descartan las vacantes declaradas como `0`. Las secciones equivalentes conservan sus
identificadores (`equivalentSections`). Los bloques protegidos nunca se ocupan.

Las sesiones asíncronas no ocupan horario. Las frecuencias especiales (quincenal, etc.) se tratan como
semanales y se avisa: es conservador y puede descartar combinaciones válidas.

### Ubicaciones y traslados

- El lugar de una sesión es la sede de la sección, salvo que la sesión sea virtual.
- **Modalidad por sesión:** el catálogo no tiene ese campo. Una sesión se considera virtual si su
  sección lo es o si su aula lo dice expresamente («virtual», «online», «en línea», «remoto», «Zoom»).
  Una sección presencial con alguna sesión virtual cuenta como híbrida.
- **Híbridas (aproximación):** las sesiones que no dicen ser virtuales se suponen presenciales en la
  sede, y se avisa (`hybrid_assumed_onsite`). Puede descartar horarios que en realidad son viables.
- **Quincenales (aproximación):** se tratan como semanales y se avisa (`special_frequency`). Puede
  descartar combinaciones válidas de semanas alternas.
- Una clase **virtual** ocurre en `remotePlace` (desde dónde la lleva el estudiante). Si no se declara,
  su lugar es desconocido: nunca se supone traslado instantáneo.
- Los tiempos los declara el estudiante (`from`, `to`, `minutes`), simétricos salvo que se declaren
  ambos sentidos. Entre el mismo lugar es 0. **No se inventan**: un par desconocido no restringe y se
  avisa.
- El traslado no puede coincidir con clases, compromisos ni bloques protegidos.
- `travelVerified: false` marca las alternativas con algún cambio de actividad de lugar o tiempo
  desconocido: **no se garantiza que sean viables**, y el mensaje de la respuesta lo dice.
- `homePlace`, opcional, descuenta del tiempo libre la ida y la vuelta de cada día. No restringe.

## Preferencias

Como máximo una de cada tipo. Cada una es flexible (`weight` de 1 a 10) u obligatoria
(`required: true`). La puntuación `s` de cada una está entre 0 y 1.

| Tipo           | Flexible: `s`                                                 | Obligatoria                       |
| -------------- | ------------------------------------------------------------- | --------------------------------- |
| `shift`        | Fracción de minutos de clase dentro del turno                 | Todos los minutos en el turno     |
| `modality`     | Fracción de cursos con la modalidad preferida                 | Todos los cursos                  |
| `travel`       | `1 − min(1, (díasEnSede + cambiosDeSede) / D)`                | `díasEnSede ≤ maxCampusDays`      |
| `distribution` | `concentrate`: `1 − x`; `spread`: `x`                         | `maxDays` o `minDays` de clase    |
| `freeTime`     | Minutos libres en bloques ≥ `minMinutes` / minutos libres     | Esos minutos ≥ `minWeeklyMinutes` |
| `balance`      | `1 − (máxDiario − media) / (total − media)`, sobre los D días | Cada día ≤ `maxDailyMinutes`      |

`D` = días con disponibilidad. `x = (díasDeClase − 1) / (min(sesiones, D) − 1)`, o 0 si el
denominador es 0. Sin clases con horario, `shift` y `balance` valen 1. Sin tiempo libre, `freeTime`
vale 0. Turnos: mañana 07:00–13:00, tarde 13:00–18:00, noche 18:00–23:00.

**Puntuación:** `100 × Σ(peso·s) / Σ(peso)`, con dos decimales; sin preferencias flexibles, 100. El
desglose da `s`, peso y aporte de cada una. Mide compatibilidad con las preferencias, no predice notas.

**Desempate:** códigos de sección en orden de identificador de curso.

## Algoritmo

1. **Filtro unario:** descarta las secciones que ya incumplen una regla por sí solas, con el motivo.
2. **Equivalentes:** secciones de un curso con el mismo horario, lugar y modalidad forman una sola
   opción; las demás se listan como alternativas. Así las propuestas son horarios distintos.
3. **Compatibilidad por pares**, precalculada.
4. **Backtracking** con comprobación hacia adelante: tras elegir, se filtran las opciones de los cursos
   pendientes; se explora antes el curso con menos opciones.
5. **Poda** solo con reglas monótonas (si un parcial las incumple, ninguna extensión las cumple):
   cruces, traslados, `maxCampusDays`, `maxDays`, `maxDailyMinutes`. `minDays` y `minWeeklyMinutes`
   se comprueban en las combinaciones completas.
6. **Top K:** solo se conservan las K mejores (K ≤ 5).
7. **Orden heurístico:** dentro del curso elegido se prueba antes la opción que mejor puntúa junto con
   lo ya elegido; a igualdad, por código.
8. **Poda por puntuación** (branch and bound): con K horarios hallados, se abandona un parcial cuya cota
   superior sea **estrictamente** menor que la del K-ésimo. Los empates se exploran.

### Cota superior

Se combina, con los mismos pesos, una cota por preferencia; cada una es mayor o igual que la
satisfacción de cualquier forma de completar el parcial.

| Tipo           | Cota                                                                         |
| -------------- | ---------------------------------------------------------------------------- |
| `shift`        | `1 − minutosFueraMínimos / minutosTotalesMáximos`                            |
| `modality`     | Cursos ya conformes más los pendientes que tienen alguna opción conforme     |
| `travel`       | Con los días en sede ya usados o inevitables; los cambios de sede se omiten  |
| `distribution` | Con los días inevitables (`concentrate`) o los posibles (`spread`)           |
| `balance`      | Máximo diario actual con el total de minutos más alto posible                |
| `freeTime`     | 1: añadir clases puede subir la proporción, así que no hay cota más ajustada |

Sin preferencias flexibles no hay poda ni reordenación.

### Complejidad

Con `n` cursos y `S` secciones por curso: tiempo `O(Sⁿ)` en el peor caso; precálculo `O((nS)²)`
comparaciones de secciones; memoria `O((nS)² + K·n)`, independiente del número de combinaciones.

### Presupuesto y métricas

El límite es de **nodos**, 50 000 por petición y no configurable por el cliente (no de tiempo, para que
sea reproducible). Un nodo es un intento de asignar
una opción a un curso.

| Métrica                 | Definición                                                                  |
| ----------------------- | --------------------------------------------------------------------------- |
| `nodesExplored`         | Nodos visitados                                                             |
| `branchesPruned`        | Nodos descartados por una regla o por dejar un curso pendiente sin opciones |
| `boundPruned`           | Nodos descartados porque su cota no alcanza a las K mejores                 |
| `combinationsEvaluated` | Combinaciones completas evaluadas (las podadas no cuentan)                  |
| `feasibleCombinations`  | Las que además cumplen las reglas de combinación completa                   |

| `outcome`        | `exhaustive` | Significado                                      |
| ---------------- | ------------ | ------------------------------------------------ |
| `found`          | `true`       | Las mejores alternativas que existen             |
| `found`          | `false`      | Las mejores **encontradas**; puede haber mejores |
| `infeasible`     | `true`       | Demostrado que no existe solución                |
| `none_in_budget` | `false`      | No se encontró ninguna; no se sabe si existe     |

Sin solución, se informan los cursos sin opciones (con motivos) y los pares de cursos incompatibles.

## Ejecución y límites de uso

- **Hilos:** 2 como máximo, reutilizados, con cola de 8 y memoria de 256 MB por hilo. El hilo no recibe
  variables de entorno.
- **Plazo:** 20 s incluida la espera. Vencido o si el cliente cierra la conexión, se termina el hilo.
- **Por estudiante:** una búsqueda a la vez y 60 por hora, en memoria, con el mismo limitador que las
  importaciones. Cuentan también las que fallan o se cancelan.

| Respuesta                  | Causa                        |
| -------------------------- | ---------------------------- |
| `429 schedule_in_progress` | Ya hay una búsqueda en curso |
| `429 too_many_schedules`   | Límite por hora              |
| `503 engine_busy`          | Hilos ocupados y cola llena  |
| `504 engine_timeout`       | Se superó el plazo           |

## Espacios libres

Disponibilidad menos clases, compromisos, bloques protegidos y traslados conocidos. Solo se informan:
el motor no los rellena ni los convierte en obligaciones.

## Contrato

`POST /api/schedules/generate`, autenticado. No guarda nada.

- **Entrada:** `catalogId`, `courses` (`courseId`, `modalities?`), `availability`, `commitments`,
  `protectedBlocks`, `travelTimes`, `homePlace?`, `remotePlace?`, `preferences`, `maxResults` (1–5).
  Horas en `HH:MM`.
- **Salida:** `timezone`, `outcome`, `exhaustive`, `search` (métricas), `alternatives` (puntuación,
  desglose, secciones, sesiones, espacios libres, `travelVerified`, avisos), `excludedSections`, `diagnosis`.
- Un catálogo ajeno responde `404`; un curso que no está en el catálogo, `400`.
- Límites: 12 cursos, 50 ventanas, compromisos o bloques, 100 traslados, cuerpo de 64 KiB.

## Criterios de aceptación

1. Toda alternativa tiene exactamente una sección real por curso, con todas sus sesiones, y cumple las
   restricciones obligatorias.
2. En escenarios pequeños, el resultado coincide con un oráculo de fuerza bruta independiente
   (fast-check).
3. La misma entrada, en cualquier orden, produce la misma salida.
4. Nunca se anuncia optimalidad ni inexistencia tras una búsqueda incompleta.
5. Ningún estudiante puede generar horarios con el catálogo de otro.
6. El motor no depende de ningún otro paquete.
7. `pnpm check` pasa, `docs/openapi.json` está sincronizado y el benchmark queda registrado.

## Fuera de alcance

Agente, recomendaciones, confirmar o guardar un horario, aprender preferencias y el Plan B
(importar un horario ya confirmado), que queda en el roadmap para una etapa posterior.

## Resultados (2026-12-24)

| Criterio                     | Evidencia                                                                  |
| ---------------------------- | -------------------------------------------------------------------------- |
| Restricciones y preferencias | Ejemplos calculados a mano en `engine.test.ts`                             |
| Poda segura                  | 1 500 escenarios: alternativas idénticas con y sin poda                    |
| Fuerza bruta                 | 500 escenarios: mismo número de soluciones; 100: mismas mejores K          |
| Determinismo                 | 200 escenarios con la entrada invertida                                    |
| Búsqueda limitada            | 300 escenarios: nunca afirma una inexistencia falsa                        |
| Espacios libres              | 200 escenarios: no pisan nada; sin traslados no se pierde ningún tramo     |
| Hilos                        | Concurrencia, cola llena, cancelación, plazo, caída y recuperación         |
| API bajo carga               | Servidor real: `/health` responde durante la búsqueda (2–13 ms observados) |
| Aislamiento y contrato       | Integración: `404` con catálogo ajeno, `401` sin sesión, catálogo intacto  |
| Node 22.18.0                 | `pnpm check` completo (125 unitarias, 22 de integración) y `dist` con hilo |

El oráculo de fuerza bruta decide la viabilidad minuto a minuto, sin reutilizar el código del motor;
para comparar el orden usa la puntuación del motor sobre cada combinación aislada. Tres cotas
inseguras introducidas a propósito hacen fallar la prueba de la poda.

### Benchmark antes y después del refinamiento

Mismo presupuesto (50 000 nodos), 5 catálogos sintéticos por tamaño, Node 22.18.0, Intel i9-9880H.
Perfil «mixto»: turno, desplazamientos, concentración, tiempo libre y equilibrio. «Mejor» es la media
de la primera alternativa. Para repetirlo: `pnpm bench`, con `BASELINE=<dist anterior>` para comparar.

| Cursos × secciones | Mediana ms (antes → ahora) | Completas (antes → ahora) | Mejor (antes → ahora) |
| ------------------ | -------------------------- | ------------------------- | --------------------- |
| 4 × 5              | 10 → 10                    | 5/5 → 5/5                 | 59,65 → 59,65         |
| 5 × 8              | 61 → 42                    | 5/5 → 5/5                 | 59,31 → 59,31         |
| 6 × 8              | 128 → 94                   | 5/5 → 5/5                 | 56,23 → 56,23         |
| 6 × 15             | 1269 → 277                 | 0/5 → 5/5                 | 63,36 → 65,81         |
| 7 × 20             | 1385 → 1405                | 0/5 → 5/5                 | 54,26 → 63,99         |
| 8 × 30             | 1605 → 3232                | 0/5 → 0/5                 | 50,20 → 65,47         |
| 10 × 30            | 1655 → 3370                | 0/5 → 0/5                 | 43,44 → 59,76         |
| 12 × 40            | 1843 → 3671                | 0/5 → 0/5                 | 38,62 → 55,23         |

El máximo observado fue 3,9 s. En los casos grandes cada nodo cuesta más por la ordenación, a cambio
de resultados claramente mejores. Con el perfil «turno + concentrar» la tendencia es la misma.

## Limitaciones conocidas

- **Sigue habiendo búsquedas incompletas** desde unos 8 cursos con 30 secciones; antes del límite, el
  orden heurístico mejora el resultado pero no garantiza nada. Con `freeTime` de mucho peso la cota es
  floja y la poda rinde menos.
- **Capacidad:** 2 hilos. Con búsquedas de unos 3,5 s son del orden de 30 por minuto; por encima, cola y
  `503`. Los límites viven en memoria: con varias instancias no se comparten.
- La preparación (compatibilidad por pares) no consume presupuesto de nodos.
- La modalidad por sesión depende del texto del aula; falta un campo propio en la extracción.
- Híbridas y quincenales son aproximaciones conservadoras (ver arriba).
- Los traslados suponen trayecto directo y tiempo fijo. Un par sin declarar no restringe: de ahí
  `travelVerified: false`.
- El diagnóstico sin solución no identifica conflictos de tres o más cursos ni de
  `minDays`/`minWeeklyMinutes`.
- La preferencia de desplazamientos cuenta días y cambios de sede, no minutos.
- Turnos fijos; un compromiso que cruza la medianoche se declara en dos tramos.
- No probado con catálogos reales de la UPC.

## Mejoras pendientes

- **Modalidad explícita por sesión** en el catálogo del Hito 1: añadir el campo a la extracción, al
  borrador, a la base de datos (con migración) y al contrato, y usarlo en el motor en lugar de
  deducirlo del texto del aula.
