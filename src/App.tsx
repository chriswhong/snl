import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Popover } from 'radix-ui';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMasksTheater, faSpinner } from '@fortawesome/free-solid-svg-icons';
import type { Appearance, CastMember, Episode, Filters, Role, SnlData } from './types';
import { ALL_COUNTS, decadeOf, defaultFilters, fmtDate, isDirty, isUpcoming, isFiltering, matches, personSlugs, readPersonSlug, readUrl, siteRoot, writeUrl } from './lib';
import { ROLES, type RoleConfig } from './roles';
import FilterBar from './components/FilterBar';
import ViewSwitcher from './components/ViewSwitcher';
import BottomSheet, { useMediaQuery } from './components/BottomSheet';
import HostCircle from './components/HostCircle';
import HostCard from './components/HostCard';
import Links, { ActiveLinks, curve, type LinkPath } from './components/Links';
import Minimap from './components/Minimap';
import { CastChart } from './components/CastChart';

export default function App({ role }: { role: Role }) {
  const cfg = ROLES[role];
  const [data, setData] = useState<SnlData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch(`${siteRoot()}snl.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status}`))))
      .then((d: SnlData) => {
        // Data built before musical guests were added has no `guests` arrays.
        if (!Array.isArray(d.episodes?.[0]?.guests) || !Array.isArray(d.cast)) throw new Error('data file is out of date');
        setData(d);
      })
      .catch((e) => setError(String(e)));
  }, []);

  if (error) return <p className="p-10 text-muted">Couldn't load the data ({error}). Run <code>npm run data</code>.</p>;
  if (!data)
    return (
      <p className="p-10 text-muted">
        <FontAwesomeIcon icon={faSpinner} spin className="mr-2" /> Loading {cfg.nounPlural}…
      </p>
    );
  return <Viz data={data} cfg={cfg} />;
}

function Viz({ data, cfg }: { data: SnlData; cfg: RoleConfig }) {
  const { seasons, episodes, people } = data;
  const role = cfg.role;
  const first = seasons[0].season;
  const last = seasons.at(-1)!.season;

  // People per view, for the view switcher.
  const roleCounts = useMemo(
    () => ({
      hosts: new Set(episodes.flatMap((e) => e.hosts)).size,
      guests: new Set(episodes.flatMap((e) => e.guests)).size,
      cast: data.cast.length,
    }),
    [episodes, data.cast],
  );

  // ------------------------------------------------------------ derived structure (for this page's role)
  const { bySeason, byPerson, byKey, counts, dutyCounts, castById, hostedBy } = useMemo(() => {
    const bySeason = new Map<number, Appearance[]>(seasons.map((s) => [s.season, []]));
    const byPerson = new Map<string, Appearance[]>();
    const byKey = new Map<string, Appearance>();
    const counts = new Map<string, number>();
    const dutyCounts = new Map<string, number>();
    const add = (app: Appearance) => {
      bySeason.get(app.season)?.push(app);
      byKey.set(app.key, app);
      if (app.id) (byPerson.get(app.id) ?? byPerson.set(app.id, []).get(app.id)!).push(app);
    };
    const hostedBy = new Map<string, Episode[]>();
    for (const ep of episodes) for (const h of ep.hosts) (hostedBy.get(h) ?? hostedBy.set(h, []).get(h)!).push(ep);
    const castById = new Map<string, CastMember>(data.cast.map((c) => [c.id, c]));

    if (role === 'cast') {
      // One appearance per season in the cast (drawn by CastChart as a tenure line).
      for (const c of data.cast) {
        counts.set(c.id, c.stints.reduce((n, [a, b]) => n + b - a + 1, 0));
        const hosted = hostedBy.get(c.id)?.length ?? 0;
        if (hosted) dutyCounts.set(c.id, hosted);
        c.stints.forEach(([a, b], si) => {
          for (let season = a; season <= b; season++) {
            add({ key: `c:${c.id}:${season}`, id: c.id, season, duty: hosted ? c.id : undefined });
          }
        });
      }
      for (const list of byPerson.values()) {
        list.sort((x, y) => x.season - y.season);
        if (list.at(-1)!.duty) list.at(-1)!.badge = true; // badge once, on the last season
      }
    } else {
      episodes.forEach((ep, i) => {
        const ids = ep[role].length ? ep[role] : [null];
        for (const id of ids) {
          const pair = id ? ep.duty?.find((d) => (role === 'hosts' ? d[0] : d[1]) === id) : undefined;
          const c = role === 'hosts' && id ? castById.get(id) : undefined;
          const alum = c
            ? ep.season < c.stints[0][0] ? 'future' : ep.season > c.stints.at(-1)![1] ? 'past' : 'current'
            : undefined;
          add({ key: `${i}:${id ?? '-'}`, id, season: ep.season, ep, duty: pair ? (role === 'hosts' ? pair[1] : pair[0]) : undefined, badge: !!pair, alum });
          if (!id) continue;
          counts.set(id, (counts.get(id) ?? 0) + 1);
          if (pair) dutyCounts.set(id, (dutyCounts.get(id) ?? 0) + 1);
        }
      });
    }
    return { bySeason, byPerson, byKey, counts, dutyCounts, castById, hostedBy };
  }, [episodes, seasons, data.cast, role]);
  const countOf = useCallback((id: string) => counts.get(id) ?? 0, [counts]);

  // ------------------------------------------------------------ filters (+ URL)
  const [filters, setFilters] = useState<Filters>(() => readUrl(first, last));
  const [lo, hi] = filters.range;
  const inRange = (s: number) => s >= lo && s <= hi;
  const filtering = isFiltering(filters);

  const matching = useMemo(() => {
    const m = new Set<string>();
    for (const [id, n] of counts) if (matches(people[id], n, filters, cfg.tierOf)) m.add(id);
    return m;
  }, [people, counts, filters, cfg]);
  // Per stint: the person matches, and (if asked) they also did the other job that night.
  const isOn = useCallback((a: Appearance) => !!a.id && matching.has(a.id) && (!filters.duty || !!a.duty), [matching, filters.duty]);

  const stats = useMemo(() => {
    const ids = new Set<string>();
    let stints = 0;
    for (const [id, list] of byPerson) {
      for (const a of list) if (isOn(a) && a.season >= lo && a.season <= hi) { ids.add(id); stints++; }
    }
    return { people: ids.size, stints };
  }, [byPerson, isOn, lo, hi]);

  // ------------------------------------------------------------ connecting lines
  const chartRef = useRef<HTMLDivElement>(null);
  const seasonsRef = useRef<HTMLDivElement>(null);
  const els = useRef(new Map<string, HTMLElement>());
  const register = useCallback((key: string, el: HTMLElement | null) => {
    if (el) els.current.set(key, el);
    else els.current.delete(key);
  }, []);

  const [layoutTick, setLayoutTick] = useState(0);
  useEffect(() => {
    const ro = new ResizeObserver(() => setLayoutTick((t) => t + 1));
    ro.observe(seasonsRef.current!);
    return () => ro.disconnect();
  }, []);

  const [lines, setLines] = useState<{ paths: LinkPath[]; w: number; h: number }>({ paths: [], w: 0, h: 0 });
  const [gridCols, setGridCols] = useState(10);
  useLayoutEffect(() => {
    const chart = chartRef.current!;
    const box = chart.getBoundingClientRect();
    const gridEl = chart.querySelector<HTMLElement>('section:not([hidden]) .grid');
    const grid = gridEl?.getBoundingClientRect();
    if (gridEl) setGridCols(getComputedStyle(gridEl).gridTemplateColumns.split(' ').length);
    const midX = grid ? grid.left + grid.width / 2 - box.left : box.width / 2;
    // Top and bottom of the seasons in range: stubs to stints outside it end here.
    const shownSecs = chart.querySelectorAll<HTMLElement>('section:not([hidden])');
    const topY = shownSecs.length ? shownSecs[0].getBoundingClientRect().top - box.top - 2 : 0;
    const botY = shownSecs.length ? shownSecs[shownSecs.length - 1].getBoundingClientRect().bottom - box.top + 2 : box.height;
    const paths: LinkPath[] = [];
    if (role !== 'cast') for (const [id, list] of byPerson) {
      if (list.length < 2 || !matching.has(id)) continue;
      const vis = list.filter((a) => isOn(a) && a.season >= lo && a.season <= hi);
      const pts = vis.map((a) => {
        const r = els.current.get(a.key)!.getBoundingClientRect();
        return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top];
      });
      const t = cfg.tierOf(countOf(id));
      for (let i = 1; i < pts.length; i++) {
        paths.push({ id, d: curve(pts[i - 1], pts[i], midX), tier: t });
      }
      // Stints outside the season range: a dashed lead-out from the nearest visible one.
      if (!pts.length) continue;
      const before = list.filter((a) => isOn(a) && a.season < lo).length;
      const after = list.filter((a) => isOn(a) && a.season > hi).length;
      if (before) {
        const p = pts[0];
        paths.push({ id, d: curve(p, [p[0], topY], midX), tier: t, stub: { x: p[0], y: topY, text: `+${before} earlier`, below: false } });
      }
      if (after) {
        const p = pts.at(-1)!;
        paths.push({ id, d: curve(p, [p[0], botY], midX), tier: t, stub: { x: p[0], y: botY, text: `+${after} later`, below: true } });
      }
    }
    setLines({ paths, w: box.width, h: box.height });
  }, [byPerson, matching, isOn, lo, hi, layoutTick, countOf, cfg, role]);

  // ------------------------------------------------------------ hover / pin
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const [pinnedKey, setPinnedKey] = useState<string | null>(null);
  const activeKey = pinnedKey ?? hoverKey;
  const active = activeKey ? byKey.get(activeKey)! : null;
  const activeId = active?.id ?? null;

  // Touch screens and narrow windows get a bottom sheet instead of the floating card.
  const sheet = useMediaQuery('(hover: none), (max-width: 640px)');
  const sheetOpen = sheet && !!pinnedKey && !!active?.id;
  const [sheetH, setSheetH] = useState(0);
  const closeCard = useCallback(() => {
    setPinnedKey(null);
    setHoverKey(null);
  }, []);
  // Keep the tapped circle in the gap between the sticky filter bar and the sheet.
  useEffect(() => {
    if (!sheetOpen || !sheetH || !pinnedKey) return;
    const el = els.current.get(pinnedKey);
    if (!el) return;
    const t = setTimeout(() => {
      // After any scrollIntoView from pick() has settled.
      const r = el.getBoundingClientRect();
      const top = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar-h')) || 120) + 8;
      const bottom = innerHeight - sheetH - 12;
      const target = r.bottom > bottom || r.top < top ? r.top - (top + Math.max(0, (bottom - top - r.height) / 2)) : 0;
      if (target) scrollBy({ top: target, behavior: 'smooth' });
    }, 350);
    return () => clearTimeout(t);
  }, [sheetOpen, sheetH, pinnedKey]);

  // URL: filters plus ?person=<slug> while someone is pinned (hover alone doesn't change it).
  const slugs = useMemo(() => personSlugs(people), [people]);
  const pinnedId = pinnedKey ? byKey.get(pinnedKey)?.id ?? null : null;
  useEffect(
    () => writeUrl(filters, first, last, pinnedId ? slugs.slugOf.get(pinnedId) : null),
    [filters, first, last, pinnedId, slugs],
  );

  // Radix Popper re-anchors when this ref's object changes identity.
  const anchorRef = useRef<HTMLElement | null>(null);
  anchorRef.current = activeKey ? els.current.get(activeKey) ?? null : null;

  const leaveTimer = useRef(0);
  const leavePending = useRef(false);
  // Grayed-out (filtered-out) items don't respond to hover, focus or click.
  const keyFrom = (t: EventTarget | null) => {
    const el = t instanceof Element ? t.closest<HTMLElement | SVGElement>('[data-key]') : null;
    return el && !el.hasAttribute('data-off') ? el.dataset.key ?? null : null;
  };
  // A filter change that grays out the pinned/hovered person drops the highlight.
  useEffect(() => {
    if (pinnedKey && !isOn(byKey.get(pinnedKey)!)) setPinnedKey(null);
    if (hoverKey && !isOn(byKey.get(hoverKey)!)) setHoverKey(null);
  }, [isOn, byKey, pinnedKey, hoverKey]);
  const enter = (key: string | null) => {
    if (!key) return;
    clearTimeout(leaveTimer.current);
    leavePending.current = false;
    setHoverKey(key);
  };
  // One pending leave at a time: pointerout and the pointermove safety net below both
  // call this, and a second timer must replace the first, not orphan it (an orphan fires
  // after the pointer has reached the next item and drops every other highlight).
  const leave = () => {
    clearTimeout(leaveTimer.current);
    leavePending.current = true;
    leaveTimer.current = window.setTimeout(() => {
      leavePending.current = false;
      setHoverKey(null);
    }, 90);
  };
  // Safety net for missed pointerout events: a fast move can skip them (e.g. when the
  // hovered cast line is re-ordered to the top of the SVG, or the pointer lands on the
  // card's wrapper). While hovering (not pinned), any move over something that isn't a
  // highlightable item clears the highlight.
  useEffect(() => {
    if (!hoverKey || pinnedKey) return;
    const onMove = (e: PointerEvent) => {
      const k = keyFrom(e.target);
      if (k) {
        if (k !== hoverKey) enter(k);
        else {
          clearTimeout(leaveTimer.current);
          leavePending.current = false;
        }
      } else if (!leavePending.current) {
        // Don't keep pushing the timer back while the pointer is still moving.
        leave();
      }
    };
    const onLeaveWindow = () => leave();
    addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeaveWindow);
    return () => {
      removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeaveWindow);
    };
  });

  // ------------------------------------------------------------ minimap support
  const sectionEls = useRef(new Map<number, HTMLElement>());
  const [visible, setVisible] = useState<[number, number] | null>(null);
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        let a = 0, b = 0;
        for (const [s, el] of sectionEls.current) {
          if (el.hidden) continue;
          const r = el.getBoundingClientRect();
          if (r.bottom > 0 && r.top < innerHeight) { a ||= s; b = s; }
        }
        setVisible(a ? [a, b] : null);
      });
    };
    measure();
    addEventListener('scroll', measure, { passive: true });
    addEventListener('resize', measure);
    return () => { removeEventListener('scroll', measure); removeEventListener('resize', measure); cancelAnimationFrame(raf); };
  }, [lo, hi, layoutTick]);

  const scrollToSeason = useCallback((s: number, smooth: boolean) => {
    sectionEls.current.get(s)?.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
  }, []);
  const pick = useCallback((key: string) => {
    els.current.get(key)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    clearTimeout(leaveTimer.current);
    setPinnedKey(key);
    setHoverKey(key);
  }, []);

  // Autocomplete pick: filter to that name, then jump to their first stint in range.
  const pendingPick = useRef<string | null>(null);
  const [pickTick, setPickTick] = useState(0);
  const selectPerson = useCallback(
    (id: string) => {
      // Clear filters that could hide the person you just asked for.
      setFilters((f) => ({ ...f, q: people[id].name, gender: 'all', counts: ALL_COUNTS, duty: false, genre: '' }));
      pendingPick.current = id;
      setPickTick((t) => t + 1);
    },
    [people],
  );
  useEffect(() => {
    const id = pendingPick.current;
    if (!id) return;
    pendingPick.current = null;
    const list = byPerson.get(id)!;
    const target = list.find((a) => a.season >= lo && a.season <= hi) ?? list[0];
    if (target.season < lo || target.season > hi) setFilters((f) => ({ ...f, range: [first, last] }));
    requestAnimationFrame(() => pick(target.key));
  }, [pickTick, byPerson, lo, hi, first, last, pick]);

  // Opened with ?person=<slug>: pin their first visible stint, or clear the filters hiding them.
  const initialSlug = useRef(readPersonSlug());
  useEffect(() => {
    const slug = initialSlug.current;
    if (!slug) return;
    initialSlug.current = null;
    const id = slugs.idOf.get(slug);
    const list = id ? byPerson.get(id) : undefined;
    if (!id || !list) return; // not in this view
    const on = list.find((a) => isOn(a) && a.season >= lo && a.season <= hi);
    if (on) requestAnimationFrame(() => pick(on.key));
    else selectPerson(id);
  }, [slugs, byPerson, isOn, lo, hi, pick, selectPerson]);

  // Acts per genre (musical guests page), for the genre menu.
  const genreCounts = useMemo(() => {
    const m = new Map<string, number>();
    if (role === 'guests') for (const id of counts.keys()) for (const g of people[id].genres ?? []) m.set(g, (m.get(g) ?? 0) + 1);
    return m;
  }, [counts, people, role]);

  const searchEntries = useMemo(
    () => [...counts].map(([id, count]) => ({ id, p: people[id], count, duty: dutyCounts.get(id) ?? 0 })),
    [counts, dutyCounts, people],
  );

  // Decade dividers go before the first *visible* season of each decade.
  let lastDecade = 0;

  return (
    <>

      <FilterBar
        cfg={cfg}
        filters={filters}
        onChange={setFilters}
        seasons={seasons}
        entries={searchEntries}
        onSelectPerson={selectPerson}
        stats={stats}
        genreCounts={genreCounts}
        dirty={isDirty(filters, first, last)}
        onReset={() => setFilters(defaultFilters(first, last, filters.lines))}
        nav={<ViewSwitcher cfg={cfg} counts={roleCounts} />}
      />
      <p className="mx-auto max-w-[1800px] px-6 pt-3 text-[13px] leading-snug text-muted"><span className="block max-w-[110ch]">
          {cfg.dek(counts.size, episodes.filter((e) => !isUpcoming(e.date)).length, seasons.length)}{' '}
          {role === 'cast' ? (
            <>A hollow dot marks each season a cast member hosted the show.</>
          ) : (
            <>
              The <FontAwesomeIcon icon={cfg.dutyIcon} className="text-[13px] text-ink" /> badge marks {cfg.dutySentence}.
              {role === 'hosts' && (
                <>
                  {' '}The <FontAwesomeIcon icon={faMasksTheater} className="text-[13px] text-gold" /> badge marks hosts who were, or later became, SNL cast members.
                </>
              )}
            </>
          )}
        </span></p>

      {/* Grid + sticky minimap sidebar side by side, so the map never covers the grid. */}
      <div className="mx-auto flex max-w-[1800px] items-start gap-6 px-6">
      <Popover.Root
        open={!!active?.id && !sheet}
        onOpenChange={(open) => {
          if (!open) {
            setPinnedKey(null);
            setHoverKey(null);
          }
        }}
      >
        <Popover.Anchor virtualRef={anchorRef as RefObject<HTMLElement>} />
        <main ref={chartRef} data-focus={activeId ? '' : undefined} className="chart relative min-w-0 flex-1 pt-4 pb-10">
          <Links paths={lines.paths} activeId={activeId} width={lines.w} height={lines.h} hidden={!filters.lines} />
          <ActiveLinks paths={lines.paths} activeId={activeId} width={lines.w} height={lines.h} />
          <div
            ref={seasonsRef}
            className="relative"
            onPointerOver={(e) => !pinnedKey && enter(keyFrom(e.target))}
            onPointerOut={(e) => {
              if (!pinnedKey && keyFrom(e.target) !== keyFrom(e.relatedTarget)) leave();
            }}
            onFocus={(e) => !pinnedKey && enter(keyFrom(e.target))}
            onClick={(e) => {
              const key = keyFrom(e.target);
              if (!key) return;
              setPinnedKey((k) => (k === key ? null : key));
              setHoverKey(key);
            }}
          >
            {role === 'cast' ? (
              <CastChart
                cast={data.cast}
                seasons={seasons}
                people={people}
                range={filters.range}
                countOf={countOf}
                tierOf={cfg.tierOf}
                isMatch={(id) => matching.has(id) && (!filters.duty || dutyCounts.has(id))}
                hostedSeasons={(id) => (hostedBy.get(id) ?? []).map((ep) => ep.season)}
                activeId={activeId}
                register={register}
              />
            ) : seasons.map((s) => {
              const shown = inRange(s.season);
              const decade = decadeOf(s.start);
              const divider = shown && decade !== lastDecade;
              if (shown) lastDecade = decade;
              return (
                <Fragment key={s.season}>
                  {divider && (
                    <div className="flex items-center gap-3 pt-6 pb-2 first:pt-0" role="separator" aria-label={`${decade}s`}>
                      <span className="font-serif text-xl italic text-gold">{decade}s</span>
                      <span className="h-px flex-1 bg-gradient-to-r from-gold/60 to-transparent" />
                    </div>
                  )}
                  <section
                    ref={(el) => {
                      if (el) sectionEls.current.set(s.season, el);
                      else sectionEls.current.delete(s.season);
                    }}
                    hidden={!shown}
                    className={`grid scroll-mt-[calc(var(--bar-h,120px)+8px)] grid-cols-[var(--label)_1fr] py-2.5 ${divider ? '' : 'border-t border-rule'}`}
                  >
                    <div className="pt-1">
                      <b className="block text-[22px] leading-none font-extrabold tracking-[-0.02em] max-[760px]:text-[17px]">{s.season}</b>
                      <span className="text-xs text-muted">{s.years}</span>
                    </div>
                    <div
                      className="grid grid-cols-[repeat(auto-fill,var(--cell))] gap-(--gap)"
                    >
                      {bySeason.get(s.season)!.map((a) => (
                        <HostCircle
                          key={a.key}
                          app={a}
                          person={a.id ? people[a.id] : null}
                          count={a.id ? countOf(a.id) : 0}
                          noun={cfg.noun}
                          dutyIcon={cfg.dutyIcon}
                          dutyLabel={cfg.dutyShort}
                          off={a.id ? !isOn(a) : filtering}
                          hi={!!a.id && a.id === activeId}
                          register={register}
                        />
                      ))}
                    </div>
                  </section>
                </Fragment>
              );
            })}
          </div>
        </main>
        {!sheet && <Popover.Portal>
          <Popover.Content
            side="right"
            align="center"
            sideOffset={14}
            collisionPadding={8}
            onOpenAutoFocus={(e) => e.preventDefault()}
            onCloseAutoFocus={(e) => e.preventDefault()}
            onFocusOutside={(e) => e.preventDefault()}
            onInteractOutside={(e) => {
              // Clicking the pinned circle again is handled by its own click (unpin).
              if (keyFrom(e.target) === pinnedKey) e.preventDefault();
            }}
            className={`z-50 rounded-xl border border-faint bg-panel p-3.5 shadow-[0_12px_40px_rgba(0,0,0,.55)] outline-none ${pinnedKey ? '' : 'pointer-events-none'}`}
          >
            {active?.id && (
              <HostCard
                cfg={cfg}
                app={active}
                people={people}
                count={countOf(active.id)}
                dutyCount={dutyCounts.get(active.id) ?? 0}
                castInfo={castById.get(active.id)}
                hosted={hostedBy.get(active.id) ?? []}
                seasonYears={(n: number) => seasons.find((x) => x.season === n)?.years ?? ''}
                stints={byPerson.get(active.id)!}
                pinned={!!pinnedKey}
                onClose={() => {
                  setPinnedKey(null);
                  setHoverKey(null);
                }}
              />
            )}
          </Popover.Content>
        </Popover.Portal>}
      </Popover.Root>
      <BottomSheet open={sheetOpen} onClose={closeCard} onHeight={setSheetH} label={active?.id ? people[active.id].name : 'Details'}>
        {sheetOpen && active?.id && (
          <HostCard
            wide
            cfg={cfg}
            app={active}
            people={people}
            count={countOf(active.id)}
            dutyCount={dutyCounts.get(active.id) ?? 0}
            castInfo={castById.get(active.id)}
            hosted={hostedBy.get(active.id) ?? []}
            seasonYears={(n: number) => seasons.find((x) => x.season === n)?.years ?? ''}
            stints={byPerson.get(active.id)!}
            pinned
            onClose={closeCard}
          />
        )}
      </BottomSheet>

      {role !== 'cast' && <Minimap
        seasons={seasons}
        bySeason={bySeason}
        byPerson={byPerson}
        people={people}
        countOf={countOf}
        isOn={isOn}
        range={filters.range}
        activeId={activeId}
        activeKey={activeKey}
        visible={visible}
        onSeason={scrollToSeason}
        onPick={pick}
        cols={gridCols}
      />}
      </div>

      <footer className="mx-auto max-w-[1800px] border-t border-faint px-6 pt-6 pb-16 text-xs text-muted">
        Data:{' '}
        <a className="underline decoration-muted underline-offset-2" href="https://en.wikipedia.org/wiki/Lists_of_Saturday_Night_Live_episodes">
          Wikipedia episode lists
        </a>{' '}
        and{' '}
        <a className="underline decoration-muted underline-offset-2" href="https://en.wikipedia.org/wiki/List_of_Saturday_Night_Live_cast_members">
          cast list
        </a>{' '}
        (hosts, musical guests, cast),{' '}
        <a className="underline decoration-muted underline-offset-2" href="https://www.wikidata.org/">
          Wikidata
        </a>{' '}
        (gender, band membership, genres), Wikimedia Commons (photos, each under its own free license). Updated{' '}
        {fmtDate(data.generated.slice(0, 10))}. Data derived from Wikipedia is shared under{' '}
        <a className="underline decoration-muted underline-offset-2" href="https://creativecommons.org/licenses/by-sa/4.0/" rel="license">
          CC BY-SA 4.0
        </a>
        .{' '}
        <a className="underline decoration-muted underline-offset-2" href={`${siteRoot()}credits/`}>
          Sources, photo credits &amp; licenses
        </a>
        .
        <p className="mt-2">
          Made by{' '}
          <a className="underline decoration-muted underline-offset-2" href="https://chriswhong.com">
            Chris Whong
          </a>
          , with help from{' '}
          <a className="underline decoration-muted underline-offset-2" href="https://claude.com/claude-code">
            Claude Code
          </a>
          . Corrections or questions:{' '}
          <a className="underline decoration-muted underline-offset-2" href="https://bsky.app/profile/chriswhong.bsky.social">
            @chriswhong.bsky.social
          </a>
          .
        </p>
        <p className="mt-2">
          An unofficial fan project. Not affiliated with or endorsed by NBC, NBCUniversal, Broadway Video or <i>Saturday Night Live</i>.
          “Saturday Night Live” and “SNL” are trademarks of NBCUniversal Media, LLC.
        </p>
        <p className="mt-2">If anyone at SNL sees this, I would love some VIP tickets 🚡❤️</p>
      </footer>
    </>
  );
}
