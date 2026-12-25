# Roadmap

Los Hitos 0 a 3 están aprobados (el [1](plans/HITO_1.md#limitaciones-conocidas), el
[2](plans/HITO_2.md#limitaciones-conocidas) y el [3](plans/HITO_3.md#limitaciones-conocidas) con
limitaciones documentadas; el 3, para el MVP). El
[Hito 4](plans/HITO_4.md#limitaciones-conocidas) está aprobado para el MVP. El
[Hito 5](plans/HITO_5.md#limitaciones-conocidas) está aprobado funcionalmente, con sus umbrales y
limitaciones aceptados para el MVP; falta la revisión del PR. Los supervisores fijaron los
hitos 1 a 7; el 6 y el 7 no están iniciados.

| Hito      | Contenido                                                            | Se acepta cuando                                                      |
| --------- | -------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 0         | Base técnica                                                         | Ver [plans/HITO_0.md](plans/HITO_0.md)                                |
| 1         | Importación multimodal de las secciones disponibles para matrícula   | Texto, imagen o ambos producen secciones revisables y confirmadas     |
| 2         | Restricciones, preferencias y motor determinista                     | Ver [plans/HITO_2.md](plans/HITO_2.md)                                |
| 3         | CampusMove Agent: planificación agéntica ([plan](plans/HITO_3.md))   | No puede alterar un horario confirmado sin autorización, y hay prueba |
| 4         | Acompañamiento flexible y proactivo ([plan](plans/HITO_4.md))        | Las sugerencias son opcionales, caben y no cambian el horario         |
| 5         | Personalización adaptativa ([plan](plans/HITO_5.md))                 | Usa las decisiones explícitas; ignorar no cuenta                      |
| 6         | Integración y demo                                                   | Demo reproducible; el cron de acompañamiento se dispara solo          |
| 7         | Despliegue (opcional, p. ej. Railway)                                | El entorno desplegado repite la demo                                  |
| Posterior | Plan B: importar un horario ya confirmado, reutilizando el extractor | El estudiante importa, corrige y confirma su horario                  |

## Hito 1

- Extracción estructurada con Gemini desde imágenes, texto pegado o ambos.
- Validación con Zod, deduplicación determinista, corrección y confirmación por el estudiante.
- Lo mínimo para sostenerlo: modelo de datos, migraciones y autenticación, para que cada estudiante
  vea solo sus importaciones.
- El extractor se separa del tipo de documento, para que el Plan B lo reutilice.

Requisito previo: el smoke test de Gemini pasando y muestras de matrícula UPC anonimizadas.

## Pendiente para la integración final

- Medir las llamadas al modelo de los intentos fallidos, hoy sin registrar.
- Verificar el [disparo automático del cron](plans/HITO_4.md#resultados) de acompañamiento.

## Riesgos pendientes

| Riesgo                                                                                                             | Afecta a |
| ------------------------------------------------------------------------------------------------------------------ | -------- |
| [Cuota de Gemini](plans/HITO_3.md#riesgo-pendiente-para-la-demo): la clave gratuita responde `429` con uso seguido | La demo  |
