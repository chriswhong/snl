import { useId, useMemo, useState } from 'react';
import { Popover } from 'radix-ui';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMagnifyingGlass, faStar, faXmark, type IconDefinition } from '@fortawesome/free-solid-svg-icons';
import type { Person } from '../types';
import { cx, initials } from '../lib';

export interface SearchEntry {
  id: string;
  p: Person;
  count: number;
  duty: number;
}

interface Props {
  /** Stretch to the container (mobile bar) instead of a fixed width. */
  wide?: boolean;
  value: string;
  entries: SearchEntry[];
  noun: string;
  dutyIcon: IconDefinition;
  onChange: (q: string) => void;
  onSelect: (id: string) => void;
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Combobox (ARIA 1.2 pattern) over the real host names, listbox in a Radix Popover. */
export default function SearchBox({ value, entries, noun, dutyIcon, onChange, onSelect, wide }: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();

  const index = useMemo(() => entries.map((e) => ({ ...e, n: norm(e.p.name), words: norm(e.p.name).split(/[\s.-]+/) })), [entries]);

  const results = useMemo(() => {
    const q = norm(value.trim());
    if (!q) return [];
    return index
      .map((e) => ({ ...e, score: e.n.startsWith(q) ? 0 : e.words.some((w) => w.startsWith(q)) ? 1 : e.n.includes(q) ? 2 : 9 }))
      .filter((e) => e.score < 9)
      .sort((a, b) => a.score - b.score || b.count - a.count || a.p.name.localeCompare(b.p.name))
      .slice(0, 8);
  }, [index, value]);

  const show = open && results.length > 0 && !(results.length === 1 && results[0].p.name === value);
  const choose = (id: string) => {
    onSelect(id);
    setOpen(false);
  };

  return (
    <Popover.Root open={show} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <div className={wide ? 'relative min-w-0 flex-1' : 'relative'}>
          <FontAwesomeIcon icon={faMagnifyingGlass} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[11px] text-muted" />
          <input
            type="text"
            role="combobox"
            aria-expanded={show}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={show ? `${listId}-${active}` : undefined}
            aria-label={`Search ${noun}s by name`}
            value={value}
            placeholder={`${noun[0].toUpperCase()}${noun.slice(1)} name…`}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              onChange(e.target.value);
              setActive(0);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                setOpen(true);
                if (results.length) setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length);
              } else if (e.key === 'Enter' && show) {
                e.preventDefault();
                choose(results[active]?.id ?? results[0].id);
              } else if (e.key === 'Escape') {
                if (show) setOpen(false);
                else onChange('');
              }
            }}
            className={`${wide ? 'w-full' : 'w-[170px]'} rounded-full border border-faint bg-panel py-1 pr-7 pl-8 text-[12.5px] text-ink outline-none placeholder:text-muted focus:border-ink`}
          />
          {value && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => onChange('')}
              className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer p-0.5 text-[11px] text-muted hover:text-ink"
            >
              <FontAwesomeIcon icon={faXmark} />
            </button>
          )}
        </div>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          className="z-50 w-[260px] overflow-hidden rounded-xl border border-faint bg-panel py-1 shadow-[0_12px_40px_rgba(0,0,0,.55)]"
        >
          <ul id={listId} role="listbox" aria-label={`Matching ${noun}s`}>
            {results.map(({ id, p, count, duty }, i) => (
              <li
                key={id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()} // keep focus in the input
                onClick={() => choose(id)}
                onMouseMove={() => setActive(i)}
                className={cx('flex cursor-pointer items-center gap-2.5 px-2.5 py-1.5 text-[13px]', i === active && 'bg-chip')}
              >
                {p.img ? (
                  <img src={p.img} alt="" className="size-7 flex-none rounded-full object-cover object-[50%_18%]" />
                ) : (
                  <span className="grid size-7 flex-none place-items-center rounded-full bg-chip text-[10px] font-bold text-muted">{initials(p.name)}</span>
                )}
                <span className="min-w-0 flex-1 truncate">
                  <Highlight text={p.name} q={value} />
                </span>
                {duty > 0 && <FontAwesomeIcon icon={dutyIcon} className="text-[10px] text-muted" title="Double duty" />}
                <span className={cx('text-xs tabular-nums', count >= 5 ? 'font-semibold text-gold' : 'text-muted')}>
                  {count >= 5 && <FontAwesomeIcon icon={faStar} className="mr-1 text-[9px]" />}
                  {count}×
                </span>
              </li>
            ))}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Highlight({ text, q }: { text: string; q: string }) {
  const i = norm(text).indexOf(norm(q.trim()));
  if (!q.trim() || i < 0) return <>{text}</>;
  const j = i + q.trim().length;
  return (
    <>
      {text.slice(0, i)}
      <b className="font-semibold text-ink">{text.slice(i, j)}</b>
      {text.slice(j)}
    </>
  );
}
