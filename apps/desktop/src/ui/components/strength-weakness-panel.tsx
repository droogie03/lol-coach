interface Props {
  strengths: string[];
  weaknesses: string[];
}

export function StrengthWeaknessPanel({ strengths, weaknesses }: Props) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <div className="bg-surface border border-green-500/20 rounded-lg p-4">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-2 h-2 rounded-full bg-green-400" />
          <h3 className="text-sm font-semibold text-green-400">Fortalezas</h3>
        </div>
        {strengths.length === 0 ? (
          <p className="text-text-muted text-xs">Analiza más partidas para detectar fortalezas.</p>
        ) : (
          <ul className="space-y-2">
            {strengths.map((s, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <span className="text-green-400 mt-0.5 flex-shrink-0">✓</span>
                <span className="text-text-muted">{s}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="bg-surface border border-red-500/20 rounded-lg p-4">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-2 h-2 rounded-full bg-red-400" />
          <h3 className="text-sm font-semibold text-red-400">Debilidades</h3>
        </div>
        {weaknesses.length === 0 ? (
          <p className="text-text-muted text-xs">Analiza más partidas para detectar patrones.</p>
        ) : (
          <ul className="space-y-2">
            {weaknesses.map((w, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <span className="text-red-400 mt-0.5 flex-shrink-0">!</span>
                <span className="text-text-muted">{w}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
