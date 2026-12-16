import type { PhotoCredit as Credit } from '../types';

const link = 'underline decoration-faint underline-offset-2 hover:text-ink';

/**
 * "Photo: Author / CC BY-SA 4.0", linking the file page and the license.
 * `short` shortens a long author line for small cards; the full text stays in the tooltip and on /credits/.
 */
export default function PhotoCredit({ credit, className, short }: { credit: Credit; className?: string; short?: boolean }) {
  const by = short && credit.by.length > 90 ? credit.by.slice(0, 87).trimEnd() + '…' : credit.by;
  return (
    <span className={className}>
      Photo:{' '}
      <a href={credit.page} target="_blank" rel="noopener" className={link} title={by === credit.by ? undefined : credit.by}>
        {by}
      </a>
      {' / '}
      {credit.licenseUrl ? (
        <a href={credit.licenseUrl} target="_blank" rel="noopener license" className={link}>
          {credit.license}
        </a>
      ) : (
        credit.license
      )}
      , cropped
    </span>
  );
}
