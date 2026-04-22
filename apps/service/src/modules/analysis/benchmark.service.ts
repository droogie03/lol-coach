import { getDb } from '../../db/sqlite.js';
import { randomUUID } from 'crypto';

export interface BenchmarkEntry {
  metricKey: string;
  label: string;
  playerValue: number;
  p25: number;
  p50: number;
  p75: number;
  percentile: number;
  rating: 'below' | 'average' | 'above' | 'great';
}

export interface BenchmarkReport {
  role: string;
  entries: BenchmarkEntry[];
}

// Gold–Plat heuristic baselines per role (based on aggregated public match data)
const ROLE_BASELINES: Record<string, Record<string, { p25: number; p50: number; p75: number; p90: number }>> = {
  TOP: {
    csPerMin:          { p25: 5.8, p50: 6.5, p75: 7.3, p90: 8.0 },
    visionPerMin:      { p25: 0.22, p50: 0.30, p75: 0.39, p90: 0.50 },
    kda:               { p25: 1.8, p50: 2.6, p75: 3.8, p90: 5.5 },
    killParticipation: { p25: 0.48, p50: 0.58, p75: 0.68, p90: 0.78 },
    damageShare:       { p25: 0.18, p50: 0.22, p75: 0.27, p90: 0.32 },
  },
  JUNGLE: {
    csPerMin:          { p25: 5.2, p50: 6.0, p75: 6.9, p90: 7.7 },
    visionPerMin:      { p25: 0.25, p50: 0.34, p75: 0.44, p90: 0.56 },
    kda:               { p25: 2.0, p50: 2.9, p75: 4.2, p90: 6.0 },
    killParticipation: { p25: 0.60, p50: 0.70, p75: 0.79, p90: 0.87 },
    damageShare:       { p25: 0.16, p50: 0.20, p75: 0.25, p90: 0.30 },
  },
  MIDDLE: {
    csPerMin:          { p25: 6.2, p50: 7.0, p75: 7.9, p90: 8.8 },
    visionPerMin:      { p25: 0.22, p50: 0.30, p75: 0.39, p90: 0.50 },
    kda:               { p25: 2.0, p50: 2.9, p75: 4.2, p90: 6.0 },
    killParticipation: { p25: 0.52, p50: 0.63, p75: 0.73, p90: 0.82 },
    damageShare:       { p25: 0.22, p50: 0.27, p75: 0.32, p90: 0.37 },
  },
  BOTTOM: {
    csPerMin:          { p25: 6.5, p50: 7.3, p75: 8.2, p90: 9.1 },
    visionPerMin:      { p25: 0.18, p50: 0.25, p75: 0.34, p90: 0.44 },
    kda:               { p25: 2.0, p50: 3.0, p75: 4.5, p90: 6.5 },
    killParticipation: { p25: 0.50, p50: 0.61, p75: 0.71, p90: 0.80 },
    damageShare:       { p25: 0.24, p50: 0.29, p75: 0.34, p90: 0.39 },
  },
  UTILITY: {
    csPerMin:          { p25: 0.3, p50: 0.6, p75: 1.0, p90: 1.5 },
    visionPerMin:      { p25: 0.50, p50: 0.65, p75: 0.82, p90: 1.00 },
    kda:               { p25: 2.2, p50: 3.2, p75: 4.8, p90: 7.0 },
    killParticipation: { p25: 0.62, p50: 0.73, p75: 0.82, p90: 0.90 },
    damageShare:       { p25: 0.08, p50: 0.11, p75: 0.15, p90: 0.20 },
  },
  UNKNOWN: {
    csPerMin:          { p25: 5.8, p50: 6.6, p75: 7.4, p90: 8.2 },
    visionPerMin:      { p25: 0.22, p50: 0.30, p75: 0.40, p90: 0.52 },
    kda:               { p25: 1.9, p50: 2.8, p75: 4.0, p90: 5.8 },
    killParticipation: { p25: 0.52, p50: 0.63, p75: 0.73, p90: 0.82 },
    damageShare:       { p25: 0.18, p50: 0.22, p75: 0.27, p90: 0.32 },
  },
};

const METRIC_LABELS: Record<string, string> = {
  csPerMin: 'CS/min',
  visionPerMin: 'Visión/min',
  kda: 'KDA',
  killParticipation: 'KP%',
  damageShare: 'Daño%',
};

function percentile(value: number, p25: number, p50: number, p75: number, p90: number): number {
  if (value >= p90) return 90 + Math.min(10, ((value - p90) / (p90 - p75)) * 10);
  if (value >= p75) return 75 + ((value - p75) / (p90 - p75)) * 15;
  if (value >= p50) return 50 + ((value - p50) / (p75 - p50)) * 25;
  if (value >= p25) return 25 + ((value - p25) / (p50 - p25)) * 25;
  return Math.max(0, (value / p25) * 25);
}

function rating(pct: number): BenchmarkEntry['rating'] {
  if (pct >= 75) return 'great';
  if (pct >= 50) return 'above';
  if (pct >= 25) return 'average';
  return 'below';
}

export class BenchmarkService {
  seedRoleBaselines(): void {
    const db = getDb();
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO benchmark_snapshots
       (id, scope_type, scope_key, metric_key, p25, p50, p75, p90, sample_size, version, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    );
    const now = new Date().toISOString();
    for (const [role, metrics] of Object.entries(ROLE_BASELINES)) {
      for (const [metric, vals] of Object.entries(metrics)) {
        stmt.run(randomUUID(), 'role_baseline', role, metric, vals.p25, vals.p50, vals.p75, vals.p90, 10000, '1', now);
      }
    }
  }

  getBenchmarkReport(
    role: string,
    metrics: {
      csPerMin: number;
      visionPerMin: number;
      kda: number;
      killParticipation: number;
      damageShare: number;
    },
  ): BenchmarkReport {
    const baseline = ROLE_BASELINES[role] ?? ROLE_BASELINES['UNKNOWN']!;
    const entries: BenchmarkEntry[] = [];

    for (const [key, label] of Object.entries(METRIC_LABELS)) {
      const b = baseline[key];
      if (!b) continue;
      const playerVal = metrics[key as keyof typeof metrics];
      const pct = Math.round(percentile(playerVal, b.p25, b.p50, b.p75, b.p90));

      entries.push({
        metricKey: key,
        label,
        playerValue: parseFloat(playerVal.toFixed(2)),
        p25: b.p25,
        p50: b.p50,
        p75: b.p75,
        percentile: pct,
        rating: rating(pct),
      });
    }

    return { role, entries };
  }
}

export const benchmarkService = new BenchmarkService();
