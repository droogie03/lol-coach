# Skill Registry — lol-coach

> Generated: 2026-04-23 | Persistence: engram | Stack: TypeScript monorepo + Tauri

## Project Convention Files
- No AGENTS.md / CLAUDE.md found at project root

## Available Skills

### Workflow Skills (SDD)

| Skill | Trigger | Description |
|-------|---------|-------------|
| `branch-pr` | Creating a PR or preparing changes for review | PR creation workflow following issue-first enforcement |
| `issue-creation` | Reporting a bug, creating a GitHub issue, requesting a feature | Issue creation workflow |
| `judgment-day` | "judgment day", "dual review", "que lo juzguen" | Parallel adversarial review with two blind judge agents |
| `sdd-explore` | Exploring an idea before committing to a change | Investigate codebase and clarify requirements |
| `sdd-propose` | Creating a change proposal | Write intent, scope, and approach |
| `sdd-spec` | Writing specifications for a change | Requirements + Given/When/Then scenarios |
| `sdd-design` | Creating technical design | Architecture decisions and approach |
| `sdd-tasks` | Breaking down a change into tasks | Implementation task checklist |
| `sdd-apply` | Implementing tasks from a change | Write actual code following specs and design |
| `sdd-verify` | Validating implementation matches specs | Run tests, compare against scenarios |
| `sdd-archive` | Archiving a completed change | Sync delta specs to main specs |
| `sdd-onboard` | Onboarding through the full SDD cycle | Guided end-to-end walkthrough |

### Utility Skills

| Skill | Trigger | Description |
|-------|---------|-------------|
| `go-testing` | Writing Go tests, using teatest | Go testing patterns including Bubbletea TUI testing |
| `skill-creator` | Creating a new agent skill | Creates new skills following Agent Skills spec |
| `skill-registry` | "update skills", "skill registry", "update registry" | Create/update this registry |
| `find-skills` | "find a skill for X", "how do I do X" | Discover and install agent skills |

## Project Context

- **Stack**: TypeScript monorepo (pnpm workspaces)
- **Apps**: `apps/service` (Express + Vitest), `apps/desktop` (Tauri v2 + React + Vite)
- **Packages**: domain, riot-client, analyzer, llm, config
- **Test runner**: Vitest (apps/service), Node test runner (integration)
- **Quality**: ESLint + @typescript-eslint, Prettier, tsc --noEmit
- **Engram project key**: `lol-coach`

## SDD Engram Topic Keys

| Key | Content |
|-----|---------|
| `sdd-init/lol-coach` | Project context, stack, architecture |
| `sdd/lol-coach/testing-capabilities` | Test runner, layers, coverage, quality tools |
| `skill-registry` | This registry (also in engram) |
