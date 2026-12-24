# campusmove

MVP para la hackathon CosmoHacks: un sistema agéntico que genera horarios universitarios flexibles a
partir de las secciones disponibles en matrícula y acompaña al estudiante durante el semestre.

## Estructura

Monorepo con equipos independientes: cada uno tiene su carpeta, sus dependencias y su CI.

| Carpeta              | Contenido                                  |
| -------------------- | ------------------------------------------ |
| [`backend/`](backend/README.md) | API, base de datos y documentación técnica |
| `.github/workflows/` | CI, un workflow por equipo                 |

El frontend lo desarrolla otro equipo en su propia carpeta, con la tecnología que elija.

## Para empezar

- Backend: [backend/README.md](backend/README.md). Todos sus comandos se ejecutan desde `backend/`.
- Producto: [backend/docs/PRODUCT.md](backend/docs/PRODUCT.md).
- Contrato de la API: `GET /openapi.json` con el backend en ejecución.
