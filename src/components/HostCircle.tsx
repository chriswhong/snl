import { memo } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMasksTheater, type IconDefinition } from '@fortawesome/free-solid-svg-icons';
import type { Appearance, Person } from '../types';
import { RING, cx, fmtDate, initials, isUpcoming, tier } from '../lib';

interface Props {
  app: Appearance;
  person: Person | null;
  count: number;
  noun: string;
  dutyIcon: IconDefinition;
  dutyLabel: string;
  off: boolean;
  hi: boolean;
  register: (key: string, el: HTMLElement | null) => void;
}

const ALUM = { past: 'former SNL cast member', current: 'SNL cast member at the time', future: 'later joined the SNL cast' } as const;

const size = 'relative size-(--cell) shrink-0 rounded-full';

/** One circle: a person's stint in one episode. Used for hosts and musical guests alike. */
export default memo(function HostCircle({ app, person, count: n, noun, dutyIcon, dutyLabel, off, hi, register }: Props) {
  if (!person) {
    return (
      <div
        data-off={off || undefined}
        title={app.ep ? `S${app.season} E${app.ep.ep} · ${fmtDate(app.ep.date)} · no ${noun}` : `Season ${app.season}`}
        className={cx(size, 'host border-[1.5px] border-dashed border-faint transition-opacity data-off:opacity-[.12]')}
      />
    );
  }
  const upcoming = !!app.ep && isUpcoming(app.ep.date);
  return (
    <button
      type="button"
      ref={(el) => register(app.key, el)}
      data-key={app.key}
      data-hi={hi || undefined}
      data-off={off || undefined}
      data-upcoming={upcoming || undefined}
      tabIndex={off ? -1 : undefined}
      aria-disabled={off || undefined}
      aria-label={`${person.name}, season ${app.season}${app.ep ? ` episode ${app.ep.ep}` : ''}${app.badge ? `, ${dutyLabel.toLowerCase()}` : ''}${app.alum ? `, ${ALUM[app.alum]}` : ''}${upcoming ? `, upcoming ${fmtDate(app.ep!.date)}` : ''}, ${n} time${n > 1 ? 's' : ''} as ${noun}`}
      style={app.col !== undefined ? { gridColumnStart: app.col + 1 } : undefined}
      className={cx(
        size,
        'host cursor-pointer data-off:cursor-default bg-chip p-0 text-[13px] leading-none font-bold text-muted max-[760px]:text-[10px]',
        'transition-[opacity,filter,scale] duration-200 [&:not([data-off])]:hover:z-10 [&:not([data-off])]:hover:scale-112',
        "after:pointer-events-none after:absolute after:-inset-[3px] after:rounded-full after:border-2 after:content-['']",
        RING[tier(n)],
        // Not aired yet: dashed ring, faded photo.
        'data-upcoming:after:border-dashed data-upcoming:[&>img]:opacity-60',
        'data-hi:z-10 data-hi:scale-112 data-hi:after:border-[3px] data-hi:after:border-ink',
        'data-off:opacity-[.12] data-off:grayscale',
        'outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink',
      )}
    >
      {person.img ? (
        <img src={person.img} alt="" loading="lazy" decoding="async" className="block size-full rounded-full object-cover object-[50%_18%]" />
      ) : (
        initials(person.name)
      )}
      {app.alum && (
        // Cast-member badge: bottom-left, mirroring the duty badge.
        <span
          title={ALUM[app.alum]}
          className="absolute -bottom-[10%] -left-[18%] z-[1] grid size-[48%] place-items-center rounded-full border-2 border-bg bg-gold text-bg shadow-[0_1px_4px_rgba(0,0,0,.5)]"
        >
          <FontAwesomeIcon icon={faMasksTheater} className="text-[calc(var(--cell)*0.19)]" />
        </span>
      )}
      {app.badge && (
        // Badge sits on the rim, bottom-right, above the tier ring.
        <span className="absolute -right-[18%] -bottom-[10%] z-[1] grid size-[48%] place-items-center rounded-full border-2 border-bg bg-ink text-bg shadow-[0_1px_4px_rgba(0,0,0,.5)]">
          <FontAwesomeIcon icon={dutyIcon} className="text-[calc(var(--cell)*0.2)]" />
        </span>
      )}
    </button>
  );
});
