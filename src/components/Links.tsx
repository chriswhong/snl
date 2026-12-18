import { memo } from 'react';
import { STROKE, cx } from '../lib';

export interface LinkPath {
  id: string;
  d: string;
  tier: number;
  /** Cast tenure segment: drawn heavier, since it's the point of the view. */
  straight?: boolean;
  /** Lead-out to stints outside the season range: drawn dashed, for the active person only, with a label at its end. */
  stub?: { x: number; y: number; text: string; below: boolean };
}

const FILL: Record<number, string> = { 2: 'fill-c2', 3: 'fill-c3', 4: 'fill-c4', 5: 'fill-gold' };

interface Props {
  paths: LinkPath[];
  activeId: string | null;
  width: number;
  height: number;
  hidden: boolean;
}

/** SVG overlay (behind the circles) joining each repeat host's consecutive stints. */
export default memo(function Links({ paths, activeId, width, height, hidden }: Props) {
  if (hidden) return null;
  return (
    <svg aria-hidden="true" width={width} height={height} className="pointer-events-none absolute top-0 left-0 z-0 overflow-visible">
      {paths.map((p, i) => !p.stub && (
        <path
          key={i}
          d={p.d}
          className={cx('link fill-none transition-opacity duration-150 [stroke-linecap:round]', p.straight ? 'stroke-[3]' : 'stroke-[1.4]', STROKE[p.tier], p.id === activeId && 'on')}
          style={p.straight ? { opacity: 0.6 } : undefined}
        />
      ))}
    </svg>
  );
});

/**
 * The active person's links, drawn *above* the circles. In a full-width grid a
 * link mostly runs behind other circles, so underneath it would be hidden.
 */
export const ActiveLinks = memo(function ActiveLinks({ paths, activeId, width, height }: Omit<Props, 'hidden'>) {
  if (!activeId) return null;
  const mine = paths.filter((p) => p.id === activeId);
  if (!mine.length) return null;
  return (
    <svg aria-hidden="true" width={width} height={height} className="pointer-events-none absolute top-0 left-0 z-[5] overflow-visible">
      {mine.map((p, i) => (
        <g key={i}>
          <path d={p.d} className="fill-none stroke-bg stroke-[5] [stroke-linecap:round]" opacity={0.85} />
          <path
            d={p.d}
            className={cx('fill-none stroke-[2.2] [stroke-linecap:round]', STROKE[p.tier])}
            style={{ opacity: p.stub ? 0.8 : 1 }}
            strokeDasharray={p.stub ? '2 5' : undefined}
          />
          {p.stub && (
            <text
              x={p.stub.x}
              y={p.stub.y + (p.stub.below ? 14 : -6)}
              textAnchor="middle"
              className={cx('stroke-bg text-[11px] font-semibold [paint-order:stroke] [stroke-width:4px]', FILL[p.tier])}
            >
              {p.stub.text}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
});

/**
 * Curve between two circle centres. Same row: a small hop over the circles in
 * between. Different rows: bow out toward the nearer edge, further for longer gaps.
 * `s` scales the fixed offsets so the minimap can draw the same shapes small.
 */
export function curve([x1, y1]: number[], [x2, y2]: number[], midX: number, s = 1) {
  const dy = Math.abs(y2 - y1);
  if (dy < 4 * s) {
    const h = Math.min(14 * s + Math.abs(x2 - x1) * 0.18, 48 * s);
    return `M${x1},${y1} C${x1},${y1 - h} ${x2},${y2 - h} ${x2},${y2}`;
  }
  const side = (x1 + x2) / 2 < midX ? -1 : 1;
  const bow = side * Math.min(24 * s + dy * 0.12, 150 * s);
  return `M${x1},${y1} C${x1 + bow},${y1 + dy * 0.15} ${x2 + bow},${y2 - dy * 0.15} ${x2},${y2}`;
}
