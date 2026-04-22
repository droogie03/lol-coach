import { useState } from 'react';
import {
  parseRunes,
  keystoneIconUrl,
  runeStyleIconUrl,
  RUNE_STYLES,
} from '../../lib/ddragon';

interface Props {
  runes: unknown;
  size?: 'sm' | 'md';
}

function DDragonImg({
  src,
  alt,
  size,
  className = '',
  circle = false,
}: {
  src: string | null;
  alt: string;
  size: number;
  className?: string;
  circle?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`bg-surface-2 border border-border/40 flex items-center justify-center ${circle ? 'rounded-full' : 'rounded'} ${className}`}
        style={{ width: size, height: size }}
      >
        <span className="text-text-muted/40 text-xs">?</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      className={`object-contain ${circle ? 'rounded-full' : 'rounded'} ${className}`}
      style={{ width: size, height: size }}
      onError={() => setFailed(true)}
    />
  );
}

export function RuneDisplay({ runes, size = 'sm' }: Props) {
  const parsed = parseRunes(runes);
  if (!parsed) return null;

  const keystoneSize = size === 'md' ? 36 : 28;
  const pathSize = size === 'md' ? 22 : 18;

  const primaryInfo = RUNE_STYLES[parsed.primaryStyle];
  const secondaryInfo = RUNE_STYLES[parsed.secondaryStyle];

  return (
    <div className="flex items-center gap-1.5">
      {/* Keystone */}
      <div className="relative">
        <DDragonImg
          src={keystoneIconUrl(parsed.keystone)}
          alt="keystone"
          size={keystoneSize}
          className="brightness-110"
          circle
        />
        {primaryInfo && (
          <div
            className="absolute -bottom-1 -right-1 w-3 h-3 rounded-full border border-bg"
            style={{ backgroundColor: primaryInfo.color }}
          />
        )}
      </div>

      {/* Secondary path */}
      {secondaryInfo && (
        <DDragonImg
          src={runeStyleIconUrl(parsed.secondaryStyle)}
          alt={secondaryInfo.name}
          size={pathSize}
          circle
        />
      )}

      {/* Style names */}
      {size === 'md' && primaryInfo && (
        <div className="text-xs text-text-muted leading-tight">
          <p style={{ color: primaryInfo.color }}>{primaryInfo.name}</p>
          {secondaryInfo && <p className="text-text-muted/70">{secondaryInfo.name}</p>}
        </div>
      )}
    </div>
  );
}
