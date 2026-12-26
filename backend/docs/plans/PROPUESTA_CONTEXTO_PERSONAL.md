# Propuesta: contexto personal persistente

**Aprobada en versión reducida e implementada.** Se conserva como registro; lo vigente está en el
[Hito 6A](HITO_6.md#contexto-personal). Cambió respecto a esto: la proactividad entró en el alcance,
se añadió `afterLastClass` e `interests` quedó integrado en `activities`.

## Idea

El estudiante declara una vez su semana, sus lugares, sus preferencias e intereses, lo edita cuando
quiera, y el agente y el optimizador lo usan sin volver a preguntarlo.

Hoy esos datos viven en el `plan` de **cada conversación** y en la copia congelada del horario
confirmado: al abrir una conversación nueva hay que repetirlos.

## Tres capas

| Capa        | Qué es                                     | Dónde vive                                  | Quién la escribe   |
| ----------- | ------------------------------------------ | ------------------------------------------- | ------------------ |
| Declarada   | Semana, lugares, preferencias, intereses   | Tabla nueva `student_context`               | Solo el estudiante |
| Aprendida   | Duraciones y momentos según sus decisiones | Se calcula al leer (ya existe)              | El sistema         |
| Situacional | «Hoy me voy a casa»                        | Mensajes de la conversación (ya se guardan) | Nadie la promueve  |

Prevalece: lo situacional (solo en esa conversación) sobre lo declarado, y lo declarado sobre lo
aprendido. Lo aprendido y lo situacional **nunca escriben** en lo declarado. No habrá herramienta del
agente para editar el contexto: como mucho, sugiere guardarlo en el perfil.

## Datos

Se reutilizan los esquemas de `Plan`; cada campo puede faltar, que significa «no declarado» (distinto
de una lista vacía, «no tengo»).

| Campo                                     | Esquema                                        | Nuevo |
| ----------------------------------------- | ---------------------------------------------- | ----- |
| `availability`, `protectedBlocks`         | `Interval[]`                                   | No    |
| `commitments`                             | `Commitment[]`                                 | No    |
| `travelTimes`, `homePlace`, `remotePlace` | Los del plan                                   | No    |
| `preferences`                             | `Preference[]`, una por tipo, obligatoria o no | No    |
| `interests`                               | Hasta 10 etiquetas de 40 caracteres            | Sí    |
| `activities`                              | `avoidKinds` y `studyMinutes`, opcionales      | Sí    |

Migración `0005`: `student_context(user_id PK, data jsonb, version int, updated_at)`, borrada en
cascada con la cuenta. Ninguna otra tabla cambia.

## Integración

- **Mismo agente.** Una conversación nueva empieza con el plan relleno desde el contexto. Quitar en el
  chat una restricción heredada sigue pidiendo aprobación, como hoy. Al modelo solo se le añaden
  `interests` y `activities`.
- **Optimizador.** Sin cambios: recibe las mismas restricciones.
  `POST /api/schedules/generate` sigue igual; el frontend rellena el formulario con el contexto.
- **Proactividad.** Las clases salen siempre del horario confirmado. Los compromisos y descansos salen
  del contexto si están declarados y, si no, de la copia del horario. `avoidKinds` excluye categorías
  y `studyMinutes` prevalece sobre la duración aprendida, por código.
- **Cambios en vuelo.** Como con el reinicio del perfil: una propuesta generada con una versión
  anterior del contexto no se guarda.

## Cambios sin tocar el horario confirmado

Editar el contexto **no modifica, sustituye ni recalcula** el horario. Afecta a conversaciones nuevas,
a las sugerencias futuras y a los espacios libres. Si un compromiso nuevo choca con una clase, la
respuesta lo indica en `conflicts` y el estudiante decide si genera otro horario y lo confirma con
`replaces`. Una recomendación abierta que ya no quepa pasa a `obsolete`.

## API y OpenAPI

| Ruta                  | Uso                                                            |
| --------------------- | -------------------------------------------------------------- |
| `GET /api/context`    | `{ context, version, conflicts }`; vacío si no hay             |
| `PUT /api/context`    | Sustituye todo: `{ version, context }`; `409 version_conflict` |
| `DELETE /api/context` | Borra lo declarado                                             |

Esquema nuevo `StudentContext`, que reutiliza `Interval`, `Commitment` y `Preference`. No cambian las
rutas actuales.

## Pantalla en el frontend

- Semana: disponibilidad, compromisos y descansos, con días `lunes`…`domingo` y horas `HH:MM`.
- Lugares y traslados, con los **mismos nombres de sede** que el catálogo.
- Preferencias de horario: «obligatorio» o «preferido».
- Intereses y actividades que no quiere que le sugieran.
- Aparte y en solo lectura, «Lo aprendido» (`/api/companion/profile`) con su reinicio.
- Un aviso fijo: «Guardar no cambia tu horario confirmado», y los `conflicts`.
- Límites: 50 intervalos por lista, 100 traslados, 6 preferencias.

## Minimización de datos

- Solo campos cerrados y etiquetas cortas. **Sin campo de texto libre de «contexto general»**: invita
  a escribir salud, religión, economía o datos de terceros, y es una vía de instrucciones al modelo.
- Lugares por sede o distrito, sin direcciones ni ubicación en tiempo real.
- Todo es opcional; `DELETE` lo borra de verdad; nada se registra en logs.
- A Gemini solo llega lo necesario para sugerir, igual que hoy con horario y pendientes.

## Entrega por fases

1. Tabla, tres rutas y conversaciones prerrellenadas. Resuelve «declararlo una vez».
2. Proactividad: compromisos vigentes, `avoidKinds`, `studyMinutes` y descarte por versión.

Pruebas: aislamiento entre estudiantes, precedencia entre capas, el horario confirmado no cambia,
conflictos, concurrencia con la generación y borrado.

## Decisiones pendientes

1. ¿Ambas fases, o solo la 1 antes de la demo? Recomendado: solo la 1.
2. ¿Se descarta el texto libre? Recomendado: sí.
3. ¿`interests` entra en la primera versión? Sin ella el resto funciona igual.
