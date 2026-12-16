import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faChevronUp, faMap } from '@fortawesome/free-solid-svg-icons';
import type { Appearance, Person, Season } from '../types';
import { decadeOf, tier } from '../lib';
import { curve } from './Links';

interface Props {
  seasons: Season[];
  bySeason: Map<number, Appearance[]>;
  byPerson: Map<string, Appearance[]>;
  people: Record<string, Person>;
  countOf: (id: string) => number;
  isOn: (a: Appearance) => boolean;
  range: [number, number];
  activeId: string | null;
  activeKey: string | null;
  visible: [number, number] | null;
  onSeason: (season: number, smooth: boolean) => void;
  onPick: (key: string) => void;
  /** Columns in the main grid right now: the minimap wraps each season the same way. */
  cols: number;
  /** Cast: each appearance has a fixed column and a season is always one row. */
  fixed?: boolean;
}

// Geometry: one dot per stint, wrapped like the main grid; small gap between seasons.
const P = 5; // dot pitch
const RP = 6; // row pitch
const LABEL = 30;
const PAD = 4;
const SG = 2.5; // gap between seasons
const MAX_W = 216; // px on screen; the sidebar has a fixed width so it can't feed back into the grid's column count
const MINI = 0.12; // curve scale relative to the main chart

const TIER_COLOR: Record<number, string> = {
  1: 'var(--color-ink)',
  2: 'var(--color-c2)',
  3: 'var(--color-c3)',
  4: 'var(--color-c4)',
  5: 'var(--color-gold)',
};

export default function Minimap(props: Props) {
  const { seasons, bySeason, byPerson, people, countOf, range, activeId, activeKey, visible, onSeason, onPick } = props;
  const [open, setOpen] = useState(true);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const cols = Math.max(4, props.cols);

  // Season blocks: top y and number of wrapped rows, mirroring the main grid.
  const { blocks, H } = useMemo(() => {
    const blocks = new Map<number, { y0: number; rows: number }>();
    let y = PAD;
    for (const s of seasons) {
      const rows = props.fixed ? 1 : Math.max(1, Math.ceil(bySeason.get(s.season)!.length / cols));
      blocks.set(s.season, { y0: y, rows });
      y += rows * RP + SG;
    }
    return { blocks, H: y - SG + PAD };
  }, [seasons, bySeason, cols, props.fixed]);
  const W = LABEL + cols * P + PAD;

  const pos = useMemo(() => {
    const m = new Map<string, [number, number]>();
    for (const [season, list] of bySeason) {
      const { y0 } = blocks.get(season)!;
      list.forEach((a, i) =>
        m.set(a.key, a.col !== undefined ? [LABEL + a.col * P + P / 2, y0 + RP / 2] : [LABEL + (i % cols) * P + P / 2, y0 + Math.floor(i / cols) * RP + RP / 2]),
      );
    }
    return m;
  }, [bySeason, blocks, cols]);

  // Always the sidebar's full width; if that makes it taller than the room under
  // the sticky filter bar (published as --bar-h), the map scrolls inside the sidebar.
  const room = () => innerHeight - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar-h')) || 120) - 70;
  const [maxH, setMaxH] = useState(room);
  useEffect(() => {
    const on = () => setMaxH(room());
    addEventListener('resize', on);
    addEventListener('bar-resize', on);
    return () => {
      removeEventListener('resize', on);
      removeEventListener('bar-resize', on);
    };
  }, []);
  const scale = MAX_W / W;

  // Keep the on-screen seasons in view inside the (possibly scrolling) map.
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = scrollRef.current;
    if (!box || !visible || drag.current) return;
    const top = blocks.get(visible[0])!.y0 * scale;
    const bottom = (blocks.get(visible[1])!.y0 + blocks.get(visible[1])!.rows * RP) * scale;
    if (top < box.scrollTop || bottom - top > box.clientHeight) box.scrollTop = top - 8;
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight + 8;
  }, [visible, blocks, scale, open]);

  // Pointer → season row / stint under it.
  const hit = (e: React.PointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const y = ((e.clientY - r.top) / r.height) * H;
    // last season whose block starts at or above the pointer
    let season = seasons[0].season;
    for (const s of seasons) if (blocks.get(s.season)!.y0 <= y) season = s.season;
    const { y0, rows } = blocks.get(season)!;
    const row = Math.floor((y - y0) / RP);
    const col = Math.floor((x - LABEL) / P);
    const list = bySeason.get(season) ?? [];
    const app = col < 0 || col >= cols || row >= rows ? undefined : props.fixed ? list.find((a) => a.col === col) : list[row * cols + col];
    return { season, app };
  };
  const inRange = (s: number) => s >= range[0] && s <= range[1];

  const active = activeId ? byPerson.get(activeId)!.filter((a) => inRange(a.season)) : [];
  const color = activeId ? TIER_COLOR[tier(countOf(activeId))] : '';

  return (
    <aside className="sticky top-[calc(var(--bar-h,120px)+16px)] mt-4 hidden w-[236px] shrink-0 rounded-xl border border-faint bg-panel lg:block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-xs font-semibold text-muted hover:text-ink"
      >
        <FontAwesomeIcon icon={faMap} className="text-[11px]" />
        <span className="max-w-[130px] truncate text-left">{activeId ? people[activeId].name : 'All seasons'}</span>
        {activeId && <span className="font-normal">· {active.length}</span>}
        <FontAwesomeIcon icon={open ? faChevronDown : faChevronUp} className="ml-auto text-[10px]" />
      </button>
      {open && (
        <div ref={scrollRef} style={{ maxHeight: maxH }} className="overflow-y-auto overscroll-contain px-2 pb-2">
        <svg
          ref={svgRef}
          width={W * scale}
          height={H * scale}
          viewBox={`0 0 ${W} ${H}`}
          className="block cursor-pointer touch-none select-none"
          role="img"
          aria-label="Minimap of all seasons. Click or drag to scroll; click a dot to jump to that host."
          onPointerDown={(e) => {
            svgRef.current!.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, moved: false };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) return;
            d.moved = true;
            const { season } = hit(e);
            if (inRange(season)) onSeason(season, false);
          }}
          onPointerUp={(e) => {
            const d = drag.current;
            drag.current = null;
            if (!d || d.moved) return;
            const { season, app } = hit(e);
            if (app?.id && inRange(season) && props.isOn(app)) onPick(app.key);
            else if (inRange(season)) onSeason(season, true);
          }}
        >
          {/* seasons currently on screen */}
          {visible && (
            <rect
              x={LABEL - 3}
              y={blocks.get(visible[0])!.y0 - 1}
              width={W - LABEL + 1}
              height={blocks.get(visible[1])!.y0 + blocks.get(visible[1])!.rows * RP - blocks.get(visible[0])!.y0 + 2}
              rx={2}
              className="fill-ink/8 stroke-ink/40"
              strokeWidth={0.6}
            />
          )}
          <Labels seasons={seasons} range={range} width={W} blocks={blocks} />
          <Dots bySeason={bySeason} people={people} pos={pos} isOn={props.isOn} range={range} dim={!!activeId} />
          {active.length > 0 && (
            <g>
              <path
                d={active
                  .slice(1)
                  .map((a, i) => {
                    const [p0, p1] = [pos.get(active[i].key)!, pos.get(a.key)!];
                    // cast tenure: straight down the column, like the main view
                    return props.fixed && a.col === active[i].col && a.season === active[i].season + 1
                      ? `M${p0[0]},${p0[1]} L${p1[0]},${p1[1]}`
                      : curve(p0, p1, LABEL + (cols * P) / 2, MINI);
                  })
                  .join(' ')}
                fill="none"
                stroke={color}
                strokeWidth={0.9}
                strokeLinecap="round"
              />
              {active.map((a) => {
                const [x, y] = pos.get(a.key)!;
                return (
                  <circle
                    key={a.key}
                    cx={x}
                    cy={y}
                    r={a.key === activeKey ? 2.8 : 2.1}
                    fill={a.key === activeKey ? 'var(--color-ink)' : color}
                    stroke="var(--color-bg)"
                    strokeWidth={0.6}
                  />
                );
              })}
            </g>
          )}
        </svg>
        </div>
      )}
    </aside>
  );
}

/** Decade rules + year labels (at each decade's first season). */
const Labels = memo(function Labels({
  seasons,
  range,
  width,
  blocks,
}: {
  seasons: Season[];
  range: [number, number];
  width: number;
  blocks: Map<number, { y0: number; rows: number }>;
}) {
  return (
    <g className="fill-muted" fontSize={4.6} fontFamily="var(--font-sans)">
      {seasons.map((s, i) =>
        i > 0 && decadeOf(s.start) !== decadeOf(seasons[i - 1].start) ? (
          <line key={`d${s.season}`} x1={2} x2={width - PAD} y1={blocks.get(s.season)!.y0 - SG / 2} y2={blocks.get(s.season)!.y0 - SG / 2} stroke="var(--color-gold)" strokeOpacity={0.45} strokeWidth={0.5} />
        ) : null,
      )}
      {seasons.map((s, i) =>
        i === 0 || decadeOf(s.start) !== decadeOf(seasons[i - 1].start) ? (
          <text
            key={s.season}
            x={LABEL - 5}
            y={blocks.get(s.season)!.y0 + RP / 2 + 1.6}
            textAnchor="end"
            opacity={s.season >= range[0] && s.season <= range[1] ? 1 : 0.35}
          >
            {i === 0 ? s.start : `${decadeOf(s.start)}s`}
          </text>
        ) : null,
      )}
    </g>
  );
});

const Dots = memo(function Dots({
  bySeason,
  people,
  pos,
  isOn,
  range,
  dim,
}: {
  bySeason: Map<number, Appearance[]>;
  people: Record<string, Person>;
  pos: Map<string, [number, number]>;
  isOn: (a: Appearance) => boolean;
  range: [number, number];
  dim: boolean;
}) {
  return (
    <g opacity={dim ? 0.45 : 1}>
      {[...bySeason].flatMap(([season, list]) => {
        const inR = season >= range[0] && season <= range[1];
        return list.map((a) => {
          const [x, y] = pos.get(a.key)!;
          const on = inR && isOn(a);
          return (
            <circle key={a.key} cx={x} cy={y} r={1.6} fill={on ? 'var(--color-ink)' : 'var(--color-faint)'} opacity={on ? 0.75 : 0.6}>
              {a.id && <title>{`${people[a.id].name} · S${season}${a.ep ? ` E${a.ep.ep}` : ''}`}</title>}
            </circle>
          );
        });
      })}
    </g>
  );
});
