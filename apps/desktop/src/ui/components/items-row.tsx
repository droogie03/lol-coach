import { useState } from 'react';
import { itemIconUrl } from '../../lib/ddragon';

interface ItemSlotProps {
  itemId: number;
  size?: number;
  isTrinket?: boolean;
}

function ItemSlot({ itemId, size = 28, isTrinket = false }: ItemSlotProps) {
  const [failed, setFailed] = useState(false);
  const url = itemIconUrl(itemId);

  if (!url || failed) {
    return (
      <div
        className={`bg-surface-2 border border-border/60 ${isTrinket ? 'rounded-full' : 'rounded'}`}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <img
      src={url}
      alt={`Item ${itemId}`}
      width={size}
      height={size}
      className={`object-cover ${isTrinket ? 'rounded-full' : 'rounded'}`}
      style={{ width: size, height: size }}
      onError={() => setFailed(true)}
    />
  );
}

interface Props {
  items: number[] | null;
  size?: number;
  showTrinket?: boolean;
}

export function ItemsRow({ items, size = 28, showTrinket = true }: Props) {
  if (!items) {
    return (
      <div className="flex gap-1">
        {Array.from({ length: showTrinket ? 7 : 6 }).map((_, i) => (
          <div
            key={i}
            className={`bg-surface-2 border border-border/40 ${i === 6 ? 'rounded-full' : 'rounded'}`}
            style={{ width: size, height: size }}
          />
        ))}
      </div>
    );
  }

  // slots 0-5 = regular items, slot 6 = trinket
  const regularSlots = items.slice(0, 6);
  const trinket = items[6] ?? 0;

  return (
    <div className="flex gap-1 items-center">
      {regularSlots.map((id, i) => (
        <ItemSlot key={i} itemId={id} size={size} />
      ))}
      {showTrinket && (
        <>
          <div className="w-px h-5 bg-border mx-0.5" />
          <ItemSlot itemId={trinket} size={size} isTrinket />
        </>
      )}
    </div>
  );
}
