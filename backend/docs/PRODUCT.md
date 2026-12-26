# Producto

## Problema

Durante la matrícula, el estudiante debe armar a mano un horario con las secciones que todavía están
disponibles, equilibrando cursos, turnos, modalidad, traslados, trabajo y descanso.

## Propuesta

CampusMove genera horarios flexibles a partir de las secciones realmente disponibles, según las
preferencias, hábitos y restricciones de cada estudiante, y lo acompaña durante el semestre con
recomendaciones contextuales. Público inicial: pregrado de la UPC (Perú).

## Capacidades del MVP

| ID  | Capacidad                                                                             |
| --- | ------------------------------------------------------------------------------------- |
| P1  | Importar la matrícula con imágenes, texto pegado o ambos, usando Gemini               |
| P2  | Extraer de forma estructurada, validar, deduplicar y pedir confirmación al estudiante |
| P3  | Optimizar combinaciones de horarios con un motor determinista                         |
| P4  | Separar restricciones obligatorias de preferencias flexibles                          |
| P5  | Considerar modalidad, turnos, desplazamientos, compromisos, descansos y huecos        |
| P6  | Agente capaz de usar herramientas del dominio                                         |
| P7  | Recomendaciones proactivas, opcionales y contextualizadas                             |
| P8  | Plan B: importar directamente un horario ya confirmado                                |
| P9  | Contexto personal declarado, editable y sin texto libre                               |

## Reglas de negocio

1. Una **restricción obligatoria** nunca se viola. Si no existe horario que las cumpla todas, se
   informa cuáles entran en conflicto en lugar de relajarlas en silencio.
2. Una **preferencia flexible** solo afecta la puntuación y el orden de las propuestas.
3. Ningún dato extraído se usa para generar horarios sin confirmación del estudiante.
4. El agente puede proponer cambios, pero no aplicarlos a un horario confirmado sin autorización.
5. Una recomendación ignorada no está rechazada: no se infiere una preferencia negativa de ella.
6. CampusMove no busca ocupar cada espacio libre: ofrece oportunidades útiles, condicionales y
   opcionales. Un tramo sin clases ni compromisos no es disponibilidad real, y lo que el estudiante
   quiere hacer en un momento no se convierte en preferencia permanente.

## Fuera del alcance del MVP

- Matricular al estudiante o conectarse a sistemas de la universidad.
- Otras universidades o posgrado.
- El frontend (a cargo de otro desarrollador).

## Preguntas abiertas

- ¿Hay capturas y textos reales de matrícula UPC, anonimizados, para diseñar la extracción?
- ¿Qué campos exactos identifican una sección (código, NRC, campus, frecuencia)?
- ¿Cómo se estiman los desplazamientos? (tiempos declarados por el estudiante frente a un servicio
  externo, que requeriría aprobación).
- ¿Por qué canal se entregan las recomendaciones proactivas?
