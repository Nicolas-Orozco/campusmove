# Diseño — CampusMove

Sistema de Linear adaptado a una app de producto. Solo modo oscuro. Valores en `src/styles/tokens.css`; aquí solo nombres de tokens.

## Principios
- Oscuro, denso y sobrio. Jerarquía con la escalera `--canvas` → `--surface-1…4` y bordes de 1px (`--hairline*`). Sin sombras, salvo `--shadow-float` en lo que flota.
- Un solo acento, `--primary`: botón principal, foco, enlaces y todo lo que propone el agente. Nunca como relleno de áreas grandes.
- `--tag-1…6` solo identifican cursos (punto o borde izquierdo de 3px). `--success/--warn/--danger` solo para estados.
- Sin gradientes, brillos ni animaciones decorativas. Movimiento solo como respuesta a una acción.
- El calendario es el protagonista; el resto de la interfaz es marco.

## Tiempo
| Tipo | Fondo | Borde | Extra |
|------|-------|-------|-------|
| Fijo | `--surface-3` | 1px sólido `--hairline-strong` + 3px izq. `--tag-n` | ícono candado |
| Flexible | transparente | 1px punteado `--hairline-tertiary` + 3px izq. `--tag-n` | asa de arrastre |
| Libre | `--canvas` | ninguno | nada; el vacío es la señal |
| Propuesta del agente | `--primary-ghost` | 1px punteado `--primary` | ícono del agente |

## Tipografía
Inter (`--font`, @fontsource-variable/inter); JetBrains Mono (`--font-mono`) solo para códigos de curso y sección.
- 12 `caption`: meta, etiquetas de bloque · 14 `body-sm`: UI densa, bloques, botones · 16 `body`: texto · 20 `subhead` · 28 `headline`: título de pantalla · 40 `display`: solo onboarding.
- Pesos: 400 texto, 500 botones y títulos de tarjeta, 600 títulos. Nunca 700.
- Tracking negativo solo desde 20px (`--track-*`). Horas con `font-variant-numeric: tabular-nums`.

## Componentes
- **Botón primario:** `--primary`, texto `--on-primary`, 14/500, padding 8px 14px, `--radius-md`; hover `--primary-hover`. Uno por contexto; en listas repetidas, secundario.
- **Botón soft:** `--primary-ghost`, texto `--ink`, borde transparente (hover `--primary`). Para aceptar sugerencias opcionales.
- **Botón secundario:** `--surface-1` + borde `--hairline`. **Terciario:** transparente.
- **Input:** `--surface-1`, borde `--hairline`, `--radius-md`, padding 8px 12px; foco `--focus-ring`.
- **Panel / tarjeta:** `--surface-1`, borde `--hairline`, `--radius-lg`, padding 16–24px. Hover: `--surface-2`.
- **Tabs (días, vistas):** pill; seleccionado `--surface-2` + `--ink`; resto `--ink-subtle`.
- **Badge:** pill, `--surface-2`, `--ink-muted`, 12px, padding 2px 8px.
- **Toast:** `--surface-3`, borde `--hairline-strong`, `--radius-md`, acción "Deshacer" en `--primary`.
- **Diálogo:** `--surface-2`, `--radius-lg`, overlay `--overlay`.
- **Barra superior:** alto `--nav-h`, `--canvas`, borde inferior `--hairline`.

## Layout
- Escritorio: barra superior; calendario (~70%) + panel del agente en `--surface-1` a la derecha. Ancho máx. 1280px.
- ≤768px: un día a la vez con tabs de días arriba; agente como hoja inferior.

## Textos
- Tú, español neutro peruano, mayúscula solo al inicio, frases cortas.
- Botones dicen lo que pasa: "Generar horarios", "Usar este horario", "Aceptar", "Ajustar", "Descartar". El toast repite el verbo: "Aceptada", "Ajustada", "Descartada".
- Errores: qué pasó + cómo arreglarlo. Ej.: "No se pudieron leer los horarios. Prueba con una captura más nítida o pega el texto."
- Agente: sugiere de forma opcional y sin presión, nunca inventa ubicación. Ej.: "Si decides quedarte en el campus, podrías repasar los ejercicios vistos hoy antes de salir." Cierre de lista: "No necesitas decidir ahora. Puedes continuar con tus planes."
- Estado vacío: "Aún no hay horario. Importa una captura del portal de matrícula."

## No
Modo claro · `--primary` como fondo de áreas · segundo acento · sombras en tarjetas · rellenar el tiempo libre · gamificación (rachas, puntos) · contadores de sugerencias ignoradas.
