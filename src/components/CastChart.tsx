import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CastMember, Person, Season } from '../types';
import { decadeOf } from '../lib';

/** Fill colors per tenure tier (1 = one season … 5 = ten or more). */
const FILL: Record<number, string> = {
  1: 'var(--color-muted)',
  2: 'var(--color-c2)',
  3: 'var(--color-c3)',
  4: 'var(--color-c4)',
  5: 'var(--color-gold)',
};

const ROW = 18; // px per season
const TOP = 84; // room for the angled names of season-1 members
const RIGHT = 64; // room for the last names, which lean right
const ANGLE = -55; // name labels, degrees
const LABEL = 92; // season gutter
const MIN_STEP = 3; // narrower than this and the chart scrolls sideways

/** A vertical bar from y1 to y2, rounded only on the ends that are real starts/ends. */
function barPath(cx: number, y1: number, y2: number, w: number, roundTop: boolean, roundBottom: boolean) {
  const l = cx - w / 2;
  const r = cx + w / 2;
  const k = Math.min(w / 2, (y2 - y1) / 2);
  const top = roundTop ? `M${l},${y1 + k} A${k},${k} 0 0 1 ${r},${y1 + k}` : `M${l},${y1} L${r},${y1}`;
  const bottom = roundBottom ? `L${r},${y2 - k} A${k},${k} 0 0 1 ${l},${y2 - k}` : `L${r},${y2} L${l},${y2}`;
  return `${top} ${bottom} Z`;
}

type Props = {
  cast: CastMember[];
  seasons: Season[];
  people: Record<string, Person>;
  range: [number, number];
  countOf: (id: string) => number;
  tierOf: (n: number) => number;
  isMatch: (id: string) => boolean;
  /** Seasons in which this cast member hosted an episode. */
  hostedSeasons: (id: string) => number[];
  activeId: string | null;
  register: (key: string, el: HTMLElement | null) => void;
};

/**
 * Cast succession: one thin vertical line per cast member, left to right in the
 * order they joined, top to bottom by season. A return stint continues in the
 * same column, joined to the earlier run by a dotted line.
 */
export function CastChart({ cast, seasons, people, range, countOf, tierOf, isMatch, hostedSeasons, activeId, register }: Props) {
  const [lo, hi] = range;
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1200);
  useLayoutEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // Succession order: first season, then Wikipedia's list order. Only members with a season in range.
  const members = useMemo(
    () =>
      cast
        .map((c, i) => ({ c, i }))
        .filter(({ c }) => c.stints.some(([a, b]) => b >= lo && a <= hi))
        .sort((x, y) => x.c.stints[0][0] - y.c.stints[0][0] || x.i - y.i)
        .map(({ c }) => c),
    [cast, lo, hi],
  );

  const shown = seasons.filter((s) => s.season >= lo && s.season <= hi);
  const step = Math.max(MIN_STEP, (width - LABEL - RIGHT) / Math.max(1, members.length));
  const W = LABEL + step * members.length + RIGHT;
  // Names sit above each line's top, leaning up-right into the empty space left by
  // later joiners (columns to the right always start the same season or later).
  const fs = Math.max(7, Math.min(11, step * 1.2));
  const H = TOP + shown.length * ROW + 8;
  const bar = Math.max(2, Math.min(14, step * 0.62));
  const y = (s: number) => TOP + (Math.max(lo, Math.min(hi + 1, s)) - lo) * ROW;
  const x = (i: number) => LABEL + step * i + step / 2;

  let lastDecade = 0;
  return (
    <div ref={wrap} className="overflow-x-auto">
      <svg width={W} height={H} className="block" role="img" aria-label="Cast members by season, in order of joining">
        {/* Season rows and decade rules */}
        {shown.map((s, k) => {
          const d = decadeOf(s.start);
          const rule = d !== lastDecade;
          lastDecade = d;
          const top = TOP + k * ROW;
          return (
            <g key={s.season}>
              {k % 2 === 0 && <rect x={LABEL} y={top} width={W - LABEL - RIGHT} height={ROW} fill="var(--color-panel)" opacity={0.5} />}
              {rule && (
                <>
                  <line x1={0} x2={W} y1={top} y2={top} stroke="var(--color-gold)" strokeOpacity={0.55} />
                  <text x={0} y={top + 13} className="fill-gold font-serif text-[13px] italic">
                    {d}s
                  </text>
                </>
              )}
              <text x={LABEL - 8} y={top + 13} textAnchor="end" className="fill-muted text-[11px] tabular-nums">
                <tspan className="fill-ink font-bold">{s.season}</tspan> {String(s.start).slice(2)}–{String(s.start + 1).slice(2)}
              </text>
            </g>
          );
        })}

        {/* Inactive members first, so the hovered one sits on top */}
        {[...members.keys()]
          .sort((a, b) => Number(members[a].id === activeId) - Number(members[b].id === activeId))
          .map((i) => {
            const c = members[i];
            const n = countOf(c.id);
            const on = isMatch(c.id);
            const hi_ = c.id === activeId;
            const cx = x(i);
            const vis = c.stints.filter(([a, b]) => b >= lo && a <= hi);
            const firstKey = `c:${c.id}:${Math.max(lo, vis[0][0])}`;
            const hostDots = [...new Set(hostedSeasons(c.id))].filter((s) => s >= lo && s <= hi);
            return (
              <g
                key={c.id}
                data-key={firstKey}
                data-off={on ? undefined : ''}
                className={on ? 'cursor-pointer' : undefined}
                opacity={activeId ? (hi_ ? 1 : on ? 0.35 : 0.1) : on ? 1 : 0.14}
              >
                <title>{people[c.id]?.name}</title>
                {/* hit areas: the column's width, but only where the line actually is */}
                {vis.map(([a, b]) => (
                  <rect key={`hit${a}`} x={cx - step / 2} y={y(a)} width={step} height={y(b + 1) - y(a)} fill="transparent" />
                ))}
                {hostDots.map((s) => (
                  <rect key={`hitH${s}`} x={cx - step / 2} y={y(s)} width={step} height={ROW} fill="transparent" />
                ))}
                {vis.slice(1).map(([a], k) => (
                  <line
                    key={`gap${k}`}
                    x1={cx}
                    x2={cx}
                    y1={y(vis[k][1] + 1)}
                    y2={y(a)}
                    stroke={FILL[tierOf(n)]}
                    strokeWidth={Math.max(1, bar / 3)}
                    strokeDasharray="2 3"
                    pointerEvents="none"
                    opacity={0.8}
                  />
                ))}
                {vis.map(([a, b]) => {
                  // A stint cut off by the season filter runs flush to the edge with a square end,
                  // so it doesn't look like it started (or ended) there.
                  const cutTop = a < lo;
                  const cutBottom = b > hi;
                  const y1 = y(a) + (cutTop ? 0 : 2);
                  const y2 = y(b + 1) - (cutBottom ? 0 : 2);
                  return (
                    <path
                      key={a}
                      ref={(el) => {
                        for (let s = a; s <= b; s++) register(`c:${c.id}:${s}`, el as unknown as HTMLElement | null);
                      }}
                      d={barPath(cx, y1, Math.max(y1 + 2, y2), bar, !cutTop, !cutBottom)}
                      fill={FILL[tierOf(n)]}
                      stroke={hi_ ? 'var(--color-ink)' : 'none'}
                      strokeWidth={1.5}
                    />
                  );
                })}
                <text
                  x={cx}
                  y={y(vis[0][0]) - 3}
                  transform={`rotate(${ANGLE} ${cx} ${y(vis[0][0]) - 3})`}
                  fontSize={fs}
                  pointerEvents="none"
                  className={hi_ ? 'fill-ink font-bold' : 'fill-muted'}
                >
                  {people[c.id]?.name}
                </text>
                {/* A hollow dot in each season they hosted (often after leaving the cast). */}
                {hostDots.map((s) => (
                  <circle
                    key={`host${s}`}
                    cx={cx}
                    cy={y(s) + ROW / 2}
                    r={Math.max(2, Math.min(4.5, bar / 2))}
                    fill="var(--color-bg)"
                    stroke="var(--color-ink)"
                    strokeWidth={1.25}
                  />
                ))}
              </g>
            );
          })}
      </svg>
    </div>
  );
}
