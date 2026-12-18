// Build-time SEO / AI-readability for a client-rendered site.
//
// From public/snl.json, every build (so the weekly data refresh keeps it current):
//   - <head>: title, description, canonical, Open Graph, Twitter card, favicon, JSON-LD
//   - #root: a plain-HTML summary for crawlers that don't run JavaScript (React replaces it on load)
//   - Markdown twins of each page (index.md beside index.html), /sitemap.md and /llms.txt
//   - /robots.txt and /sitemap.xml
//
// Facts all come from the data file; nothing here is hand-written per person.

import fs from 'node:fs';
import path from 'node:path';

const SITE = 'https://snl.chriswhong.com';
const NAME = 'Every SNL';
const AUTHOR = { name: 'Chris Whong', url: 'https://chriswhong.com', bsky: 'https://bsky.app/profile/chriswhong.bsky.social' };
const SHOW = {
  name: 'Saturday Night Live',
  wikipedia: 'https://en.wikipedia.org/wiki/Saturday_Night_Live',
  wikidata: 'https://www.wikidata.org/wiki/Q13979',
};
const LICENSE = 'https://creativecommons.org/licenses/by-sa/4.0/';
const DISCLAIMER =
  'An unofficial fan project. Not affiliated with or endorsed by NBC, NBCUniversal, Broadway Video or Saturday Night Live. "Saturday Night Live" and "SNL" are trademarks of NBCUniversal Media, LLC.';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const mdEsc = (s) => String(s).replace(/\|/g, '\\|');
const n = (x) => x.toLocaleString('en-US');
const plural = (k, one, many) => `${n(k)} ${k === 1 ? one : many}`;

/** Everything the pages need, derived once per build. */
function derive(full) {
  // Announced-but-unaired episodes are for the interactive page; counts and lists here are aired only.
  const today = new Date().toISOString().slice(0, 10);
  const data = { ...full, episodes: full.episodes.filter((e) => e.date <= today) };
  const P = data.people;
  const first = data.seasons[0];
  const last = data.seasons.at(-1);
  const years = `${first.start}–${last.years.split('–')[1] ? String(last.start + 1) : last.start}`;
  const updated = data.generated.slice(0, 10);
  const tally = (key) => {
    const m = new Map();
    for (const e of data.episodes) for (const id of e[key]) m.set(id, (m.get(id) || 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1] || P[a[0]].name.localeCompare(P[b[0]].name));
  };
  const hosts = tally('hosts');
  const guests = tally('guests');
  const cast = [...data.cast].sort((a, b) => a.stints[0][0] - b.stints[0][0] || P[a.id].name.localeCompare(P[b.id].name));
  return { P, first, last, years, updated, hosts, guests, cast, episodes: data.episodes, seasons: data.seasons };
}

const seasonsText = (stints) => stints.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(', ');

/** The four pages: route, data role, and text. */
function pages(d) {
  const { hosts, guests, cast, episodes, seasons, years } = d;
  const five = hosts.filter(([, k]) => k >= 5).length;
  return [
    {
      path: '/',
      html: 'index.html',
      md: 'index.md',
      title: `All ${n(hosts.length)} SNL Hosts, Season by Season (${years}) · ${NAME}`,
      h1: 'Every Saturday Night Live host',
      description: `Every Saturday Night Live host since 1975: ${n(hosts.length)} people, ${n(episodes.length)} episodes, ${seasons.length} seasons, with repeat hosts and the ${five}-member Five-Timers Club linked.`,
      og: 'og-hosts.png',
    },
    {
      path: '/musical-guests/',
      html: 'musical-guests/index.html',
      md: 'musical-guests/index.md',
      title: `All ${n(guests.length)} SNL Musical Guests, Season by Season · ${NAME}`,
      h1: 'Every Saturday Night Live musical guest',
      description: `Every Saturday Night Live musical guest since 1975: ${n(guests.length)} acts across ${n(episodes.length)} episodes, with repeat performers linked and filters by genre.`,
      og: 'og-musical-guests.png',
    },
    {
      path: '/cast/',
      html: 'cast/index.html',
      md: 'cast/index.md',
      title: `All ${n(cast.length)} SNL Cast Members, ${years} · ${NAME}`,
      h1: 'Every Saturday Night Live cast member',
      description: `Every Saturday Night Live cast member since 1975: ${n(cast.length)} people, each tenure drawn season by season, from the original Not Ready for Prime Time Players to today.`,
      og: 'og-cast.png',
    },
    {
      path: '/credits/',
      html: 'credits/index.html',
      md: 'credits/index.md',
      title: `Sources & credits · ${NAME}`,
      h1: 'Sources & credits',
      description: 'Where the data comes from (Wikipedia, Wikidata, Wikimedia Commons), its license, and the author and license of every photo used on the site.',
      og: 'og-hosts.png',
    },
  ];
}

// ------------------------------------------------------------------ JSON-LD
function jsonLd(d, page) {
  const url = SITE + page.path;
  const person = { '@type': 'Person', '@id': `${SITE}/#author`, name: AUTHOR.name, url: AUTHOR.url, sameAs: [AUTHOR.bsky] };
  const show = { '@type': 'TVSeries', '@id': `${SITE}/#show`, name: SHOW.name, sameAs: [SHOW.wikipedia, SHOW.wikidata] };
  const graph = [
    { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: NAME, description: page.path === '/' ? page.description : undefined, inLanguage: 'en', author: { '@id': person['@id'] } },
    person,
    show,
    {
      '@type': page.path === '/credits/' ? 'WebPage' : 'CollectionPage',
      '@id': `${url}#page`,
      url,
      name: page.title,
      description: page.description,
      inLanguage: 'en',
      isPartOf: { '@id': `${SITE}/#website` },
      about: { '@id': show['@id'] },
      author: { '@id': person['@id'] },
      dateModified: d.updated,
      primaryImageOfPage: { '@type': 'ImageObject', url: `${SITE}/${page.og}`, width: 1200, height: 630 },
      license: LICENSE,
    },
    {
      '@type': 'Dataset',
      '@id': `${SITE}/#dataset`,
      name: 'Every Saturday Night Live host, musical guest and cast member',
      description: `Every episode of Saturday Night Live since 1975 (${n(d.episodes.length)} episodes, ${d.seasons.length} seasons) with its hosts and musical guests, plus every cast member's seasons. Rebuilt weekly from Wikipedia and Wikidata.`,
      url: `${SITE}/`,
      creator: { '@id': person['@id'] },
      about: { '@id': show['@id'] },
      license: LICENSE,
      isAccessibleForFree: true,
      temporalCoverage: `${d.episodes[0].date}/${d.episodes.at(-1).date}`,
      dateModified: d.updated,
      isBasedOn: [
        'https://en.wikipedia.org/wiki/List_of_Saturday_Night_Live_episodes_(seasons_1%E2%80%9330)',
        'https://en.wikipedia.org/wiki/List_of_Saturday_Night_Live_episodes_(season_31%E2%80%93present)',
        'https://en.wikipedia.org/wiki/List_of_Saturday_Night_Live_cast_members',
        'https://www.wikidata.org/',
      ],
      keywords: ['Saturday Night Live', 'SNL', 'SNL hosts', 'SNL musical guests', 'SNL cast members', 'television'],
      distribution: [
        { '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${SITE}/snl.json` },
        { '@type': 'DataDownload', encodingFormat: 'text/markdown', contentUrl: `${SITE}/index.md` },
      ],
    },
  ];
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

// ------------------------------------------------------------------ <head>
function head(d, page) {
  const url = SITE + page.path;
  const img = `${SITE}/${page.og}`;
  const alt = `${page.h1}: a grid of portraits, one circle per appearance, season by season.`;
  return [
    `<link rel="canonical" href="${url}">`,
    `<link rel="icon" href="/favicon.svg" type="image/svg+xml">`,
    `<link rel="alternate" type="text/markdown" href="${SITE}/${page.md}" title="${esc(page.h1)} (Markdown)">`,
    `<meta name="theme-color" content="#0f0e0d">`,
    `<meta name="author" content="${AUTHOR.name}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${NAME}">`,
    `<meta property="og:locale" content="en_US">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:title" content="${esc(page.title)}">`,
    `<meta property="og:description" content="${esc(page.description)}">`,
    `<meta property="og:image" content="${img}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${esc(alt)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(page.title)}">`,
    `<meta name="twitter:description" content="${esc(page.description)}">`,
    `<meta name="twitter:image" content="${img}">`,
    `<script type="application/ld+json">${jsonLd(d, page)}</script>`,
  ].join('\n  ');
}

// ------------------------------------------------------------------ fallback body (no-JS readers)
function fallback(d, page, all) {
  const { P } = d;
  const nav = all
    .filter((p) => p !== page)
    .map((p) => `<a href="${p.path}">${esc(p.h1.replace('Every Saturday Night Live ', 'Every '))}</a>`)
    .join(' · ');
  let list = '';
  if (page.path === '/') {
    list = `<h2>Hosts by number of times hosted</h2><ol>${d.hosts.map(([id, k]) => `<li>${esc(P[id].name)}: ${k}</li>`).join('')}</ol>`;
  } else if (page.path === '/musical-guests/') {
    list = `<h2>Musical guests by number of appearances</h2><ol>${d.guests.map(([id, k]) => `<li>${esc(P[id].name)}: ${k}</li>`).join('')}</ol>`;
  } else if (page.path === '/cast/') {
    list = `<h2>Cast members and their seasons</h2><ul>${d.cast.map((c) => `<li>${esc(P[c.id].name)}: seasons ${seasonsText(c.stints)}</li>`).join('')}</ul>`;
  }
  return `<div class="seo-fallback" style="max-width:70ch;margin:2rem auto;padding:0 1.5rem;font:15px/1.5 system-ui,sans-serif;color:#9a928a">
    <h1 style="color:#f3ede4">${esc(page.h1)}</h1>
    <p>${esc(page.description)} Data from Wikipedia and Wikidata, updated ${d.updated}.</p>
    <p>${nav} · <a href="/${page.md}">This page as Markdown</a></p>
    ${list ? `<details><summary>Full list</summary>${list}</details>` : ''}
  </div>`;
}

// ------------------------------------------------------------------ Markdown
function mdHeader(d, page) {
  return `# ${page.h1}

> ${page.description}

- Interactive version: ${SITE}${page.path}
- Updated: ${d.updated} (rebuilt weekly from Wikipedia and Wikidata)
- License: data derived from Wikipedia, shared under CC BY-SA 4.0 (${LICENSE}). Sources: ${SITE}/credits/
- By ${AUTHOR.name} (${AUTHOR.url}). ${DISCLAIMER}
`;
}

function markdown(d, page) {
  const { P } = d;
  const h = mdHeader(d, page);
  if (page.path === '/') {
    const bySeason = d.seasons.map((s) => {
      const rows = d.episodes
        .filter((e) => e.season === s.season)
        .map((e) => `| ${e.ep} | ${e.date} | ${mdEsc(e.hosts.map((id) => P[id].name).join(', ') || '—')} | ${mdEsc(e.guest || '—')} |`)
        .join('\n');
      return `### Season ${s.season} (${s.years})\n\n| Ep. | Air date | Host | Musical guest |\n|---|---|---|---|\n${rows}\n`;
    });
    return `${h}
## Hosts by number of times hosted

${plural(d.hosts.length, 'person has', 'people have')} hosted. Those who hosted five or more times are known as the Five-Timers Club.

| Host | Times hosted |
|---|---|
${d.hosts.map(([id, k]) => `| ${mdEsc(P[id].name)} | ${k} |`).join('\n')}

## Every episode, season by season

${bySeason.join('\n')}`;
  }
  if (page.path === '/musical-guests/') {
    return `${h}
## Musical guests by number of appearances

| Musical guest | Appearances | Genres |
|---|---|---|
${d.guests.map(([id, k]) => `| ${mdEsc(P[id].name)} | ${k} | ${mdEsc((P[id].genreLabels || []).join(', '))} |`).join('\n')}

Every episode with its host and musical guest, as credited on Wikipedia: ${SITE}/index.md
`;
  }
  if (page.path === '/cast/') {
    const role = (c) => [c.rep && 'repertory', c.featured && 'featured', c.update && 'Weekend Update', c.writer && 'writer'].filter(Boolean).join(', ');
    return `${h}
## Cast members, in order of their first season

| Cast member | Seasons | Billing |
|---|---|---|
${d.cast.map((c) => `| ${mdEsc(P[c.id].name)} | ${seasonsText(c.stints)} | ${role(c)} |`).join('\n')}
`;
  }
  // credits
  const photos = Object.values(P)
    .filter((p) => p.img && p.credit)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => `- ${mdEsc(p.name)}: ${p.credit.by}, ${p.credit.license}${p.credit.licenseUrl ? ` (${p.credit.licenseUrl})` : ''}. File: ${p.credit.page}`)
    .join('\n');
  return `${h}
## Data sources

- Episodes, air dates, hosts and musical guests: Wikipedia, List of Saturday Night Live episodes (seasons 1–30 and season 31–present).
- Cast members and their seasons: Wikipedia, List of Saturday Night Live cast members.
- Gender, band membership and musical genres: Wikidata (CC0).

Wikipedia text is available under CC BY-SA 4.0; the full authorship of each article is in its page history. The site's data file (${SITE}/snl.json) is shared under the same license.

## Photos

Every photo is a free-licensed or public-domain image from Wikimedia Commons or Wikipedia, shown cropped to a circle.

${photos}

## Contact

Corrections or questions: ${AUTHOR.bsky}
`;
}

function sitemapMd(d, all) {
  return `# ${NAME}: site map

Every page of ${SITE} in Markdown. Updated ${d.updated}.

${all.map((p) => `- [${p.h1}](${SITE}/${p.md}): ${p.description}`).join('\n')}
- [Raw data (JSON)](${SITE}/snl.json): every episode, person, cast tenure and photo credit; CC BY-SA 4.0.
`;
}

function llmsTxt(d, all) {
  return `# ${NAME}

> Interactive charts of every Saturday Night Live host, musical guest and cast member since 1975 (${n(d.episodes.length)} episodes, ${d.seasons.length} seasons), rebuilt weekly from Wikipedia and Wikidata. Updated ${d.updated}.

Each page below has a Markdown version with the full data as tables, so you can answer questions such as who has hosted most often or which seasons a cast member was on. Start with the site map at ${SITE}/sitemap.md, or go straight to the page you need.

${DISCLAIMER} Data is shared under CC BY-SA 4.0: please credit "${NAME} (${SITE}), from Wikipedia".

## Pages

${all.map((p) => `- [${p.h1}](${SITE}/${p.md}): ${p.description}`).join('\n')}

## Data

- [snl.json](${SITE}/snl.json): every episode with hosts and musical guests, every cast member's seasons, gender, genres and photo credits.
- [Site map](${SITE}/sitemap.md)
`;
}

function robots() {
  return `# ${NAME}: all pages are public. Readable Markdown versions: ${SITE}/llms.txt and ${SITE}/sitemap.md
User-agent: *
Allow: /

Sitemap: ${SITE}/sitemap.xml
`;
}

function sitemapXml(d, all) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Markdown versions of these pages: ${SITE}/sitemap.md -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${all.map((p) => `  <url><loc>${SITE}${p.path}</loc><lastmod>${d.updated}</lastmod></url>`).join('\n')}
</urlset>
`;
}

// ------------------------------------------------------------------ plugin
export default function seo({ dataFile }) {
  let d, all;
  const load = () => {
    d = derive(JSON.parse(fs.readFileSync(dataFile, 'utf8')));
    all = pages(d);
  };
  return {
    name: 'every-snl-seo',
    buildStart: load,
    configureServer: load,
    transformIndexHtml(html, ctx) {
      if (!d) load();
      const rel = path.relative(process.cwd(), ctx.filename).split(path.sep).join('/');
      const page = all.find((p) => p.html === rel);
      if (!page) return html;
      return html
        .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(page.title)}</title>`)
        .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(page.description)}">\n  ${head(d, page)}`)
        .replace(/(<div id="root"[^>]*>)(<\/div>)/, `$1${fallback(d, page, all)}$2`);
    },
    generateBundle() {
      const emit = (fileName, source) => this.emitFile({ type: 'asset', fileName, source });
      for (const p of all) emit(p.md, markdown(d, p));
      emit('sitemap.md', sitemapMd(d, all));
      emit('llms.txt', llmsTxt(d, all));
      emit('robots.txt', robots());
      emit('sitemap.xml', sitemapXml(d, all));
    },
  };
}
