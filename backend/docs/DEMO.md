# Demo

Datos **ficticios** de matrícula universitaria peruana: 5 cursos, 11 secciones presenciales,
virtuales e híbridas, 4 sedes, traslados, un trabajo de medio tiempo y dos pendientes. Solo los
nombres de sede y distrito son reales.

## Preparar

```sh
pnpm db:up
pnpm demo:seed              # sin Gemini
pnpm demo:seed --live       # extracción y última sugerencia con Gemini
pnpm demo:seed --reset      # borra SOLO la base campusmove_demo y la recrea
pnpm demo:serve             # la API sobre campusmove_demo
```

Cuenta: `demo@example.com` / `demo-campusmove-2026`. La base de desarrollo no se lee ni se modifica.

`demo:seed` imprime el origen de cada paso:

| Etiqueta       | Significado                                                         |
| -------------- | ------------------------------------------------------------------- |
| `[REAL]`       | Código de producción ejecutado en ese momento                       |
| `[GEMINI]`     | Respuesta de Gemini en ese momento                                  |
| `[PRECARGADO]` | Datos escritos de antemano (incluido el historial con fechas atrás) |
| `[SIMULADO]`   | El código ocupa el lugar del modelo                                 |

## Guion en vivo

1. Iniciar sesión con la cuenta de demo y mostrar horario confirmado, pendientes y perfil aprendido.
2. Con una cuenta nueva: importar [`matricula.txt`](../apps/api/demo/matricula.txt) y confirmar.
3. Pedir horario en el chat, dando disponibilidad, trabajo (lunes, miércoles y viernes 14:00–18:00
   en Miraflores), traslados y preferencias. Confirmar una alternativa.
4. Activar el acompañamiento, crear un pendiente, abrir la aplicación y decidir la sugerencia.
5. Reiniciar lo aprendido y mostrar que el historial se conserva.

## Si Gemini no está disponible

| Sigue funcionando en vivo                                  | Queda precargado o no disponible       |
| ---------------------------------------------------------- | -------------------------------------- |
| Sesión, catálogo, optimización (`/api/schedules/generate`) | Importar texto o imágenes              |
| Confirmar el horario de una búsqueda ya guardada           | Turnos de chat                         |
| Decidir recomendaciones, perfil y reinicio                 | Sugerencias nuevas                     |
| Pendientes y espacios libres                               | Las sugerencias que se ven son previas |

Plan: `pnpm demo:seed --reset` (no usa Gemini), `pnpm demo:serve`, y **decir en voz alta** que el
catálogo, el historial y las sugerencias están precargados. No hay un modo que finja respuestas de
Gemini en la API.

## Antes de presentar

- Sembrar el mismo día: el historial y los plazos son relativos a la fecha de siembra.
- La sugerencia en vivo depende de la hora: necesita un espacio libre hoy o mañana y puede no
  proponer nada. No abrir la aplicación repetidamente: hay 3 h de espera y 3 evaluaciones al día.
- Con `demo:serve` y la clave puesta, el barrido periódico también consume cuota de la cuenta demo.
- Revisar la cuota disponible en Google AI Studio.
