import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Label, Select, Slider, Switch, Toggle, ToggleGroup, Tooltip } from 'radix-ui';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBezierCurve,
  faCalendarDays,
  faCheck,
  faChevronDown,
  faGenderless,
  faGuitar,
  faMagnifyingGlass,
  faMars,
  faPeopleGroup,
  faRepeat,
  faRotateLeft,
  faSliders,
  faStar,
  faTv,
  faUsers,
  faVenus,
} from '@fortawesome/free-solid-svg-icons';
import type { Filters, GenderFilter, Season } from '../types';
import type { RoleConfig } from '../roles';
import SearchBox, { type SearchEntry } from './SearchBox';
import BottomSheet, { useMediaQuery } from './BottomSheet';
import { ALL_COUNTS, GENRES, cx } from '../lib';

interface Props {
  cfg: RoleConfig;
  filters: Filters;
  onChange: (f: Filters) => void;
  seasons: Season[];
  entries: SearchEntry[];
  onSelectPerson: (id: string) => void;
  stats: { people: number; stints: number };
  genreCounts: Map<string, number>;
  dirty: boolean;
  onReset: () => void;
  /** View switcher: the last word of the title. */
  nav: ReactNode;
}

// Literal classes so Tailwind sees them; same colours as the circle rings.
const TIER_RING: Record<number, string> = { 1: 'border-muted/60', 2: 'border-c2', 3: 'border-c3', 4: 'border-c4', 5: 'border-gold' };

const pill =
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] text-muted whitespace-nowrap cursor-pointer outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-gold';

/** In the mobile filter panel, groups stack: label on its own line, control full width. */
const Stacked = createContext(false);

/** A labelled control, inline: the label sits to the left (text hidden on narrower screens). */
function Group({ icon, label, extra, children, className }: { icon: typeof faUsers; label: string; extra?: ReactNode; children: ReactNode; className?: string }) {
  const stacked = useContext(Stacked);
  if (stacked) {
    return (
      <div className="flex w-full flex-col gap-2" role="group" aria-label={label}>
        <span className="flex items-center gap-1.5 text-xs font-semibold text-muted">
          <FontAwesomeIcon icon={icon} className="text-[11px] opacity-70" />
          {label}
          {extra && <span className="ml-auto">{extra}</span>}
        </span>
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      </div>
    );
  }
  return (
    <div className={cx('flex min-w-0 items-center gap-2', className)} role="group" aria-label={label}>
      <span className="flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap text-muted" title={label}>
        <FontAwesomeIcon icon={icon} className="text-[11px] opacity-70" />
        <span className="max-2xl:sr-only">{label}</span>
      </span>
      {children}
      {extra}
    </div>
  );
}

export default function FilterBar({ cfg, filters, onChange, seasons, entries, onSelectPerson, stats, genreCounts, dirty, onReset, nav }: Props) {
  const first = seasons[0];
  const last = seasons.at(-1)!;
  const bySeason = new Map(seasons.map((s) => [s.season, s]));
  const [lo, hi] = filters.range;
  const endYear = (s: Season) => (s.years.includes('–') ? s.start + 1 : s.start);
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });

  // Publish the bar's height (it wraps on narrow screens) for the sticky sidebar and scroll targets.
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = barRef.current!;
    const ro = new ResizeObserver(() => {
      document.documentElement.style.setProperty('--bar-h', `${el.offsetHeight}px`);
      dispatchEvent(new Event('bar-resize'));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

 // Big title at the top of the page; compact once you scroll. Hysteresis (shrink past
  // 60px, grow back only at the very top) so the height change can't make it flicker.
  const [compact, setCompact] = useState(() => scrollY > 60);
  useEffect(() => {
    const on = () => setCompact((c) => (c ? scrollY > 0 : scrollY > 60));
    addEventListener('scroll', on, { passive: true });
    return () => removeEventListener('scroll', on);
  }, []);

  // Phones: filters move into a bottom panel behind a "Filters" button; search stays in the bar.
  const small = useMediaQuery('(max-width: 640px)');
  const [panel, setPanel] = useState(false);
  useEffect(() => {
    if (!small) setPanel(false);
  }, [small]);
  const active =
    (filters.gender !== 'all' ? 1 : 0) +
    (filters.counts.length < 5 ? 1 : 0) +
    (filters.genre ? 1 : 0) +
    (filters.duty ? 1 : 0) +
    (lo !== first.season || hi !== last.season ? 1 : 0);

  // Single choice: "Any" or exactly N times (5 = five or more). Stored as a counts list for the URL.
  const countValue = filters.counts.length === 5 ? 'any' : filters.counts[0];
  const onCount = (v: string) => v && set({ counts: v === 'any' ? ALL_COUNTS : [v] });


  const controls = (
    <>
        <Group icon={faUsers} label={cfg.role === 'hosts' ? 'Host' : 'Act'}>
        <ToggleGroup.Root
          type="single"
          value={filters.gender}
          onValueChange={(v) => v && set({ gender: v as GenderFilter })}
          className="inline-flex rounded-full border border-faint p-0.5"
        >
          {(
            [
              ['all', 'All', null],
              ['female', 'Women', faVenus],
              ['male', 'Men', faMars],
              // Cast members are individuals; only hosts and musical guests include groups.
              ['other', cfg.role === 'cast' ? 'Other' : 'Groups & other', cfg.role === 'cast' ? faGenderless : faPeopleGroup],
            ] as const
          ).map(([v, text, icon]) => (
            <ToggleGroup.Item key={v} value={v} className={cx(pill, 'data-[state=on]:bg-ink data-[state=on]:font-semibold data-[state=on]:text-bg')}>
              {icon && <FontAwesomeIcon icon={icon} className="text-[11px]" />}
              {text}
            </ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>
      </Group>

      <Group icon={faRepeat} label={cfg.timesLabel}>
        <ToggleGroup.Root type="single" value={countValue} onValueChange={onCount} className="inline-flex rounded-full border border-faint p-0.5">
          {[
            { v: 'any', text: 'Any', ring: null, aria: 'Any' },
            ...cfg.buckets.map((b) => ({ v: String(b.tier), text: b.label, ring: TIER_RING[b.tier], aria: b.aria })),
          ].map(({ v, text, ring, aria }) => {
            const item = (
              <ToggleGroup.Item
                key={v}
                value={v}
                aria-label={aria}
                // aria-checked, not data-state: the 5+ item's Tooltip trigger overwrites data-state.
                className={cx(pill, 'px-2.5 aria-checked:bg-ink aria-checked:font-semibold aria-checked:text-bg')}
              >
                {/* same ring colour as the circles: this doubles as the legend */}
                {ring && <i className={cx('inline-block size-2.5 rounded-full border-2', ring)} />}
                {text}
                {v === '5' && cfg.role === 'hosts' && <FontAwesomeIcon icon={faStar} className="text-[9px] text-gold" />}
              </ToggleGroup.Item>
            );
            return v === '5' && cfg.fiveTip ? (
              <Tooltip.Root key={v}>
                <Tooltip.Trigger asChild>{item}</Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Content sideOffset={6} className="z-50 rounded-md bg-ink px-2.5 py-1.5 text-xs font-semibold text-bg">
                    {cfg.fiveTip}
                    <Tooltip.Arrow className="fill-ink" />
                  </Tooltip.Content>
                </Tooltip.Portal>
              </Tooltip.Root>
            ) : (
              item
            );
          })}
        </ToggleGroup.Root>
      </Group>

      {cfg.role === 'guests' && (
        <Group icon={faGuitar} label="Genre">
          <Select.Root value={filters.genre || 'any'} onValueChange={(v) => set({ genre: v === 'any' ? '' : v })}>
            <Select.Trigger
              aria-label="Genre"
              className={cx(pill, 'min-w-[150px] justify-between border border-faint data-[placeholder]:text-muted', filters.genre && 'border-ink bg-ink font-semibold text-bg hover:text-bg')}
            >
              <Select.Value />
              <Select.Icon>
                <FontAwesomeIcon icon={faChevronDown} className="text-[10px]" />
              </Select.Icon>
            </Select.Trigger>
            <Select.Portal>
              <Select.Content position="popper" sideOffset={6} className="z-50 min-w-(--radix-select-trigger-width) rounded-xl border border-faint bg-panel p-1 shadow-[0_12px_40px_rgba(0,0,0,.55)]">
                <Select.Viewport>
                  {[['any', 'Any genre'] as [string, string], ...GENRES]
                    .filter(([k]) => k === 'any' || genreCounts.get(k))
                    .map(([k, label]) => (
                      <Select.Item
                        key={k}
                        value={k}
                        className="relative flex cursor-pointer items-center gap-2 rounded-lg py-1.5 pr-3 pl-7 text-[13px] text-ink outline-none select-none data-highlighted:bg-chip"
                      >
                        <Select.ItemIndicator className="absolute left-2.5">
                          <FontAwesomeIcon icon={faCheck} className="text-[10px] text-gold" />
                        </Select.ItemIndicator>
                        <Select.ItemText>{label}</Select.ItemText>
                        {k !== 'any' && <span className="ml-auto pl-4 text-xs text-muted tabular-nums">{genreCounts.get(k)}</span>}
                      </Select.Item>
                    ))}
                </Select.Viewport>
              </Select.Content>
            </Select.Portal>
          </Select.Root>
        </Group>
      )}

      <Group icon={cfg.dutyIcon} label="Double duty">
        <Toggle.Root
          pressed={filters.duty}
          onPressedChange={(duty) => set({ duty })}
          className={cx(pill, 'border border-faint data-[state=on]:border-ink data-[state=on]:bg-ink data-[state=on]:font-semibold data-[state=on]:text-bg')}
        >
          <FontAwesomeIcon icon={cfg.dutyIcon} className="text-[11px]" />
          {cfg.dutyShort}
        </Toggle.Root>
      </Group>

      <Group
        icon={faCalendarDays}
        label="Seasons"
        className="flex-[0_1_340px]"
        extra={
          <output className="text-xs font-semibold whitespace-nowrap text-ink">
            {lo === hi
              ? `${lo} (${bySeason.get(lo)!.years})`
              : `${lo}–${hi} (${bySeason.get(lo)!.start}–${endYear(bySeason.get(hi)!)})`}
          </output>
        }
      >
        <Slider.Root
          value={filters.range}
          min={first.season}
          max={last.season}
          step={1}
          minStepsBetweenThumbs={0}
          onValueChange={(v) => set({ range: [v[0], v[1]] })}
          className="relative flex h-[26px] min-w-[120px] flex-1 touch-none items-center select-none"
        >
          <Slider.Track className="relative h-1 grow rounded-full bg-faint">
            <Slider.Range className="absolute h-full rounded-full bg-ink" />
          </Slider.Track>
          {['First season', 'Last season'].map((l) => (
            <Slider.Thumb
              key={l}
              aria-label={l}
              className="block size-4 cursor-grab rounded-full border-[3px] border-bg bg-ink shadow-[0_0_0_1px_var(--color-ink)] outline-none focus-visible:shadow-[0_0_0_2px_var(--color-gold)] active:cursor-grabbing"
            />
          ))}
        </Slider.Root>
      </Group>

    </>
  );
  const linesSwitch = cfg.role !== 'cast' && (
<div className="flex items-center gap-2">
              <Switch.Root
                id="lines"
                checked={filters.lines}
                onCheckedChange={(lines) => set({ lines })}
                className="relative h-5 w-9 cursor-pointer rounded-full bg-faint outline-none focus-visible:ring-2 focus-visible:ring-gold data-[state=checked]:bg-gold"
              >
                <Switch.Thumb className="block size-4 translate-x-0.5 rounded-full bg-ink transition-transform data-[state=checked]:translate-x-[18px] data-[state=checked]:bg-bg" />
              </Switch.Root>
              <Label.Root htmlFor="lines" className="flex cursor-pointer items-center gap-1.5 text-[13px] text-muted">
                <FontAwesomeIcon icon={faBezierCurve} className="text-[11px]" />
                <span className="text-xs">Lines</span>
              </Label.Root>
            </div>
  );

  return (
    <div ref={barRef} className="sticky top-0 z-20 border-b border-faint bg-bg/90 backdrop-blur-md">
      {/* Title row: title, view switcher, totals + reset */}
      <div className={cx('mx-auto flex max-w-[1800px] flex-wrap items-end gap-x-5 gap-y-2 px-6 transition-[padding] duration-200', compact ? 'pt-2 pb-2' : 'pt-6 pb-3')}>
        <div className="min-w-0">
          {!compact && (
            <p className="mb-1.5 flex items-center gap-2 text-xs font-bold text-gold">
              <FontAwesomeIcon icon={faTv} className="text-[11px]" /> Live from New York
            </p>
          )}
          <h1
            className={cx(
              'leading-none font-extrabold tracking-[-0.02em] transition-[font-size] duration-200',
              compact ? 'text-[19px]' : 'text-[clamp(26px,3.4vw,42px)]',
            )}
          >
            Every <em className="font-serif font-normal tracking-[-0.01em]">Saturday Night Live</em> {nav}
          </h1>
        </div>
        <div className="ml-auto flex items-center gap-3 text-[13px] text-muted" aria-live="polite">
          <span>
            <b className="font-semibold text-ink">{stats.people.toLocaleString()}</b> {stats.people === 1 ? cfg.noun : cfg.nounPlural} ·{' '}
            <b className="font-semibold text-ink">{stats.stints.toLocaleString()}</b> {cfg.role === 'hosts' ? 'hosting stints' : cfg.role === 'cast' ? 'seasons' : 'performances'}
          </span>
          <button
            type="button"
            onClick={onReset}
            disabled={!dirty}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-faint px-2.5 py-1 text-[12.5px] text-ink transition-colors hover:border-ink disabled:cursor-default disabled:border-transparent disabled:text-faint"
          >
            <FontAwesomeIcon icon={faRotateLeft} className="text-[11px]" />
            Reset
          </button>
        </div>
      </div>

      {small ? (
        <div className="mx-auto flex max-w-[1800px] items-center gap-2 px-4 pb-2.5">
          <SearchBox wide value={filters.q} entries={entries} noun={cfg.noun} dutyIcon={cfg.dutyIcon} onChange={(q) => set({ q })} onSelect={onSelectPerson} />
          <button
            type="button"
            onClick={() => setPanel((o) => !o)}
            aria-expanded={panel}
            className={cx(
              'inline-flex flex-none cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] transition-colors',
              active ? 'border-ink bg-ink font-semibold text-bg' : 'border-faint text-ink hover:border-ink',
            )}
          >
            <FontAwesomeIcon icon={faSliders} className="text-[11px]" />
            Filters{active ? ` · ${active}` : ''}
          </button>
        </div>
      ) : (
        <div className="mx-auto flex max-w-[1800px] flex-wrap items-center gap-x-5 gap-y-2 px-6 pb-2.5">
          {controls}
          <Group icon={faMagnifyingGlass} label="Find">
            <div className="flex flex-wrap items-center gap-3">
              <SearchBox value={filters.q} entries={entries} noun={cfg.noun} dutyIcon={cfg.dutyIcon} onChange={(q) => set({ q })} onSelect={onSelectPerson} />
              {linesSwitch}
            </div>
          </Group>
        </div>
      )}

      <BottomSheet open={small && panel} onClose={() => setPanel(false)} label="Filters">
        <Stacked.Provider value={true}>
          <div className="flex flex-col gap-5 pt-1 pb-2">
            {controls}
            {linesSwitch}
            <div className="flex items-center gap-2 border-t border-faint pt-4">
              <button
                type="button"
                onClick={onReset}
                disabled={!dirty}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-faint px-3 py-1.5 text-[13px] text-ink disabled:cursor-default disabled:border-transparent disabled:text-faint"
              >
                <FontAwesomeIcon icon={faRotateLeft} className="text-[11px]" /> Reset
              </button>
              <button
                type="button"
                onClick={() => setPanel(false)}
                className="ml-auto inline-flex cursor-pointer items-center rounded-full bg-gold px-4 py-1.5 text-[13px] font-semibold whitespace-nowrap text-bg"
              >
                Show {stats.people.toLocaleString()}
              </button>
            </div>
          </div>
        </Stacked.Provider>
      </BottomSheet>

    </div>
  );
}
