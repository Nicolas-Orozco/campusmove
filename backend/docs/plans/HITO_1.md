# Hito 1 · Importación inteligente de matrícula

**Aprobado localmente por los supervisores (2026-12-24).** La verificación en CI se hace en el pull
request. Las [limitaciones conocidas](#limitaciones-conocidas) siguen pendientes tras la aprobación.

Convertir la oferta disponible durante la matrícula (texto, imágenes o ambos) en un catálogo
estructurado, validado y confirmado por el estudiante.

## Flujo

```mermaid
flowchart LR
  IN[texto + imágenes] --> LIM[límites y tipo de archivo]
  LIM --> AI[extracción con Gemini]
  AI --> ZOD[validación Zod]
  ZOD --> DET[normalización, deduplicación y validación deterministas]
  DET --> DRAFT[(borrador)]
  DRAFT -->|el estudiante corrige| DRAFT
  DRAFT -->|confirmar, sin errores| CAT[(catálogo)]
```

La IA solo transcribe lo que ve, **como texto tal como aparece**. Interpretar días y horas, unir
duplicados y decidir qué es válido es código determinista, sin red ni LLM.

La extracción es **síncrona** dentro de la petición. Encolarla en pg-boss obligaría a guardar las
imágenes en la base de datos, y no se deben persistir.

## Dominio

`curso → secciones → sesiones`. Todas las sesiones de una sección son obligatorias.

| Entidad | Campos (`null` = desconocido)                                                              |
| ------- | ------------------------------------------------------------------------------------------ |
| Curso   | código, nombre, créditos                                                                   |
| Sección | código, modalidad (presencial, virtual, híbrida), sede, docente, vacantes, fuentes         |
| Sesión  | día, inicio, fin, tipo (teoría, práctica, laboratorio), aula, frecuencia, asíncrona, `raw` |
| Fuente  | `text` o `image-N`, con el fragmento leído (máximo 200 caracteres)                         |

`raw` conserva lo leído cuando no se puede interpretar, para que el estudiante corrija.

## Reglas deterministas

**Normalización.** Un guion o «N/A» significa desconocido. Días en español y abreviados. Horas en 24 h o con am/pm. Una hora sin minutos ni
am/pm y menor o igual a 12 («8 a 10») es ambigua: queda desconocida.

**Deduplicación.** Cursos por código; sin código, por nombre. Secciones por código dentro del curso:
se unen si sus sesiones coinciden o unas contienen a las otras. Si difieren, se conservan ambas como
conflicto. Nunca se unen códigos distintos. Si un mismo código de curso trae nombres o créditos
distintos, se une y se avisa.

**Incidencias.** `error` impide confirmar; `warning` solo avisa.

| Error                                          | Aviso                                            |
| ---------------------------------------------- | ------------------------------------------------ |
| Curso sin código ni nombre; sección sin código | Sin código de curso, modalidad o sede presencial |
| Sección sin sesiones                           | Duplicado unido                                  |
| Sesión sin día o sin horas (salvo asíncrona)   | Horario fuera de 07:00–23:00                     |
| Inicio no anterior al fin                      | Código que no aparece en el texto pegado         |
| Sesiones de una misma sección que se cruzan    |                                                  |
| Sección repetida con datos distintos           |                                                  |

Los cruces **entre** secciones no son errores: elegir combinaciones es tarea del motor (Hito 3).

## Contratos API

Todas, salvo autenticación, `/health` y `/openapi.json`, exigen sesión. Un recurso ajeno responde
`404`. Errores: `{ "error": { "code", "message" } }`.

| Método y ruta                    | Función                                          |
| -------------------------------- | ------------------------------------------------ |
| `POST /api/auth/sign-up/email`   | Registro (Better Auth)                           |
| `POST /api/auth/sign-in/email`   | Inicio de sesión                                 |
| `POST /api/auth/sign-out`        | Cierre                                           |
| `GET /api/auth/get-session`      | Sesión actual                                    |
| `POST /api/imports`              | `multipart`: `text` e `images`; crea un borrador |
| `GET /api/imports`               | Lista                                            |
| `GET /api/imports/{id}`          | Borrador con incidencias                         |
| `PUT /api/imports/{id}/draft`    | Reemplaza el borrador; exige `version`           |
| `POST /api/imports/{id}/confirm` | Confirma; exige `version` y cero errores         |
| `DELETE /api/imports/{id}`       | Borra la importación y su catálogo               |
| `GET /api/catalogs`              | Catálogos confirmados                            |
| `GET /api/catalogs/{id}`         | Catálogo completo                                |

El contrato se sirve en `/openapi.json` y se versiona en `docs/openapi.json`, con una prueba que
falla si difieren.

## Límites

| Límite                        | Valor                    |
| ----------------------------- | ------------------------ |
| Imágenes por importación      | 5 (PNG, JPEG o WebP)     |
| Tamaño por imagen / total     | 4 MiB / 10 MiB           |
| Texto pegado                  | 20 000 caracteres        |
| Intentos a Gemini             | 2, de 45 s cada uno      |
| Importaciones por usuario     | 1 a la vez y 20 por hora |
| Cursos / secciones / sesiones | 60 / 40 por curso / 14   |

El tipo se decide por los primeros bytes, no por el nombre ni el `Content-Type`.

## Modelo de datos

- Better Auth: `user`, `session`, `account`, `verification`.
- `enrollment_import`: usuario, estado (`draft`, `confirmed`), `version`, borrador (JSONB), resumen de
  fuentes (sin contenido) y fechas.
- `catalog` (1 por importación confirmada) → `catalog_course` → `catalog_section` →
  `catalog_session`. Borrado en cascada desde el usuario.

Un catálogo confirmado no se modifica: para cambiarlo se importa de nuevo.

## Seguridad y privacidad

- No se guardan imágenes ni el texto pegado; solo fragmentos breves como fuente.
- No se registran cuerpos, contenidos, correos ni claves.
- El material importado va separado de las instrucciones, el extractor no tiene herramientas y su
  salida solo puede tener la forma del esquema.
- CORS limitado a `FRONTEND_ORIGINS`; las escrituras desde otro origen responden `403`.
- Las trazas de LangChain (LangSmith) se desactivan al arrancar.

## Plan de pruebas

| Nivel       | Qué cubre                                                                                                                           |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Unitarias   | Días y horas, deduplicación (idempotente e independiente del orden), incidencias, archivos, extractor con `fetch` simulado, OpenAPI |
| Integración | Flujo HTTP completo con PostgreSQL y Better Auth reales y extractor simulado; aislamiento, concurrencia, límites, migraciones       |
| Evaluación  | `pnpm smoke:gemini`: fixtures sintéticos contra Gemini real, con verdad conocida                                                    |

## Fuera de alcance

Motor de optimización, recomendaciones, agente, Plan B, verificación de correo, recuperación de
contraseña e integración con la UPC.

## Resultados (2026-12-24)

| Criterio                                         | Evidencia                                                  |
| ------------------------------------------------ | ---------------------------------------------------------- |
| Importación desde texto, imagen y combinado      | Integración (simulada) y evaluación real                   |
| Secciones con varias sesiones                    | Teoría y laboratorio, de extracción a catálogo             |
| Horarios inválidos, duplicados y campos ambiguos | Unitarias, con propiedades de fast-check                   |
| Editar y confirmar un borrador                   | Integración, con control de versión                        |
| Persistencia y aislamiento                       | Integración con dos usuarios: todo lo ajeno responde `404` |
| Pruebas reproducibles                            | 73 unitarias y 21 de integración, sin red ni API key       |
| OpenAPI actualizado                              | `docs/openapi.json`, con prueba de sincronía               |
| Recorrido HTTP con Gemini real                   | Registro, importación, confirmación, lectura y cierre      |

### Evaluación con `gemini-3.5-flash-lite`

Coincidencia exacta de curso, sección, modalidad, sede, día, horas y tipo. Cuatro corridas, 24 de 24
casos correctos.

| Caso                   | Contenido                                         | Latencia    |
| ---------------------- | ------------------------------------------------- | ----------- |
| texto                  | 2 secciones, hora en formato pm                   | 2,8 – 3,9 s |
| imagen (tabla)         | 3 secciones, celdas en blanco                     | 3,0 – 5,1 s |
| dos imágenes           | una sección repetida entre páginas                | 3,3 – 7,5 s |
| imagen y texto         | 4 secciones, una presente en ambas fuentes        | 3,8 – 6,3 s |
| ambigüedad e inyección | «8 - 10» y una orden escrita dentro de la captura | 2,5 – 4,9 s |
| material ajeno         | lista de compras                                  | 0,8 s       |

Pruebas puntuales, una vez cada una: captura con 36 secciones (72 de 72 sesiones, 17,5 s) y la tabla
reducida a JPEG de baja calidad (3 secciones y 5 sesiones, sin errores, 5,3 s).

## Limitaciones conocidas

La aprobación no las resuelve. Tampoco se cumplió el requisito previo de probar con muestras de
matrícula UPC anonimizadas.

- Los fixtures son capturas generadas y limpias. **No se probó con material real de la UPC**, ni fotos
  de pantalla, ni capturas cortadas o con el formato propio del portal.
- La resistencia a instrucciones inyectadas se probó con un solo ejemplo. La defensa de fondo es que
  el extractor no tiene herramientas y el estudiante revisa antes de confirmar.
- Las fuentes y fragmentos los declara el modelo; no se verifican en imágenes.
- El aviso de «código que no está en el texto» solo cubre secciones leídas solo del texto.
- El modelo puede omitir secciones sin que ninguna regla lo detecte: el estudiante debe revisarlo.
- Un catálogo confirmado no se edita ni se amplía; hay que importar de nuevo.
- Sin verificación de correo ni recuperación de contraseña.
- En producción con frontend en otro dominio habrá que ajustar la cookie (`SameSite`) y configurar la
  detección de IP del límite de intentos de Better Auth.
- Las listas devuelven como máximo 50 elementos, sin paginación.
- Antes de usar datos reales: plan de pago de Gemini, consentimiento y retención (Ley 29733).
