import { useState } from 'react';
import { spellIconUrl } from '../../lib/ddragon';

function SpellIcon({ spellId, size }: { spellId: string; size: number }) {
  const [failed, setFailed] = useState(false);
  const url = spellIconUrl(spellId);

  if (!url || failed) {
    return (
      <div
        className="bg-surface-2 border border-border/40 rounded flex items-center justify-center text-text-muted/40 text-xs"
        style={{ width: size, height: size }}
      >
        ?
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={`Spell ${spellId}`}
      width={size}
      height={size}
      className="rounded object-cover"
      style={{ width: size, height: size }}
      onError={() => setFailed(true)}
    />
  );
}

interface Props {
  spells: string[] | null;
  size?: number;
}

export function SummonerSpells({ spells, size = 24 }: Props) {
  if (!spells || spells.length < 2) {
    return (
      <div className="flex flex-col gap-0.5">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="bg-surface-2 border border-border/40 rounded"
            style={{ width: size, height: size }}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-0.5">
      <SpellIcon spellId={spells[0]!} size={size} />
      <SpellIcon spellId={spells[1]!} size={size} />
    </div>
  );
}
