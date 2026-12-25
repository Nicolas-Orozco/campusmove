# Roadmap

El Hito 0 está aprobado. El Hito 1 está aprobado localmente, con
[limitaciones pendientes](plans/HITO_1.md#limitaciones-conocidas). El orden de los hitos 1 y 2 lo fijaron los supervisores;
el resto es una **propuesta**. Ningún hito posterior al 1 está iniciado.

| Hito | Contenido                                                            | Se acepta cuando                                                        |
| ---- | -------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 0    | Base técnica                                                         | Ver [plans/HITO_0.md](plans/HITO_0.md)                                  |
| 1    | Importación multimodal de las secciones disponibles para matrícula   | Texto, imagen o ambos producen secciones revisables y confirmadas       |
| 2    | Plan B: importar un horario ya confirmado, reutilizando el extractor | El estudiante importa, corrige y confirma su horario                    |
| 3    | Restricciones, preferencias y motor determinista                     | Propiedades verificadas: sin cruces, obligatorias respetadas, repetible |
| 4    | Agente con herramientas del dominio                                  | No puede alterar un horario confirmado sin autorización, y hay prueba   |
| 5    | Recomendaciones proactivas con pg-boss                               | Son opcionales; ignorar y rechazar se registran por separado            |
| 6    | Endurecimiento y despliegue (Railway, opcional)                      | Demo reproducible                                                       |

## Hito 1

- Extracción estructurada con Gemini desde imágenes, texto pegado o ambos.
- Validación con Zod, deduplicación determinista, corrección y confirmación por el estudiante.
- Lo mínimo para sostenerlo: modelo de datos, migraciones y autenticación, para que cada estudiante
  vea solo sus importaciones.
- El extractor se separa del tipo de documento, para que el Hito 2 lo reutilice.

Requisito previo: el smoke test de Gemini pasando y muestras de matrícula UPC anonimizadas.
