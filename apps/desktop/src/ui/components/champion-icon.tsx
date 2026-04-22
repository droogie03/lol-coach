import { useState } from 'react';
import { championIconUrl } from '../../lib/ddragon';

interface Props {
  championName: string;
  size?: number;
  className?: string;
  rounded?: 'sm' | 'md' | 'full';
}

const ROUNDED: Record<string, string> = {
  sm: 'rounded',
  md: 'rounded-lg',
  full: 'rounded-full',
};

export function ChampionIcon({ championName, size = 48, className = '', rounded = 'md' }: Props) {
  const [failed, setFailed] = useState(false);
  const rnd = ROUNDED[rounded] ?? 'rounded-lg';

  if (failed) {
    return (
      <div
        className={`bg-surface-2 border border-border flex items-center justify-center font-bold text-text-muted ${rnd} ${className}`}
        style={{ width: size, height: size, fontSize: size * 0.3 }}
      >
        {championName.slice(0, 2)}
      </div>
    );
  }

  return (
    <img
      src={championIconUrl(championName)}
      alt={championName}
      width={size}
      height={size}
      className={`object-cover ${rnd} ${className}`}
      style={{ width: size, height: size }}
      onError={() => setFailed(true)}
    />
  );
}
