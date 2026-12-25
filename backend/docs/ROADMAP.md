# Roadmap

Los Hitos 0, 1 y 2 están aprobados (el
[1](plans/HITO_1.md#limitaciones-conocidas) y el [2](plans/HITO_2.md#limitaciones-conocidas) con
limitaciones documentadas). Los supervisores fijaron los hitos 1 a 3; del 4 en adelante el orden es
una **propuesta**. Ningún hito posterior al 2 está iniciado.

| Hito      | Contenido                                                            | Se acepta cuando                                                      |
| --------- | -------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 0         | Base técnica                                                         | Ver [plans/HITO_0.md](plans/HITO_0.md)                                |
| 1         | Importación multimodal de las secciones disponibles para matrícula   | Texto, imagen o ambos producen secciones revisables y confirmadas     |
| 2         | Restricciones, preferencias y motor determinista                     | Ver [plans/HITO_2.md](plans/HITO_2.md)                                |
| 3         | Generación agéntica de horarios, con las herramientas del dominio    | No puede alterar un horario confirmado sin autorización, y hay prueba |
| 4         | Recomendaciones proactivas con pg-boss                               | Son opcionales; ignorar y rechazar se registran por separado          |
| 5         | Endurecimiento y despliegue (Railway, opcional)                      | Demo reproducible                                                     |
| Posterior | Plan B: importar un horario ya confirmado, reutilizando el extractor | El estudiante importa, corrige y confirma su horario                  |

## Hito 1

- Extracción estructurada con Gemini desde imágenes, texto pegado o ambos.
- Validación con Zod, deduplicación determinista, corrección y confirmación por el estudiante.
- Lo mínimo para sostenerlo: modelo de datos, migraciones y autenticación, para que cada estudiante
  vea solo sus importaciones.
- El extractor se separa del tipo de documento, para que el Plan B lo reutilice.

Requisito previo: el smoke test de Gemini pasando y muestras de matrícula UPC anonimizadas.

## Mejoras pendientes

- Modalidad explícita por sesión en el catálogo del Hito 1
  ([detalle](plans/HITO_2.md#mejoras-pendientes)).
