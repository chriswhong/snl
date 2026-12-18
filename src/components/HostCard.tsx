import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowUpRightFromSquare, faMasksTheater, faNewspaper, faPen, faStar, faThumbtack, faXmark } from '@fortawesome/free-solid-svg-icons';
import type { Appearance, CastMember, Episode, Person } from '../types';
import type { RoleConfig } from '../roles';
import { cx, fmtDate, isUpcoming } from '../lib';
import PhotoCredit from './PhotoCredit';

interface Props {
  cfg: RoleConfig;
  app: Appearance;
  people: Record<string, Person>;
  count: number;
  dutyCount: number;
  stints: Appearance[];
  pinned: boolean;
  onClose: () => void;
  /** Cast view only. */
  castInfo?: CastMember;
  hosted: Episode[];
  seasonYears: (season: number) => string;
  /** Fill the container (bottom sheet) instead of the popover's fixed width. */
  wide?: boolean;
}

/** Popover content for a host, musical guest or cast member. */
export default function HostCard(props: Props) {
  const { cfg, app, people, count: n, dutyCount, pinned, onClose } = props;
  const p = people[app.id!];
  const five = n >= 5 && cfg.role === 'hosts';

  return (
    <div className={cx('text-[13px]', props.wide ? 'w-full' : 'w-[290px]')}>
      <header className="mb-2.5 flex items-center gap-3">
        {p.img ? (
          <img src={p.img} alt="" className="size-16 flex-none rounded-full bg-chip object-cover object-[50%_18%]" />
        ) : (
          <div className="size-16 flex-none rounded-full bg-chip" />
        )}
        <div className="min-w-0">
          <h2 className="text-[17px] leading-tight font-bold">{p.name}</h2>
          <div className={cx('mt-0.5', five ? 'font-semibold text-gold' : 'text-muted')}>
            {five && <FontAwesomeIcon icon={faStar} className="mr-1 text-[11px]" />}
            {cfg.timesText(n)}
            {cfg.role !== 'cast' && dutyCount > 1 && <span className="font-normal text-muted"> · {dutyCount}× double duty</span>}
          </div>
          {cfg.role === 'guests' && p.genreLabels && <div className="mt-0.5 truncate text-xs text-muted">{p.genreLabels.join(' · ')}</div>}
          {cfg.role === 'hosts' && props.castInfo && (
            <div className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-gold px-2 py-0.5 text-[11px] font-semibold text-bg">
              <FontAwesomeIcon icon={faMasksTheater} className="text-[10px]" />
              Cast member, season{props.castInfo.stints.length > 1 || props.castInfo.stints[0][0] !== props.castInfo.stints[0][1] ? 's' : ''}{' '}
              {props.castInfo.stints.map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(', ')}
            </div>
          )}
        </div>
        {pinned && (
          <button type="button" onClick={onClose} aria-label="Close" className="ml-auto cursor-pointer self-start p-1 text-muted hover:text-ink">
            <FontAwesomeIcon icon={faXmark} />
          </button>
        )}
      </header>

      {cfg.role === 'cast' ? <CastBody {...props} /> : <EpisodeBody {...props} />}

      <div className="mt-2 text-xs text-muted">
        {pinned ? (
          p.wiki && (
            <a href={p.wiki} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 text-ink underline decoration-muted underline-offset-2">
              Wikipedia <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="text-[10px]" />
            </a>
          )
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <FontAwesomeIcon icon={faThumbtack} className="text-[10px]" /> Click to pin
          </span>
        )}
      </div>
      {p.credit && <PhotoCredit short credit={p.credit} className="mt-2 block border-t border-faint pt-2 text-[11px] leading-snug text-muted" />}
    </div>
  );
}

function DutyChip({ cfg, text }: { cfg: RoleConfig; text: string }) {
  return (
    <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-ink py-1 pr-3 pl-1 text-xs font-semibold text-bg">
      <span className="grid size-5 place-items-center rounded-full bg-bg text-ink">
        <FontAwesomeIcon icon={cfg.dutyIcon} className="text-[9px]" />
      </span>
      {text}
    </p>
  );
}

/** Hosts and musical guests: this episode, then every stint. */
function EpisodeBody({ cfg, app, people, stints }: Props) {
  const ep = app.ep!;
  const others = ep[cfg.role as 'hosts' | 'guests'].filter((h) => h !== app.id).map((h) => people[h].name);
  const otherSide = cfg.role === 'hosts' ? ep.guest : ep.hosts.map((h) => people[h].name).join(', ') || null;
  return (
    <>
      {app.duty && <DutyChip cfg={cfg} text={app.duty === app.id ? cfg.dutySelf : cfg.dutyVia(people[app.duty].name)} />}
      <p className="mb-2">
        Season {ep.season}, episode {ep.ep} · {fmtDate(ep.date)}
        {isUpcoming(ep.date) && <span className="ml-1.5 rounded-sm bg-chip px-1 py-px text-[10px] font-semibold tracking-wide text-ink uppercase">Upcoming</span>}
        {others.length > 0 && (
          <>
            <br />
            {cfg.sameNight} {others.join(', ')}
          </>
        )}
        {otherSide && (
          <span className="mt-0.5 block text-muted">
            <FontAwesomeIcon icon={cfg.otherIcon} className="mr-1.5 text-[10px]" />
            {cfg.otherLabel}: {otherSide}
          </span>
        )}
      </p>
      {stints.length > 1 && (
        <ol className="max-h-[180px] overflow-auto border-t border-faint">
          {stints.map((a) => (
            <li key={a.key} className={cx('flex justify-between gap-2 border-b border-rule py-1', a.key === app.key ? 'font-semibold text-ink' : 'text-muted')}>
              <span>
                S{a.season} · E{a.ep!.ep}
                {a.duty && <FontAwesomeIcon icon={cfg.dutyIcon} className="ml-1.5 text-[10px]" aria-label={cfg.dutyShort} />}
              </span>
              <span>{isUpcoming(a.ep!.date) ? `Upcoming · ${fmtDate(a.ep!.date)}` : fmtDate(a.ep!.date)}</span>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

/** Cast: tenure(s), roles, and any hosting gigs. */
function CastBody({ cfg, app, castInfo, hosted, seasonYears }: Props) {
  if (!castInfo) return null;
  const roles = [castInfo.rep && 'Repertory', castInfo.featured && 'Featured'].filter(Boolean).join(' & ');
  const span = ([a, b]: [number, number]) => {
    const ya = seasonYears(a).split('–')[0];
    const yb = seasonYears(b);
    const end = yb.includes('–') ? +yb.slice(0, 4) + 1 : yb;
    return a === b ? `Season ${a} · ${seasonYears(a)}` : `Seasons ${a}–${b} · ${ya}–${end}`;
  };
  return (
    <>
      {hosted.length > 0 && <DutyChip cfg={cfg} text={hosted.length === 1 ? 'Has hosted SNL once' : `Has hosted SNL ${hosted.length} times`} />}
      <p className="mb-2">
        Season {app.season} · {seasonYears(app.season)}
        {roles && <span className="mt-0.5 block text-muted">{roles} player</span>}
        {(castInfo.update || castInfo.writer) && (
          <span className="mt-0.5 flex gap-3 text-muted">
            {castInfo.update && (
              <span>
                <FontAwesomeIcon icon={faNewspaper} className="mr-1 text-[10px]" />
                Weekend Update anchor
              </span>
            )}
            {castInfo.writer && (
              <span>
                <FontAwesomeIcon icon={faPen} className="mr-1 text-[10px]" />
                Writer
              </span>
            )}
          </span>
        )}
      </p>
      <ol className="max-h-[180px] overflow-auto border-t border-faint">
        {castInfo.stints.map((st) => (
          <li
            key={st[0]}
            className={cx('border-b border-rule py-1', app.season >= st[0] && app.season <= st[1] ? 'font-semibold text-ink' : 'text-muted')}
          >
            {span(st)}
          </li>
        ))}
        {hosted.map((ep) => (
          <li key={ep.date} className="flex justify-between gap-2 border-b border-rule py-1 text-muted">
            <span>
              <FontAwesomeIcon icon={cfg.dutyIcon} className="mr-1.5 text-[10px]" />
              Hosted S{ep.season} · E{ep.ep}
            </span>
            <span>{fmtDate(ep.date)}</span>
          </li>
        ))}
      </ol>
    </>
  );
}
