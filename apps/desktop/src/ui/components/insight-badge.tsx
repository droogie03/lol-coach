const BADGE_STYLES: Record<string, string> = {
  'early sólido':    'bg-green-500/15 text-green-400 border-green-500/30',
  'visión débil':    'bg-blue-500/15 text-blue-400 border-blue-500/30',
  'alto riesgo':     'bg-red-500/15 text-red-400 border-red-500/30',
  'buen carry':      'bg-accent/15 text-accent border-accent/30',
  'mala conversión': 'bg-orange-500/15 text-orange-400 border-orange-500/30',
  'estable':         'bg-surface-2 text-text-muted border-border',
  'tilt probable':   'bg-red-500/15 text-red-400 border-red-500/30',
  'muy sólido':      'bg-green-500/15 text-green-400 border-green-500/30',
  'inconsistente':   'bg-orange-500/15 text-orange-400 border-orange-500/30',
  'riesgoso':        'bg-red-500/15 text-red-400 border-red-500/30',
};

const BADGE_ICONS: Record<string, string> = {
  'muy sólido':      '◆',
  'buen carry':      '⚡',
  'estable':         '●',
  'inconsistente':   '◐',
  'riesgoso':        '⚠',
  'alto riesgo':     '⚠',
  'tilt probable':   '🔥',
  'visión débil':    '👁',
  'early sólido':    '↑',
  'mala conversión': '↓',
};

const BADGE_TOOLTIPS: Record<string, string> = {
  'muy sólido':      'WR ≥60% y score ≥60 — consistente y fuerte',
  'buen carry':      'WR ≥60% — gran impacto en victorias',
  'estable':         'WR 50–59% — rendimiento consistente',
  'inconsistente':   'WR 40–49% — rendimiento variable',
  'riesgoso':        'WR <40% — alto riesgo de perder',
  'alto riesgo':     'WR <40% — tendencia a perder',
  'tilt probable':   'Alta muerte temprana — controlar emociones',
  'visión débil':    'Puntuación de visión por debajo de la media',
  'early sólido':    'Fuerte en etapa temprana de partida',
  'mala conversión': 'Ventajas no convertidas en victorias',
};

const DEFAULT_STYLE = 'bg-surface-2 text-text-muted border-border';

interface InsightBadgeProps {
  label: string;
  size?: 'sm' | 'md';
}

export function InsightBadge({ label, size = 'sm' }: InsightBadgeProps) {
  const key = label.toLowerCase();
  const style = BADGE_STYLES[key] ?? DEFAULT_STYLE;
  const icon = BADGE_ICONS[key];
  const tooltip = BADGE_TOOLTIPS[key] ?? label;
  const sizeClass = size === 'md'
    ? 'px-2.5 py-1 text-xs gap-1.5'
    : 'px-2 py-0.5 text-xs gap-1';

  return (
    <span
      className={`inline-flex items-center rounded border font-medium ${sizeClass} ${style} cursor-help transition-opacity hover:opacity-80`}
      title={tooltip}
    >
      {icon && <span className="leading-none">{icon}</span>}
      {label}
    </span>
  );
}
