import { useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faSpinner } from '@fortawesome/free-solid-svg-icons';
import type { SnlData } from './types';
import { fmtDate, siteRoot } from './lib';
import PhotoCredit from './components/PhotoCredit';

/** /credits/: author and license for every photo the site shows. */
export default function Credits() {
  const [data, setData] = useState<SnlData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch(`${siteRoot()}snl.json`)
      .then((r) => r.json())
      .then(setData)
      .catch((e) => setError(String(e)));
  }, []);

  const rows = useMemo(
    () =>
      Object.values(data?.people ?? {})
        .filter((p) => p.img && p.credit)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [data],
  );

  return (
    <div className="mx-auto max-w-[1100px] px-6 pt-8 pb-16">
      <a href={siteRoot()} className="mb-6 inline-flex items-center gap-2 text-[13px] text-muted hover:text-ink">
        <FontAwesomeIcon icon={faArrowLeft} className="text-[11px]" /> Back to the charts
      </a>
      <h1 className="text-[clamp(30px,5vw,46px)] leading-none font-extrabold tracking-[-0.02em]">Photo credits</h1>
      <div className="mt-4 max-w-[70ch] space-y-2 text-[15px] text-muted">
        <p>
          Every photo on this site is a free-licensed or public-domain image from Wikimedia Commons or Wikipedia, loaded directly from
          Wikimedia's servers. Each is shown cropped to a circle; nothing else is changed. Follow a photographer's name for the original
          file and its full license terms.
        </p>
        <p>
          The data build checks every image's license and leaves out any it can't confirm as free (public domain, CC0, CC BY, CC BY-SA,
          GFDL). People without a photo appear as initials.
        </p>
      </div>

      {error && <p className="mt-8 text-c4">Couldn't load the data ({error}).</p>}
      {!data && !error && (
        <p className="mt-8 text-muted">
          <FontAwesomeIcon icon={faSpinner} spin className="mr-2" /> Loading…
        </p>
      )}
      {data && (
        <>
          <p className="mt-8 mb-3 text-xs text-muted">
            {rows.length} photos · updated {fmtDate(data.generated.slice(0, 10))}
          </p>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-x-6 gap-y-3">
            {rows.map((p) => (
              <li key={p.name + p.img} className="flex items-center gap-3 border-t border-rule pt-3">
                <img src={p.img!} alt="" loading="lazy" className="size-10 flex-none rounded-full bg-chip object-cover object-[50%_18%]" />
                <div className="min-w-0 text-[13px]">
                  <div className="font-semibold">{p.name}</div>
                  <PhotoCredit credit={p.credit!} className="block text-xs leading-snug text-muted" />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
