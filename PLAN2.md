# Plan 2 — LoL Coach Desktop

**Fecha:** 2026-04-22  
**Estado:** Completado ✅

---

## Lo que ya existe (no repetir)
- Splash backgrounds en dashboard rows, match detail hero, profile hero, champion cards
- Sidebar con iconos SVG
- Profile Hero banner con splash + rank mini crest
- Score bars animadas en dashboard y KpiStatCard
- Match result hero con splash + overlay por resultado
- InsightBadge con iconos y tooltips
- EmptyState component reutilizable
- Página /champions/:name (Champion Deep-Dive)
- Performance Radar en perfil
- Sistema de notas personales por campeón (backend + modal)

---

## BLOQUE A — Nuevas funcionalidades

### A1. Session Goals — Objetivo de sesión
El usuario define un objetivo antes de jugar. La app lo trackea en tiempo real.
- Input en dashboard: "¿Qué quieres mejorar hoy?"
- Tipos de objetivo: mejorar CS, mejorar visión, ganar N partidas, no morir antes de min 8
- Persiste en SQLite (`session_goals` table)
- El dashboard muestra progreso vs objetivo al volver
- Badge visual cuando el objetivo se cumple
- Endpoint: `POST/GET /players/:puuid/session-goal`
- [ ] Implementado

### A2. Filtro de campeón con dropdown + iconos en match-list
El filtro actual es un input de texto plano sin feedback visual.
- Dropdown autocomplete con `ChampionIcon` por cada opción
- Chips visuales de filtros activos con X para quitar
- Filtro de rol (TOP/JG/MID/BOT/SUP) como pills
- Contador de resultados en tiempo real
- [ ] Implementado

### A3. Export de perfil como imagen
Botón "Compartir" en el perfil que genera una card visual.
- Card con: icono, Riot ID, rango, forma reciente, top 3 campeones, KPIs
- Usar `html-to-image` o `canvas` para captura
- Botón de descarga como PNG
- Estilo "OP.GG share card" — fondo oscuro, datos claros
- [ ] Implementado

### A4. Tema de acento configurable
El usuario puede cambiar el color de acento de la app desde Settings.
- Opciones: Violeta (default), Azul, Dorado, Verde, Rojo
- Implementado como CSS custom property (`--color-accent`) en el root
- Persistido en localStorage
- Preview en tiempo real en la página de ajustes
- [ ] Implementado

---

## BLOQUE B — Mejoras visuales

### B1. Trends page redesign *(impacto alto)*
La página actual es solo una línea de chart sin contexto visual.
- **Hero de categoría**: la categoría con peor score en grande arriba, con contexto ("llevas X partidas con farmeo débil")
- **Cards de categoría** con sparkline mini (Recharts ResponsiveContainer pequeño) + score + trend arrow
- **Champion breakdown**: tabla de tus picks con su score promedio, trend y partidas
- **Selector de período**: 10 / 20 / 50 partidas — pills de toggle
- **Recurring issues** con severidad visual en lugar de solo texto
- [ ] Implementado

### B2. Sidebar collapsible *(quick win)*
El sidebar ocupa w-52 fijo. Añadir toggle para colapsar.
- Botón de toggle (flecha) en el borde del sidebar
- Colapsado: w-14, solo iconos, tooltip con nombre en hover
- Expandido: w-52, iconos + labels (estado actual)
- Transición smooth `transition-all duration-200`
- Estado persistido en localStorage
- [ ] Implementado

### B3. Dashboard champion strip *(impacto alto)*
Encima del historial de partidas, añadir una fila de top campeones.
- Top 3–5 campeones del pool del jugador
- Mini cards horizontales con splash crop + WR + KDA
- Click → `/champions/:name`
- Si no hay datos: oculto (no ocupa espacio)
- [ ] Implementado

### B4. Match list rows con splash *(quick win)*
Los rows del historial completo (`/matches`) usan ChampionIcon básico.
Aplicar el mismo tratamiento visual que DashboardMatchRow (splash crop).
- Misma estructura: splash w-16 h-14 object-top + overlay por resultado
- Consistencia visual total entre dashboard y historial
- [ ] Implementado

### B5. Ranked hero visual upgrade *(impacto alto)*
El componente RankedHero necesita más impacto visual.
- Emblema de rango más grande y prominente (w-20 en lugar de w-12)
- Fondo con textura/gradiente sutil por tier (bronce oscuro, plata, oro...)
- LP chart como área coloreada (fill) en lugar de línea simple
- Fila de W/L de las últimas partidas rankeadas en la parte inferior
- Animación del emblema al cargar (fade-in scale)
- [ ] Implementado

### B6. Página de ajustes mejorada *(quick win)*
Settings actual es formulario básico. Mejorar con secciones y UX.
- Sección "Cuenta": Riot ID activo, región, cambiar cuenta
- Sección "Sync": intervalo de auto-sync, límite de partidas a descargar
- Sección "Apariencia": selector de tema de acento (vinculado a A4)
- Sección "Datos": limpiar caché, exportar datos, info de DB
- Cards por sección con iconos
- [ ] Implementado

### B7. Micro-animaciones de entrada *(polish)*
Añadir animaciones sutiles cuando los elementos aparecen en pantalla.
- Cards en champion pool: staggered fade-in (delay por índice × 50ms)
- Score numbers: count-up animation de 0 al valor real (duration 600ms)
- Match rows: slide-in desde la izquierda al cargar
- Implementar con CSS `@keyframes` + Tailwind `animation` utilities
- [ ] Implementado

---

## Orden de ejecución

| # | Item | Impacto | Esfuerzo | Estado |
|---|------|---------|----------|--------|
| 1 | B4 — Match list splash | Alto | Bajo | ✅ |
| 2 | B2 — Sidebar collapsible | Medio | Bajo | ✅ |
| 3 | B3 — Dashboard champion strip | Alto | Bajo | ✅ |
| 4 | B1 — Trends page redesign | Alto | Alto | ✅ |
| 5 | B5 — Ranked hero upgrade | Alto | Medio | ✅ |
| 6 | A2 — Match list filtro avanzado | Medio | Medio | ✅ |
| 7 | B6 — Settings mejorado | Medio | Medio | ✅ |
| 8 | A1 — Session Goals | Medio | Alto | ✅ |
| 9 | A4 — Tema configurable | Bajo | Medio | ✅ |
| 10 | A3 — Export perfil | Bajo | Alto | ✅ |
| 11 | B7 — Micro-animaciones | Bajo | Medio | ✅ |
