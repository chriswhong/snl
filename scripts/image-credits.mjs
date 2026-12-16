#!/usr/bin/env node
// Photo licensing: looks up author + license for every image in people{} via the
// MediaWiki imageinfo API, attaches a `credit`, and drops any image whose license
// can't be confirmed as free (public domain, CC0, CC BY, CC BY-SA, GFDL, FAL…).
//
// Called by build-data.mjs. Can also be run alone to patch public/snl.json:
//   node scripts/image-credits.mjs

import * as cheerio from 'cheerio';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chunk, get } from './wiki.mjs';

/** "File name.jpg" from any Wikimedia image URL we store. */
export function fileFromUrl(u) {
  const { pathname } = new URL(u);
  let seg;
  const fp = pathname.indexOf('Special:FilePath/');
  if (fp >= 0) seg = pathname.slice(fp + 'Special:FilePath/'.length);
  else {
    const parts = pathname.split('/');
    const t = parts.indexOf('thumb');
    seg = t >= 0 ? parts[t + 3] : parts.at(-1); // /thumb/a/ab/<file>/250px-<file>
  }
  return decodeURIComponent(seg).replace(/_/g, ' ');
}

const THUMB = 120;
const FREE = /^(cc0|cc[ -]by(-sa)?([ -]\d|$)|public domain|pd\b|gfdl|fal|free art|attribution|no restrictions|copyrighted free use)/i;
const text = (html) =>
  html
    ? cheerio.load(`<div>${html}</div>`)('div').text().replace(/\s+/g, ' ')
        // Commons' {{Unknown|author}} template renders its label twice.
        .replace(/(Unknown author)(?:\s*Unknown author)+/gi, '$1')
        .trim()
    : '';

export async function addImageCredits(people) {
  const files = new Map(); // file -> [person ids]
  for (const [id, p] of Object.entries(people)) {
    if (!p.img) continue;
    const f = fileFromUrl(p.img);
    (files.get(f) ?? files.set(f, []).get(f)).push(id);
  }

  const meta = new Map(); // file -> imageinfo
  for (const batch of chunk([...files.keys()], 50)) {
    const url = new URL('https://en.wikipedia.org/w/api.php');
    Object.entries({
      action: 'query', format: 'json', formatversion: '2',
      prop: 'imageinfo', iiprop: 'extmetadata|url',
      iiextmetadatafilter: 'Artist|Credit|LicenseShortName|LicenseUrl|Copyrighted|NonFree|AttributionRequired',
      // Circles show at 32–40px (64px in the card): one 120px thumbnail, sharp on 2–3× screens, ~6 KB.
      // 120 is one of Wikimedia's standard thumbnail widths; others (e.g. 80) are refused.
      iiurlwidth: String(THUMB),
      titles: batch.map((f) => `File:${f}`).join('|'),
    }).forEach(([k, v]) => url.searchParams.set(k, v));
    const q = (await (await get(url)).json()).query;
    const alias = new Map((q.normalized || []).map((n) => [n.from, n.to]));
    const byTitle = new Map(q.pages.map((p) => [p.title, p]));
    for (const f of batch) {
      const t = `File:${f}`;
      meta.set(f, byTitle.get(alias.get(t) ?? t)?.imageinfo?.[0] ?? null);
    }
  }

  const rejected = [];
  for (const [f, ids] of files) {
    const ii = meta.get(f);
    const m = ii?.extmetadata ?? {};
    const v = (k) => m[k]?.value ?? '';
    const license = text(v('LicenseShortName'));
    const pd = v('Copyrighted') === 'False';
    const ok = ii && v('NonFree') !== 'true' && !/\b(NC|ND)\b/.test(license) && (pd || FREE.test(license));
    // No author named on the file page: credit links to the file page, the source we got it from.
    const by = text(v('Artist')) || text(v('Credit')) || 'Unknown author';
    for (const id of ids) {
      if (!ok) {
        rejected.push(`${people[id].name}: ${f} [${ii ? license || 'no license' : 'missing'}]`);
        people[id].img = null;
        delete people[id].credit;
        continue;
      }
      // Same file, resized: Wikimedia returns the original instead when it's already that small.
      if (ii.thumburl) people[id].img = ii.thumburl;
      people[id].credit = {
        by,
        license: license || 'Public domain',
        ...(v('LicenseUrl') ? { licenseUrl: v('LicenseUrl') } : {}),
        page: ii.descriptionurl,
      };
    }
  }
  console.log(`image credits: ${files.size} files, ${rejected.length} people dropped for unconfirmed license`);
  for (const r of rejected) console.log('  dropped', r);
}

// Standalone: patch the existing data file.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'snl.json');
  const data = JSON.parse(await fs.readFile(OUT, 'utf8'));
  await addImageCredits(data.people);
  await fs.writeFile(OUT, JSON.stringify(data));
}
