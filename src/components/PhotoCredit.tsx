import type { PhotoCredit as Credit } from '../types';

const link = 'underline decoration-faint underline-offset-2 hover:text-ink';

/** "Photo: Author / CC BY-SA 4.0", linking the file page and the license. */
export default function PhotoCredit({ credit, className }: { credit: Credit; className?: string }) {
  return (
    <span className={className}>
      Photo:{' '}
      <a href={credit.page} target="_blank" rel="noopener" className={link}>
        {credit.by}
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
