interface KpiStatCardProps {
  label: string;
  value: string | number;
  sub?: string;
  color?: 'default' | 'green' | 'yellow' | 'red' | 'blue' | 'violet' | 'gold';
  size?: 'sm' | 'md' | 'lg';
  progress?: number; // 0–100 → shows animated bar
}

const COLOR_MAP: Record<string, string> = {
  default: 'text-text',
  green:   'text-green-400',
  yellow:  'text-yellow-400',
  red:     'text-red-400',
  blue:    'text-accent-blue',
  violet:  'text-accent-violet',
  gold:    'text-accent',
};

const BAR_COLOR_MAP: Record<string, string> = {
  default: 'bg-text/40',
  green:   'bg-green-400',
  yellow:  'bg-yellow-400',
  red:     'bg-red-400',
  blue:    'bg-accent-blue',
  violet:  'bg-accent-violet',
  gold:    'bg-accent',
};

const SIZE_MAP: Record<string, string> = {
  sm: 'text-xl',
  md: 'text-2xl',
  lg: 'text-3xl',
};

export function KpiStatCard({ label, value, sub, color = 'default', size = 'md', progress }: KpiStatCardProps) {
  return (
    <div className="bg-surface border border-border rounded-lg p-4 text-center">
      <div className={`font-bold tabular-nums ${SIZE_MAP[size]} ${COLOR_MAP[color]}`}>
        {value}
      </div>
      <div className="text-xs text-text-muted mt-1">{label}</div>
      {sub && <div className="text-xs text-text-muted/60 mt-0.5">{sub}</div>}
      {progress !== undefined && (
        <div className="mt-2 h-1 bg-surface-2 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ease-out ${BAR_COLOR_MAP[color]}`}
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      )}
    </div>
  );
}
