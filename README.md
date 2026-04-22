# LoL Coach Desktop

App de escritorio Windows para analizar rendimiento en League of Legends.
Detecta errores recurrentes, puntúa cada partida por categorías y genera feedback accionable con apoyo de LLM.

---

## Qué hace

- Descarga partidas desde la Riot API y las persiste localmente
- Extrae métricas por minuto y por fase de partida
- Evalúa reglas deterministas para detectar errores concretos
- Puntúa el rendimiento en 5 categorías (Farmeo, Visión, Peleas, Macro, Supervivencia)
- Genera explicaciones en lenguaje natural vía LLM configurable
- Muestra tendencias y patrones a lo largo de múltiples partidas

---

## Stack

| Capa | Tecnología |
|------|-----------|
| Shell desktop | Tauri 2 |
| Frontend | React + TypeScript + Vite + TanStack Query + Recharts |
| Backend local | Node.js + TypeScript + Express |
| Base de datos | SQLite (node:sqlite) |
| Análisis | Motor de reglas propio en TypeScript |
| LLM | Abstracción multi-proveedor (OpenAI, OpenRouter, MiniMax, Mock) |
| Monorepo | pnpm workspaces |

---

## Estructura

```
apps/
  desktop/          UI React + shell Tauri
  service/          Servidor local Node — API, análisis, sync
packages/
  domain/           Entidades, contratos y tipos compartidos
  analyzer/         Feature extraction + motor de reglas + scoring
  riot-client/      Cliente Riot API con rate limiting y adapters
  llm/              Abstracción de proveedores LLM + prompts
  benchmark/        (reservado para benchmarks agregados)
  config/           tsconfig y eslint base
```

---

## Arquitectura

```
UI Desktop (Tauri + React)
    │  HTTP localhost:7654
    ▼
App Service (Node + TS)
    ├── Riot Sync Engine      → descarga partidas e historiales
    ├── Match Analyzer        → feature extraction + reglas
    ├── Insight Engine        → genera insights con evidencia
    ├── LLM Orchestrator      → enriquece con lenguaje natural
    ├── Benchmark Engine      → percentiles y tendencias
    └── SQLite (local)
```

---

## Módulos principales — `apps/service`

| Módulo | Ruta | Responsabilidad |
|--------|------|----------------|
| Player | `POST /api/players/lookup` | Busca cuenta por Riot ID |
| Sync | `POST /api/players/:puuid/sync` | Descarga últimas N partidas |
| Match | `GET /api/matches/by-puuid/:puuid/summary` | Lista de partidas con scores |
| Analysis | `POST /api/matches/:id/analyze` | Ejecuta reglas y calcula scores |
| LLM | `POST /api/matches/:id/enrich-llm` | Genera explicación con IA |
| Trends | `GET /api/players/:puuid/trends` | Promedios y patrones longitudinales |
| Settings | `POST /api/settings` | Configura Riot key y LLM provider |
| Health | `GET /api/health` | Estado del servicio + stats de DB |
| Export | `GET /api/debug/export/:matchId/:puuid` | Exporta análisis completo a JSON |

---

## Puntuación — categorías

| Categoría | Qué mide |
|-----------|---------|
| **Farmeo** | CS/min, caídas de CS, recalls mal cronometrados |
| **Visión** | Wards/min, control wards, muertes sin visión cercana |
| **Peleas** | Kill participation, daño relativo a economía y rol |
| **Macro** | Conversión de ventajas en objetivos, side lane, rotaciones |
| **Supervivencia** | Muertes evitables — aisladas, sin visión, en desventaja numérica |

Cada categoría puntúa 0–100. El score global es media ponderada.
El LLM recibe los insights estructurados — nunca los datos crudos de la partida.

---

## Reglas MVP implementadas

| ID | Categoría | Descripción |
|----|-----------|-------------|
| `low-cs-by-role` | Farmeo | CS/min por debajo del umbral esperado para el rol |
| `avoidable-death-no-vision` | Visión | Muerte en zona de riesgo sin ward reciente |
| `poor-objective-conversion` | Macro | Kill favorable sin conversión a objetivo disponible |
| `excessive-isolated-deaths` | Supervivencia | Patrón de muertes sin aliados cerca |
| `low-warding` | Visión | Frecuencia de wards muy por debajo del baseline |

---

## Proveedores LLM soportados

| Provider | `llm.provider` | Base URL |
|----------|---------------|----------|
| OpenAI | `openai` | `https://api.openai.com/v1` |
| OpenRouter | `openrouter` | `https://openrouter.ai/api/v1` |
| MiniMax | `minimax` | `https://api.minimax.chat/v1` |
| Mock (sin IA) | `mock` | — |

Configurar desde la UI en Ajustes, o via variables de entorno:
`LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_BASE_URL`

---

## Variables de entorno — `apps/service`

| Variable | Default | Descripción |
|----------|---------|-------------|
| `PORT` | `7654` | Puerto del servicio local |
| `DB_PATH` | `%APPDATA%/LolCoachDesktop/app.db` | Ruta de la base de datos |
| `RIOT_API_KEY` | — | API key de Riot (requerida para sync) |
| `LLM_PROVIDER` | `mock` | Proveedor LLM por defecto |
| `LLM_API_KEY` | — | API key del proveedor LLM |
| `LLM_MODEL` | `gpt-4o-mini` | Modelo a usar |
| `LLM_BASE_URL` | — | Override de base URL (OpenAI-compatible) |
| `LOG_LEVEL` | `info` | `debug` / `info` / `warn` / `error` |

---

## Arrancar en desarrollo

```bash
# instalar dependencias
pnpm install

# arrancar el servicio
cd apps/service
pnpm dev

# arrancar el frontend (otra terminal)
cd apps/desktop
pnpm dev

# con Tauri completo
cd apps/desktop
pnpm tauri dev
```

Crear un `.env` en `apps/service/` con:

```env
RIOT_API_KEY=RGAPI-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
LLM_PROVIDER=mock
```

---

## Tests

```bash
cd apps/service
pnpm test
```

Los tests usan SQLite en memoria — no requieren servicio levantado.

---

## Build — instalador Windows

```bash
cd apps/desktop
pnpm tauri build
```

Genera instaladores NSIS y MSI en `src-tauri/target/release/bundle/`.
Requiere Node.js en el sistema para ejecutar el servicio empaquetado.

---

## Estado del proyecto

| Fase | Descripción | Estado |
|------|-------------|--------|
| 0 | Bootstrap técnico — monorepo, Tauri, SQLite | ✅ |
| 1 | Persistencia local — DB, migraciones, repositorios | ✅ |
| 2 | Integración Riot API — sync de partidas | ✅ |
| 3 | Timeline y normalización completa | ✅ |
| 4 | Feature extraction — métricas por minuto y ventana | ✅ |
| 5 | Motor de reglas MVP — 5 reglas + scoring | ✅ |
| 6 | Scoring persistido + UI de tendencias longitudinales | ✅ |
| 7 | LLM wired al servicio + settings backend | ✅ |
| 8 | UX refinada — dashboard, filtros, timeline, export | ✅ |
| 9 | Hardening — tests, DB integrity, bundle Windows | ✅ |

**Próximas iteraciones (v1.1)**
- Benchmarks agregados por tier/rol/campeón
- Comparativas por minuto vs percentiles reales
- Más reglas por rol (Top, Jungle, Mid, Support)
- Export a Markdown del análisis

---

## Documentación adicional

- [`league_performance_desktop_app_masterplan.md`](./league_performance_desktop_app_masterplan.md) — visión completa del producto
- [`league_performance_execution_plan.md`](./league_performance_execution_plan.md) — plan técnico detallado por fases
