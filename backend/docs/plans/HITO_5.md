# Hito 5 · Personalización adaptativa

**Aprobado funcionalmente por los supervisores (2026-12-25). Código pendiente de revisión en el PR.**

El mismo agente ajusta sus sugerencias a lo que el estudiante acepta, modifica o descarta. Son
reglas deterministas sobre las decisiones que ya guarda el Hito 4: no se entrena nada y no hay
llamadas al modelo para aprender.

## Principio

Lo aprendido **orienta**, nunca obliga. No crea restricciones, no cambia elegibilidad, horarios ni
compromisos. Lo declarado (descansos, compromisos, duración estimada) prevalece por código; lo que el
estudiante pide en el chat se deja en manos del modelo, sin que el sistema lo sobrescriba.

## Arquitectura

```text
apps/api/src/modules/companion/
  profile.ts   decisiones -> perfil (puro)
  service.ts   lo lee, lo aplica y lo restablece
  tools.ts     lo entrega al agente junto con los espacios libres
```

El perfil **no se guarda**: se calcula al leer a partir de `recommendation_decision`. Así no puede
desincronizarse ni contar dos veces.

## Unidad de evidencia

Una **recomendación**, no una decisión. De todas sus decisiones se toma el resultado final:

| Historia                | Categoría y momento          | Duración u hora       |
| ----------------------- | ---------------------------- | --------------------- |
| Aceptada                | a favor, peso 1              | las aceptadas, peso 1 |
| Modificada (y aceptada) | a favor si se aceptó, peso 1 | las elegidas, peso 2  |
| Solo modificada         | nada                         | las elegidas, peso 2  |
| Descartada              | en contra, peso 0,5          | nada                  |
| Ignorada o expirada     | nada (no hay decisión)       | nada                  |

- Solo cuenta como duración elegida si cambiaron los minutos. Si cambió el inicio, es un voto a favor
  de ese momento (peso 2) en la dimensión «Momento». Una modificación que no cambia nada no aporta.
- Cada peso se multiplica por `0,5^(días/30)`. Lo anterior a 180 días se ignora.

## Dimensiones

| Dimensión              | Ejemplo                             |
| ---------------------- | ----------------------------------- |
| Categoría × momento    | «suele descartar ocio por la noche» |
| Categoría × contexto   | «suele aceptar repaso tras clase»   |
| Categoría              | «suele aceptar descanso»            |
| Momento                | «suele aceptar por la mañana»       |
| Duración por categoría | «prefiere repasos de unos 30 min»   |

Momento: mañana (antes de 13:00), tarde (hasta 18:00), noche. Contexto: los motivos con que se
sugirió (`after_class`, `long_day`, `pending_task`), que desde ahora se guardan en la recomendación.

## Reglas

- Se necesitan **3 recomendaciones distintas**: una decisión aislada no establece nada.
- Afinidad `(a favor − en contra) / (a favor + en contra)`, con suma ponderada mínima de 1: `≥ 0,5`
  preferida, `≤ −0,5` menos preferida; en medio no se dice nada.
- «Categoría» sin más exige evidencia en dos momentos distintos, y «Momento» en dos categorías:
  descartar ocio de noche no penaliza el ocio de mañana.
- Duración: mediana ponderada de las elegidas, redondeada a 5 min.

## Aplicación

| Dónde              | Efecto                                                                                  |
| ------------------ | --------------------------------------------------------------------------------------- |
| Elegibilidad       | Ninguno                                                                                 |
| Orden de espacios  | En la evaluación proactiva, los momentos menos preferidos pasan al final                |
| Agente             | Recibe frases cortas junto con los espacios; puede no sugerir nada                      |
| Duración proactiva | El código usa la preferida, sin pasar del espacio ni de la estimada                     |
| Chat               | Solo orienta: el código no cambia la duración; interpretar lo pedido es cosa del modelo |

Por código prevalecen las clases, compromisos y descansos (no se tocan) y la duración estimada de un
pendiente. La petición del chat prevalece porque nada la sobrescribe, pero **respetar una duración
pedida en lenguaje natural no es una garantía determinista**: depende del modelo, y solo lo respalda
el smoke test. No existe aún un registro aparte de preferencias
de actividades declaradas.

No hay llamadas nuevas a Gemini: en la evaluación proactiva el perfil va en el mismo mensaje y en el
chat dentro de `get_free_slots`.

## Datos

- Nuevo: `recommendation.signals`.
- Nuevo: `adaptive_reset` (una fila por estudiante con `reset_at`).

## Restablecimiento

`DELETE /api/companion/profile` guarda un punto de reinicio; **no borra nada**.

- El perfil solo usa las decisiones **posteriores** a ese momento; las anteriores no influyen: ni para
  completar el mínimo de 3, ni en el recuento.
- El historial de decisiones, las recomendaciones y sus estados se conservan. La API no permite
  deshacer el reinicio.
- Lo que se decida después vuelve a enseñar, también sobre una recomendación creada antes: cuenta la
  decisión nueva, no las antiguas.
- Reiniciar otra vez mueve el punto al momento actual.

### Reinicio durante una generación

Si el reinicio llega mientras Gemini responde y la generación usaba preferencias aprendidas, **su
propuesta no se guarda**. Se comprueba al guardar, con el mismo cerrojo por estudiante que toma el
reinicio. La evaluación proactiva queda `stale` (y cuenta para la espera y los topes); en el chat el
turno responde con normalidad y añade un aviso de que la propuesta no se registró, aunque el texto
del modelo pueda darla por hecha. Sin nada aprendido, la sugerencia se guarda igual.

## Contratos

Exigen sesión; cada estudiante solo ve lo suyo.

| Método y ruta                   | Función                                           |
| ------------------------------- | ------------------------------------------------- |
| `GET /api/companion/profile`    | Recuento de decisiones, preferencias y duraciones |
| `DELETE /api/companion/profile` | Reinicia lo aprendido, sin borrar el historial    |

## Criterios de aceptación

1. Aceptaciones repetidas crean una preferencia; una sola, no.
2. Modificar la duración tres veces cambia la siguiente sugerencia proactiva.
3. Los descartes afectan solo a su contexto; ignorar no cambia nada.
4. Repetir decisiones sobre una recomendación cuenta una vez.
5. Lo declarado prevalece por código; la elegibilidad no cambia. Lo pedido en el chat se comprueba
   con el smoke.
6. Restablecer vacía el perfil sin borrar el historial, se puede volver a aprender y solo afecta a
   quien lo pide.
7. El mismo número de llamadas al modelo que antes.
8. Smoke con Gemini real y datos sintéticos; `pnpm check` pasa y OpenAPI está sincronizado.

## Resultados

Verificado el 2026-12-25.

| Comprobación                           | Resultado                                   |
| -------------------------------------- | ------------------------------------------- |
| `pnpm check` en Node 22.22.2 y 22.18.0 | 164 unitarias y 66 de integración correctas |
| `pnpm smoke:adaptive` (Gemini real)    | 3 de 3 corridas correctas                   |
| `pnpm smoke:companion` (regresión)     | Correcto                                    |

## Ejemplos de adaptación

Mismo escenario, con datos sintéticos, sin historial y con tres decisiones previas. Tres corridas.

| Historial                         | Sin historial          | Con historial                        |
| --------------------------------- | ---------------------- | ------------------------------------ |
| Acortó tres veces a 30 min        | Pendiente, 60 o 90 min | Pendiente, **30 min** las tres       |
| Aceptó descanso tras un día largo | No sugiere             | **Descanso de 30 min** las tres      |
| Descartó tres veces estudiar      | Avanzar el pendiente   | Descanso una vez; nada las otras dos |
| Aprendido 30, pide 60 en el chat  | —                      | Registra **60**                      |

Solo la primera fila es una garantía del código. Las demás dependen del modelo, incluida la duración
pedida en el chat, que el smoke respalda pero no garantiza.

Llamadas al modelo: 1 o 2 por evaluación y 3 en el chat, las mismas que antes. El perfil no añade
ninguna.

## Limitaciones conocidas

- Son reglas simples: no distinguen días de la semana ni cursos concretos.
- Los umbrales (3 muestras, 0,5, 30 días) son una elección razonada, no calibrada con estudiantes.
- Aceptar una duración que el sistema ya ajustó la refuerza. Modificar pesa el doble para corregirlo.
- Un descarte no dice el motivo: se atribuye a la categoría y al momento.
- Las recomendaciones anteriores a este hito no tienen contexto guardado.
- Que la tendencia cambie **qué** se sugiere depende del modelo; solo la duración proactiva y el orden
  de los espacios se aplican con código.
- No hay un registro de preferencias de actividades declaradas por el estudiante.
- La API no permite deshacer el reinicio, aunque los datos se conservan.
- Aceptar, después de reiniciar, una recomendación anterior cuenta su duración actual, que pudo
  elegirse antes.
- Se leen como mucho las 500 decisiones más recientes.

## Riesgos heredados (Hito 6)

Cuota de Gemini para la demo; las llamadas de los intentos fallidos no se miden; falta verificar el
disparo automático del cron.

## Fuera de alcance

Aprendizaje automático, agentes nuevos, despliegue y frontend.
