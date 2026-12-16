import { useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faSpinner } from '@fortawesome/free-solid-svg-icons';
import type { SnlData } from './types';
import { fmtDate, siteRoot } from './lib';
import PhotoCredit from './components/PhotoCredit';

/** /credits/: data sources, licenses, and author + license for every photo the site shows. */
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
      <h1 className="text-[clamp(30px,5vw,46px)] leading-none font-extrabold tracking-[-0.02em]">Sources &amp; credits</h1>
      <div className="mt-4 max-w-[70ch] space-y-4 text-[15px] text-muted">
        <p>
          An unofficial fan project by{' '}
          <a href="https://chriswhong.com" className="underline decoration-faint underline-offset-2 hover:text-ink">Chris Whong</a>. Not affiliated with or endorsed by NBC, NBCUniversal, Broadway
          Video or <i>Saturday Night Live</i>. “Saturday Night Live” and “SNL” are trademarks of NBCUniversal Media, LLC. All of the
          data below comes from volunteer editors of Wikipedia, Wikidata and Wikimedia Commons: thank you.
        </p>

        <h2 className="pt-2 text-lg font-bold text-ink">Data</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Episodes, air dates, hosts and musical guests: Wikipedia,{' '}
            <a href="https://en.wikipedia.org/wiki/List_of_Saturday_Night_Live_episodes_(seasons_1%E2%80%9330)" className="underline decoration-faint underline-offset-2 hover:text-ink">
              List of Saturday Night Live episodes (seasons 1–30)
            </a>{' '}
            and{' '}
            <a href="https://en.wikipedia.org/wiki/List_of_Saturday_Night_Live_episodes_(season_31%E2%80%93present)" className="underline decoration-faint underline-offset-2 hover:text-ink">
              (season 31–present)
            </a>
            .
          </li>
          <li>
            Cast members and their seasons: Wikipedia,{' '}
            <a href="https://en.wikipedia.org/wiki/List_of_Saturday_Night_Live_cast_members" className="underline decoration-faint underline-offset-2 hover:text-ink">
              List of Saturday Night Live cast members
            </a>
            .
          </li>
          <li>
            Gender, band membership and musical genres:{' '}
            <a href="https://www.wikidata.org/" className="underline decoration-faint underline-offset-2 hover:text-ink">Wikidata</a>, available under{' '}
            <a href="https://creativecommons.org/publicdomain/zero/1.0/" className="underline decoration-faint underline-offset-2 hover:text-ink">CC0</a>.
          </li>
        </ul>
        <p>
          Wikipedia text is available under the{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="license" className="underline decoration-faint underline-offset-2 hover:text-ink">
            Creative Commons Attribution-ShareAlike 4.0
          </a>{' '}
          license; the full authorship of each article is in its page history. The site's data file,{' '}
          <a href={`${siteRoot()}snl.json`} className="underline decoration-faint underline-offset-2 hover:text-ink">snl.json</a>, is rebuilt from these pages every week and is shared under the same
          license (CC BY-SA 4.0). It is reorganized and cross-linked, and guest names are matched to Wikipedia articles and Wikidata
          items, so errors in matching are this site's, not Wikipedia's.
        </p>

        <h2 className="pt-2 text-lg font-bold text-ink">Photos</h2>
        <p>
          Every photo on this site is a free-licensed or public-domain image from Wikimedia Commons or Wikipedia, loaded directly from
          Wikimedia's servers. Each is shown cropped to a circle; nothing else is changed. Follow a photographer's name for the original
          file and its full license terms.
        </p>
        <p>
          The data build checks every image's license and leaves out any it can't confirm as free (public domain, CC0, CC BY, CC BY-SA,
          GFDL). Where the file page names no author, the credit reads “Unknown author” and links to that page, which has the
          image's full source and history. People without a photo appear as initials. If you
          made one of these photos and want it credited differently or removed, or you spot a mistake, get in touch on Bluesky at{' '}
          <a href="https://bsky.app/profile/chriswhong.bsky.social" className="underline decoration-faint underline-offset-2 hover:text-ink">
            @chriswhong.bsky.social
          </a>
          .
        </p>

        <h2 className="pt-2 text-lg font-bold text-ink">Software</h2>
        <p>
          Icons by <a href="https://fontawesome.com" className="underline decoration-faint underline-offset-2 hover:text-ink">Font Awesome</a> Free (
          <a href="https://fontawesome.com/license/free" className="underline decoration-faint underline-offset-2 hover:text-ink">icons CC BY 4.0, code MIT</a>). Title type is{' '}
          <a href="https://fonts.google.com/specimen/Instrument+Serif" className="underline decoration-faint underline-offset-2 hover:text-ink">
            Instrument Serif
          </a>{' '}
          by the Instrument Serif Project Authors (SIL Open Font License 1.1). Built with React, Radix UI, Tailwind CSS
          and Vite. Licenses for all bundled open-source code:{' '}
          <a href={`${siteRoot()}third-party-licenses.md`} className="underline decoration-faint underline-offset-2 hover:text-ink">third-party-licenses.md</a>.
        </p>
      </div>

      <h2 className="mt-10 text-lg font-bold">Photo credits</h2>
      {error && <p className="mt-8 text-c4">Couldn't load the data ({error}).</p>}
      {!data && !error && (
        <p className="mt-8 text-muted">
          <FontAwesomeIcon icon={faSpinner} spin className="mr-2" /> Loading…
        </p>
      )}
      {data && (
        <>
          <p className="mt-2 mb-3 text-xs text-muted">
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
