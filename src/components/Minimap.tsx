import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMap } from '@fortawesome/free-solid-svg-icons';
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
const GUTTER = 40; // px on screen for the decade labels
const LABEL_PX = 11; // decade label font size on screen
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
  // The whole map is always visible: as wide as the sidebar allows, but scaled down
  // further when needed to fit the room under the sticky filter bar (--bar-h).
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
  // Scale the dots to fit; the label gutter stays a fixed size on screen.
  const scale = Math.min((MAX_W - GUTTER) / (cols * P + PAD), maxH / H);
  const LABEL = GUTTER / scale;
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
  }, [bySeason, blocks, cols, LABEL]);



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

  // Every stint of the active person, in range or not: the minimap is where the rest of their story shows.
  const active = activeId ? byPerson.get(activeId)! : [];
  const shown = (a: Appearance) => inRange(a.season) && props.isOn(a);
  const nShown = active.filter(shown).length;
  const seg = (a: Appearance, i: number) => {
    const prev = active[i];
    const [p0, p1] = [pos.get(prev.key)!, pos.get(a.key)!];
    // cast tenure: straight down the column, like the main view
    return props.fixed && a.col === prev.col && a.season === prev.season + 1
      ? `M${p0[0]},${p0[1]} L${p1[0]},${p1[1]}`
      : curve(p0, p1, LABEL + (cols * P) / 2, MINI);
  };
  const color = activeId ? TIER_COLOR[tier(countOf(activeId))] : '';

  return (
    <aside className="sticky top-[calc(var(--bar-h,120px)+16px)] mt-4 hidden w-[236px] shrink-0 rounded-xl border border-faint bg-panel lg:block">
      <div className="flex w-full items-center gap-2 px-3 py-2 text-xs font-semibold text-muted">
        <FontAwesomeIcon icon={faMap} className="text-[11px]" />
        <span className="max-w-[170px] truncate text-left">{activeId ? people[activeId].name : 'All seasons'}</span>
        {activeId && (
          <span className="font-normal whitespace-nowrap">
            · {active.length}
            {nShown < active.length && <span title="Stints in the current filters"> ({nShown} shown)</span>}
          </span>
        )}
      </div>
      {(
        <div className="px-2 pb-2">
        <svg
          ref={svgRef}
          width={W * scale}
          height={H * scale}
          viewBox={`0 0 ${W} ${H}`}
          className="mx-auto block cursor-pointer touch-none select-none"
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
          <Labels seasons={seasons} range={range} width={W} blocks={blocks} label={LABEL} scale={scale} />
          <Dots bySeason={bySeason} people={people} pos={pos} isOn={props.isOn} range={range} dim={!!activeId} />
          {active.length > 0 && (
            <g>
              {/* links between stints both shown in the main view: solid; any that leave it: dashed */}
              <path
                d={active.slice(1).map((a, i) => (shown(a) && shown(active[i]) ? seg(a, i) : '')).join(' ')}
                fill="none"
                stroke={color}
                strokeWidth={0.9}
                strokeLinecap="round"
              />
              <path
                d={active.slice(1).map((a, i) => (shown(a) && shown(active[i]) ? '' : seg(a, i))).join(' ')}
                fill="none"
                stroke={color}
                strokeWidth={0.7}
                strokeDasharray="1 1.4"
                strokeOpacity={0.75}
              />
              {active.map((a) => {
                const [x, y] = pos.get(a.key)!;
                const on = shown(a);
                return (
                  <circle
                    key={a.key}
                    cx={x}
                    cy={y}
                    r={a.key === activeKey ? 2.8 : on ? 2.1 : 1.8}
                    fill={a.key === activeKey ? 'var(--color-ink)' : on ? color : 'var(--color-bg)'}
                    stroke={on ? 'var(--color-bg)' : color}
                    strokeWidth={on ? 0.6 : 0.7}
                  >
                    {!on && <title>Outside the current filters</title>}
                  </circle>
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
  label,
  scale,
}: {
  seasons: Season[];
  range: [number, number];
  width: number;
  blocks: Map<number, { y0: number; rows: number }>;
  label: number;
  scale: number;
}) {
  const fs = LABEL_PX / scale; // constant on-screen size whatever the map's scale
  return (
    <g className="fill-muted" fontSize={fs} fontFamily="var(--font-sans)">
      {seasons.map((s, i) =>
        i > 0 && decadeOf(s.start) !== decadeOf(seasons[i - 1].start) ? (
          <line key={`d${s.season}`} x1={2} x2={width - PAD} y1={blocks.get(s.season)!.y0 - SG / 2} y2={blocks.get(s.season)!.y0 - SG / 2} stroke="var(--color-gold)" strokeOpacity={0.45} strokeWidth={0.6 / scale} />
        ) : null,
      )}
      {seasons.map((s, i) =>
        i === 0 || decadeOf(s.start) !== decadeOf(seasons[i - 1].start) ? (
          <text
            key={s.season}
            x={label - 5 / scale}
            y={blocks.get(s.season)!.y0 + fs * 0.85}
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
