import { Router, type IRouter } from 'express';
import { getDb } from '../../db/sqlite.js';

export const healthRouter: IRouter = Router();

const VERSION = '0.1.0';

healthRouter.get('/health', (_req, res) => {
  try {
    const db = getDb();
    db.prepare('SELECT 1').get();

    const matchCount = (db.prepare('SELECT COUNT(*) as n FROM matches').get() as { n: number }).n;
    const playerCount = (db.prepare('SELECT COUNT(*) as n FROM player_accounts').get() as { n: number }).n;
    const analysisCount = (db.prepare('SELECT COUNT(*) as n FROM match_scores').get() as { n: number }).n;

    res.json({
      status: 'ok',
      version: VERSION,
      db: 'ok',
      ts: new Date().toISOString(),
      stats: { matches: matchCount, players: playerCount, analyses: analysisCount },
    });
  } catch {
    res.status(503).json({ status: 'error', db: 'unavailable', version: VERSION });
  }
});

healthRouter.get('/debug/export/:matchId/:puuid/markdown', (req, res) => {
  try {
    const { matchId, puuid } = req.params;
    const db = getDb();

    type InsightRow = { category: string; severity: string; title: string; summary: string; recommended_action: string | null; timestamp_ms_start: number | null };
    type ScoreRow = { farming: number; vision: number; fighting: number; macro: number; survivability: number; overall: number };
    type LlmRow = { output_text: string };
    type ParticipantRow = { champion_name: string; win: number; kills: number; deaths: number; assists: number; riot_role_derived: string | null };
    type MatchRow = { game_duration_seconds: number; game_creation: string };

    const match = db.prepare('SELECT game_duration_seconds, game_creation FROM matches WHERE match_id = ?').get(matchId) as MatchRow | undefined;
    const participant = db.prepare('SELECT champion_name, win, kills, deaths, assists, riot_role_derived FROM participants WHERE match_id = ? AND puuid = ?').get(matchId, puuid) as ParticipantRow | undefined;
    const insights = db.prepare('SELECT category, severity, title, summary, recommended_action, timestamp_ms_start FROM insights WHERE match_id = ? AND player_puuid = ? ORDER BY timestamp_ms_start').all(matchId, puuid) as InsightRow[];
    const scores = db.prepare('SELECT farming, vision, fighting, macro, survivability, overall FROM match_scores WHERE match_id = ? AND player_puuid = ?').get(matchId, puuid) as ScoreRow | undefined;
    const llmRow = db.prepare('SELECT output_text FROM llm_generations WHERE match_id = ? AND player_puuid = ? ORDER BY created_at DESC LIMIT 1').get(matchId, puuid) as LlmRow | undefined;
    const llm = llmRow ? JSON.parse(llmRow.output_text) as { matchSummary?: string; topMistakes?: Array<{ title: string; action: string }>; nextGameFocus?: string[] } : null;

    const lines: string[] = [];
    lines.push(`# Análisis — ${matchId}`);
    lines.push('');

    if (participant && match) {
      const result = participant.win ? '**Victoria**' : '**Derrota**';
      const dur = Math.round(match.game_duration_seconds / 60);
      lines.push(`${result} · ${participant.champion_name} (${participant.riot_role_derived ?? 'ROL?'}) · ${participant.kills}/${participant.deaths}/${participant.assists} · ${dur} min`);
      lines.push('');
    }

    if (scores) {
      lines.push('## Puntuación');
      lines.push('');
      lines.push(`| Global | Farmeo | Visión | Peleas | Macro | Superv. |`);
      lines.push(`|--------|--------|--------|--------|-------|---------|`);
      lines.push(`| **${scores.overall}** | ${scores.farming} | ${scores.vision} | ${scores.fighting} | ${scores.macro} | ${scores.survivability} |`);
      lines.push('');
    }

    if (llm?.matchSummary) {
      lines.push('## Resumen IA');
      lines.push('');
      lines.push(`> ${llm.matchSummary}`);
      lines.push('');
    }

    if (insights.length > 0) {
      lines.push('## Errores detectados');
      lines.push('');
      for (const ins of insights) {
        const min = ins.timestamp_ms_start ? ` (min ${Math.floor(ins.timestamp_ms_start / 60000)})` : '';
        lines.push(`### ${ins.title}${min}`);
        lines.push('');
        lines.push(`**Categoría:** ${ins.category} · **Severidad:** ${ins.severity}`);
        lines.push('');
        lines.push(ins.summary);
        if (ins.recommended_action) {
          lines.push('');
          lines.push(`→ ${ins.recommended_action}`);
        }
        lines.push('');
      }
    }

    if (llm?.nextGameFocus && llm.nextGameFocus.length > 0) {
      lines.push('## Próxima partida — enfócate en');
      lines.push('');
      for (const f of llm.nextGameFocus) {
        lines.push(`- ${f}`);
      }
      lines.push('');
    }

    const markdown = lines.join('\n');
    res.setHeader('Content-Disposition', `attachment; filename="match-${matchId.slice(-8)}-analysis.md"`);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.send(markdown);
  } catch {
    res.status(500).json({ error: 'Markdown export failed' });
  }
});

healthRouter.get('/debug/export/:matchId/:puuid', (req, res) => {
  try {
    const { matchId, puuid } = req.params;
    const db = getDb();

    const match = db.prepare('SELECT * FROM matches WHERE match_id = ?').get(matchId);
    const participants = db.prepare('SELECT * FROM participants WHERE match_id = ?').all(matchId);
    const insights = db.prepare('SELECT * FROM insights WHERE match_id = ? AND player_puuid = ?').all(matchId, puuid);
    const scores = db.prepare('SELECT * FROM match_scores WHERE match_id = ? AND player_puuid = ?').get(matchId, puuid);
    const llmGen = db.prepare('SELECT output_text FROM llm_generations WHERE match_id = ? AND player_puuid = ? ORDER BY created_at DESC LIMIT 1').get(matchId, puuid) as { output_text: string } | undefined;

    const payload = {
      exportedAt: new Date().toISOString(),
      match,
      participants,
      insights,
      scores,
      llmOutput: llmGen ? JSON.parse(llmGen.output_text) : null,
    };

    res.setHeader('Content-Disposition', `attachment; filename="match-${matchId}-${puuid.slice(0, 8)}.json"`);
    res.setHeader('Content-Type', 'application/json');
    res.json(payload);
  } catch {
    res.status(500).json({ error: 'Export failed' });
  }
});
