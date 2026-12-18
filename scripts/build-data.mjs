#!/usr/bin/env node
// Builds public/snl.json: every SNL episode with its host(s), plus per-person
// gender (Wikidata P21) and a free-licensed headshot (Wikipedia page image) with
// its author and license (see image-credits.mjs).
//
// Sources (both actively maintained by Wikipedia editors, usually updated
// within hours of each broadcast):
//   - List of Saturday Night Live episodes (seasons 1–30)
//   - List of Saturday Night Live episodes (season 31–present)
//
// Usage: node scripts/build-data.mjs

import * as cheerio from 'cheerio';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chunk, get } from './wiki.mjs';
import { addImageCredits } from './image-credits.mjs';
import { addGenres } from './genres.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'snl.json');
const OVERRIDES = path.join(ROOT, 'data', 'overrides.json');

const PAGES = [
  'List_of_Saturday_Night_Live_episodes_(seasons_1–30)',
  'List_of_Saturday_Night_Live_episodes_(season_31–present)',
];

const GENDER = {
  Q6581097: 'male',
  Q6581072: 'female',
  Q2449503: 'male', // trans man
  Q1052281: 'female', // trans woman
};

const clean = (s) => s.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').replace(/ ,/g, ',').trim();

// ---------------------------------------------------------------- episodes
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
// Some season tables lack the hidden ISO date; fall back to "September 25, 2010".
function textDate($, tds) {
  for (const td of tds.toArray()) {
    const m = clean($(td).text()).match(/\b([A-Z][a-z]+) (\d{1,2}), (\d{4})\b/);
    const mo = m ? MONTHS.indexOf(m[1]) : -1;
    if (mo >= 0) return `${m[3]}-${String(mo + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  }
  return '';
}

async function scrapeEpisodes() {
  const today = new Date().toISOString().slice(0, 10);
  const seasons = [];
  const episodes = [];

  for (const page of PAGES) {
    const html = await (await get(`https://en.wikipedia.org/api/rest_v1/page/html/${encodeURIComponent(page)}`)).text();
    const $ = cheerio.load(html);

    $('h3').each((_, h) => {
      const m = ($(h).attr('id') || '').match(/^Season_(\d+)_\((\d{4})(?:–(\d{2,4}))?\)/);
      if (!m) return;
      const season = +m[1];
      const startYear = +m[2];
      const endYear = m[3] ? (m[3].length === 2 ? +(m[2].slice(0, 2) + m[3]) : +m[3]) : startYear;
      const eps = [];

      $(h).closest('section').find('tr.vevent').each((_, row) => {
        const $r = $(row);
        const tds = $r.find('td');
        const date = $r.find('.dtstart').first().text().trim() || textDate($, tds);
        const hostCell = $r.find('td.summary').first();
        const hostText = clean(hostCell.text());
        // Unaired episodes are kept once Wikipedia names the host; the page marks them upcoming.
        if (!date || /^TBA$/i.test(hostText) || (date > today && (!hostText || hostText === '—'))) return;

        const hosts = [];
        hostCell.find('a[rel="mw:WikiLink"]').each((_, a) => {
          const title = $(a).attr('title');
          if (title) hosts.push({ title, name: clean($(a).text()) });
        });
        // Unlinked host name (rare): keep it so the slot still shows a person.
        if (!hosts.length && hostText && !/^\(?none\)?$/i.test(hostText) && hostText !== '—') {
          hosts.push({ title: null, name: hostText });
        }

        const guestCell = hostCell.next('td');
        guestCell.find('br').replaceWith(', '); // stacked credits otherwise run together
        const guestText = clean(guestCell.text());
        const guestLinks = guestCell
          .find('a[rel="mw:WikiLink"]')
          .map((_, a) => ({ title: $(a).attr('title'), text: clean($(a).text()) }))
          .get()
          .filter((l) => l.title);
        eps.push({
          n: +clean($r.find('th').first().text()) || null,
          season,
          ep: +clean($(tds[0]).text()) || eps.length + 1,
          date,
          hosts,
          guest: /^TBA$/i.test(guestText) ? null : guestText || null, // upcoming: guest not announced yet
          guestLinks,
        });
      });

      if (eps.length) {
        seasons.push({ season, years: startYear === endYear ? `${startYear}` : `${startYear}–${String(endYear).slice(2)}`, start: startYear });
        episodes.push(...eps);
      }
    });
  }
  seasons.sort((a, b) => a.season - b.season);
  episodes.sort((a, b) => a.date.localeCompare(b.date));
  return { seasons, episodes };
}

// ---------------------------------------------------------------- cast
// One row per performer, with extra rows (no name cell) for return stints.
// Start/End cells link to "Saturday_Night_Live_season_N", which gives exact seasons.
const CAST_PAGE = 'List_of_Saturday_Night_Live_cast_members';
async function scrapeCast(lastSeason) {
  const html = await (await get(`https://en.wikipedia.org/api/rest_v1/page/html/${encodeURIComponent(CAST_PAGE)}`)).text();
  const $ = cheerio.load(html);
  const seasonIn = (td) => {
    const href = $(td).find('a[href*="Saturday_Night_Live_season_"]').first().attr('href') || '';
    return +(href.match(/season_(\d+)/)?.[1] || 0);
  };
  const cast = [];
  let cur = null;
  $('table.wikitable').first().find('tr').slice(1).each((_, tr) => {
    const $tr = $(tr);
    const tds = $tr.children('td').toArray();
    const th = $tr.children('th[scope="row"]').first();
    if (th.length) {
      const a = th.find('a[rel="mw:WikiLink"]').first();
      // Flag columns, last 7: repertory, featured, middle group, Update anchor, hosted, best-of, writer.
      const flags = tds.slice(-7).map((td) => !!clean($(td).text()));
      cur = {
        title: a.attr('title') || null,
        name: clean(a.text() || th.text()),
        stints: [],
        rep: flags[0], featured: flags[1], update: flags[3], writer: flags[6],
      };
      cast.push(cur);
    }
    if (!cur || !tds.length) return;
    const start = seasonIn(tds[0]);
    if (!start) return;
    const endText = clean($(tds[1]).text()).toLowerCase();
    const end = /present/.test(endText) ? lastSeason : seasonIn(tds[1]) || start; // single-season rows merge start/end
    cur.stints.push([start, Math.max(start, end)]);
  });
  return cast.filter((c) => c.stints.length);
}

// ---------------------------------------------------------------- people
async function resolvePeople(titles) {
  // Wikipedia: redirects, Wikidata id, free page image thumbnail.
  const info = new Map(); // requested title -> {title, qid, img}
  for (const batch of chunk(titles, 50)) {
    const url = new URL('https://en.wikipedia.org/w/api.php');
    Object.entries({
      action: 'query', format: 'json', formatversion: '2', redirects: '1',
      prop: 'pageprops|pageimages', ppprop: 'wikibase_item',
      piprop: 'thumbnail', pithumbsize: '240', pilicense: 'free', pilimit: '50',
      titles: batch.join('|'),
    }).forEach(([k, v]) => url.searchParams.set(k, v));
    const q = (await (await get(url)).json()).query;
    const alias = new Map();
    for (const n of q.normalized || []) alias.set(n.from, n.to);
    for (const r of q.redirects || []) alias.set(r.from, r.to);
    const byTitle = new Map(q.pages.map((p) => [p.title, p]));
    for (const t of batch) {
      let c = t;
      for (let i = 0; i < 3 && alias.has(c); i++) c = alias.get(c);
      const p = byTitle.get(c);
      info.set(t, { title: c, qid: p?.pageprops?.wikibase_item || null, img: p?.thumbnail?.source || null });
    }
  }

  // Wikidata: gender + fallback image (P18).
  const qids = [...new Set([...info.values()].map((v) => v.qid).filter(Boolean))];
  const wd = new Map();
  for (const batch of chunk(qids, 50)) {
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims&ids=${batch.join('|')}`;
    const { entities } = await (await get(url)).json();
    for (const [id, e] of Object.entries(entities)) {
      const val = (p) => {
        const cs = (e.claims?.[p] || []).filter((c) => c.rank !== 'deprecated');
        return (cs.find((c) => c.rank === 'preferred') || cs[0])?.mainsnak?.datavalue?.value;
      };
      const ids = (p) => (e.claims?.[p] || []).filter((c) => c.rank !== 'deprecated').map((c) => c.mainsnak?.datavalue?.value?.id).filter(Boolean);
      const g = val('P21')?.id;
      const p18 = val('P18');
      wd.set(id, {
        // No P21 on a host almost always means a group (The Rolling Stones, the Olsen twins...).
        gender: g ? GENDER[g] || 'other' : 'group',
        memberOf: ids('P463'), // host is in a band…
        hasParts: ids('P527'), // …or the band lists the host as a member
        img: p18 ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(p18.replace(/ /g, '_'))}?width=240` : null,
      });
    }
  }
  return { info, wd };
}

// ---------------------------------------------------------------- main
const { seasons, episodes } = await scrapeEpisodes();
const castRaw = await scrapeCast(seasons.at(-1).season);
// Resolve hosts and musical guests together: guests are needed to spot hosts who
// also performed (same article, or a band the host belongs to).
const titles = [
  ...new Set(
    [...episodes.flatMap((e) => [...e.hosts.map((h) => h.title), ...e.guestLinks.map((l) => l.title)]), ...castRaw.map((c) => c.title)].filter(Boolean),
  ),
];
const { info, wd } = await resolvePeople(titles);
const overrides = JSON.parse(await fs.readFile(OVERRIDES, 'utf8').catch(() => '{}'));

// ---------------------------------------------------------------- people + acts
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const display = (title) => title.replace(/\s*\([^)]*\)$/, ''); // "Jason Lee (actor)" -> "Jason Lee"
const SPLIT = /\s*(?:,|&|\/|\band\b|\bwith\b|\bfeaturing\b|\bfeat\.)\s*/i;

const people = {};
// One id space for hosts and musical acts: the Wikidata id when there is one.
function personId(title, name) {
  const r = title ? info.get(title) : null;
  const id = r?.qid || (r?.title || name).replace(/\s+/g, '_');
  if (!people[id]) {
    const w = (r?.qid && wd.get(r.qid)) || {};
    people[id] = {
      // Current name from the article title ("Ellen Page" -> "Elliot Page").
      name: r ? display(r.title) : name,
      gender: r ? w.gender || null : null,
      img: r?.img || w.img || null,
      wiki: r ? `https://en.wikipedia.org/wiki/${encodeURIComponent(r.title.replace(/ /g, '_'))}` : null,
      ...(overrides[id] || {}),
    };
  }
  return id;
}

// Manual host-as-musical-guest credits no rule can catch, as "YYYY-MM-DD|Host name".
const manualAlsoGuest = new Set(overrides._alsoGuest || []);

for (const ep of episodes) {
  const hosts = ep.hosts.map((h) => ({ ...h, id: personId(h.title, h.name), r: h.title ? info.get(h.title) : null }));
  const guests = ep.guestLinks.map((l) => ({ ...l, id: personId(l.title, l.text), r: info.get(l.title) }));

  // Unlinked acts in the credit text (older rows, or names Wikipedia didn't relink).
  const covered = [...guests.map((g) => norm(g.text)), ...guests.map((g) => norm(display(g.r?.title || g.text)))];
  const hostNames = hosts.flatMap((h) => [h.name, h.r && display(h.r.title)]).filter(Boolean).map(norm);
  const textActs = [];
  for (const raw of (ep.guest || '').split(SPLIT)) {
    const part = raw.replace(/\s+as\s+.*$/i, '').replace(/\([^)]*\)/g, '').trim(); // "Garth Brooks as Chris Gaines"
    const n = norm(part);
    if (n.length < 3 || n === 'none' || /^(the|his|her|their)\b.*\b(band|orchestra)$/.test(n)) continue;
    // Host check first: "Desi Arnaz & Desi Arnaz Jr." must not be swallowed by the Jr. link.
    // Full-name matches only: a bare surname is ambiguous ("Ashford & Simpson" isn't O. J.). Use _alsoGuest for those.
    if (hostNames.includes(n)) { textActs.push({ hostMatch: n }); continue; }
    // A bare surname is safe when _alsoGuest already names that host for this episode ("Tomlin with Howard Shore…").
    const aliasOf = hosts.find((h) => {
      const shown = h.r ? display(h.r.title) : h.name;
      return manualAlsoGuest.has(`${ep.date}|${shown}`) && [h.name, shown].some((x) => norm(x).split(' ').at(-1) === n);
    });
    if (aliasOf) continue;
    if (covered.some((c) => c.includes(n) || n.includes(c))) continue;
    textActs.push({ id: personId(null, part) });
  }

  // Double duty: [hostId, guestId] pairs (same person, or a band the host is in).
  const duty = [];
  const guestIds = guests.map((g) => g.id);
  for (const h of hosts) {
    const shown = h.r ? display(h.r.title) : h.name;
    let gid = null;
    if (guestIds.includes(h.id)) gid = h.id; // same article
    else if (h.r?.qid) {
      const mine = wd.get(h.r.qid);
      const band = guests.find((g) => g.r?.qid && (mine?.memberOf.includes(g.r.qid) || wd.get(g.r.qid)?.hasParts.includes(h.r.qid)));
      if (band) gid = band.id;
    }
    if (!gid && (manualAlsoGuest.has(`${ep.date}|${shown}`) || textActs.some((t) => t.hostMatch && [norm(h.name), norm(shown)].includes(t.hostMatch)))) {
      gid = h.id; // credited in plain text
    }
    if (gid) {
      duty.push([h.id, gid]);
      if (!guestIds.includes(gid)) guestIds.push(gid);
    }
  }
  for (const t of textActs) if (t.id && !guestIds.includes(t.id)) guestIds.push(t.id);

  ep.hosts = hosts.map((h) => h.id);
  ep.guests = guestIds;
  if (duty.length) ep.duty = duty;
  delete ep.guestLinks;
}

const cast = castRaw.map(({ title, name, stints, rep, featured, update, writer }) => ({
  id: personId(title, name),
  stints,
  rep, featured, update, writer,
}));

await addImageCredits(people);
await addGenres(people, episodes.flatMap((e) => e.guests));

const out = {
  generated: new Date().toISOString(),
  sources: [...PAGES, CAST_PAGE].map((p) => `https://en.wikipedia.org/wiki/${encodeURIComponent(p)}`),
  license: {
    data: 'CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Derived from English Wikipedia (CC BY-SA 4.0, see sources) and Wikidata (CC0).',
    photos: 'Each photo keeps its own license: see people[].credit.',
  },
  seasons,
  episodes,
  cast,
  people,
};
await fs.mkdir(path.dirname(OUT), { recursive: true });
await fs.writeFile(OUT, JSON.stringify(out));

// ---------------------------------------------------------------- report
const count = (role) => episodes.reduce((m, e) => (e[role].forEach((id) => (m[id] = (m[id] || 0) + 1)), m), {});
const hc = count('hosts');
const gc = count('guests');
const top = (c) => Object.entries(c).sort((a, b) => b[1] - a[1]).filter(([, n]) => n >= 5).map(([id, n]) => `${people[id].name} (${n})`).join(', ');
console.log(`${seasons.length} seasons, ${episodes.length} episodes, ${Object.keys(hc).length} hosts, ${Object.keys(gc).length} musical acts`);
console.log('unlinked acts:', Object.keys(gc).filter((id) => !people[id].wiki).map((id) => people[id].name).join(' | '));
console.log(`double duty (${episodes.reduce((n, e) => n + (e.duty?.length || 0), 0)}):`, episodes.flatMap((e) => (e.duty || []).map(([h, g]) => `${people[h].name}${h === g ? '' : ` w/ ${people[g].name}`} S${e.season}`)).join(', '));
console.log(`cast: ${cast.length} people; multi-stint: ${cast.filter((c) => c.stints.length > 1).map((c) => `${people[c.id].name} ${JSON.stringify(c.stints)}`).join(', ')}`);
console.log('cast who hosted:', cast.filter((c) => hc[c.id]).length);
console.log('5+ hosts:', top(hc));
console.log('5+ musical guests:', top(gc));
