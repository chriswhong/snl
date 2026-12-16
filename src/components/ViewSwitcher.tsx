import { DropdownMenu } from 'radix-ui';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faChevronDown } from '@fortawesome/free-solid-svg-icons';
import type { Role } from '../types';
import { ROLE_ORDER, ROLES, type RoleConfig } from '../roles';
import { cx, siteRoot } from '../lib';

/**
 * The last word of the title ("Every Saturday Night Live host ▾") as the view switcher.
 * Items are real links, so each view keeps its own URL, history entry and crawlable page.
 */
export default function ViewSwitcher({ cfg, counts }: { cfg: RoleConfig; counts: Record<Role, number> }) {
  const root = siteRoot();
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={`Showing ${cfg.nounPlural}. Switch view`}
        className={cx(
          'group inline-flex cursor-pointer items-baseline gap-[0.18em] rounded-[0.15em] text-inherit outline-none',
          'underline decoration-gold decoration-dotted decoration-[0.06em] underline-offset-[0.14em]',
          'transition-colors hover:text-gold focus-visible:ring-2 focus-visible:ring-gold data-[state=open]:text-gold',
        )}
      >
        {cfg.titleTail}
        <FontAwesomeIcon
          icon={faChevronDown}
          className="self-center text-[0.42em] text-gold transition-transform group-data-[state=open]:rotate-180"
        />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={8}
          className="z-50 min-w-[230px] rounded-xl border border-faint bg-panel p-1 text-[14px] shadow-2xl shadow-black/50"
        >
          <DropdownMenu.Label className="px-3 pt-2 pb-1 text-[11px] font-semibold text-muted">Every SNL…</DropdownMenu.Label>
          {ROLE_ORDER.map((r) => {
            const R = ROLES[r];
            const here = r === cfg.role;
            return (
              <DropdownMenu.Item key={r} asChild>
                <a
                  href={`${root}${R.path}`}
                  aria-current={here ? 'page' : undefined}
                  className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 outline-none data-[highlighted]:bg-chip"
                >
                  <FontAwesomeIcon icon={R.tabIcon} className={cx('w-4 text-[13px]', here ? 'text-gold' : 'text-muted')} />
                  <span className={cx('flex-1', here ? 'font-semibold text-ink' : 'text-ink')}>{R.titleTail}</span>
                  <span className="text-xs text-muted tabular-nums">{counts[r].toLocaleString()}</span>
                  <FontAwesomeIcon icon={faCheck} className={cx('w-3 text-[11px] text-gold', !here && 'invisible')} />
                </a>
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
