export type Region = 'NA' | 'EUW' | 'EUNE' | 'KR' | 'BR' | 'LAN' | 'LAS' | 'OCE' | 'JP' | 'TR' | 'RU';

export type Platform =
  | 'NA1'
  | 'EUW1'
  | 'EUN1'
  | 'KR'
  | 'BR1'
  | 'LA1'
  | 'LA2'
  | 'OC1'
  | 'JP1'
  | 'TR1'
  | 'RU';

export type InsightCategory = 'farming' | 'vision' | 'macro' | 'fighting' | 'survivability' | 'tempo';

export type InsightSeverity = 'low' | 'medium' | 'high' | 'critical';

export type InsightSourceType = 'rule' | 'benchmark' | 'llm' | 'hybrid';

export type MatchProcessedStatus =
  | 'raw_synced'
  | 'timeline_synced'
  | 'features_computed'
  | 'rules_computed'
  | 'insights_ready'
  | 'llm_enriched'
  | 'failed';

export type JobStatus = 'pending' | 'running' | 'completed' | 'failed';

export type JobType = 'sync_matches' | 'analyze_match' | 'llm_enrich' | 'compute_trends';

export type DerivedRole = 'TOP' | 'JUNGLE' | 'MIDDLE' | 'BOTTOM' | 'UTILITY' | 'UNKNOWN';

export type QueueId = 420 | 430 | 440 | 450 | 900 | 1020 | number;
