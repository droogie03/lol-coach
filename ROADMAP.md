# League of Legends Performance Desktop App
## Technical Execution Roadmap (Compliant & Production-Oriented)

**Date:** 2026-04-20

---

# 1. PRODUCT PRINCIPLES

## 1.1 Core Philosophy
- Focus on post-game coaching
- Avoid competitive advantage violations
- Use only official Riot API for core features
- Treat League Client API as optional

---

# 2. SYSTEM ARCHITECTURE

## Stack
- Frontend: Tauri + React + TypeScript
- Backend: Node.js
- Database: SQLite
- LLM: Provider-agnostic (MiniMax or fallback)

---

# 3. PHASES

## Phase 1: Post-game Analyzer
- Riot API integration
- Store matches
- Basic stats
- Rule engine (CS, deaths, vision)

## Phase 2: Profile
- Aggregation
- Benchmarks
- Trends

## Phase 3: Advanced Analysis
- Timeline parsing
- Error tagging
- Contextual mistakes

## Phase 4: Desktop Companion
- Detect client state
- Show personal insights (no enemy data)

## Phase 5: LLM Coaching
- Generate explanations
- Actionable feedback

---

# 4. UI STYLE (OP.GG / DeepLOL Inspired)

## Visual
- Dark theme
- Blue/violet accents
- Gold highlights

## Layout
- Cards
- Large KPIs
- Clean hierarchy

## Screens
- Home
- Profile
- Match Analysis
- Champ Select Assistant

---

# 5. PRIORITIES

Must:
- Match import
- Stats
- Insights

Should:
- Timeline analysis
- Benchmarks

Could:
- Desktop detection

Avoid:
- Real-time advantage tools
- Enemy scouting

---

# 6. NEXT STEPS

1. Setup Tauri
2. Riot API client
3. SQLite schema
4. Ingestion pipeline
5. UI dashboard

---

# FINAL GOAL

A desktop coaching tool that improves decision-making without breaking Riot rules.
