#!/usr/bin/env node
// Musical genres for musical acts, from Wikidata "genre" (P136). Wikidata's genres
// are very fine-grained ("East Coast hip-hop", "dance-pop"), so each label is mapped
// to one or more broad buckets for the filter; the first few raw labels are kept
// for the card.
//
// Called by build-data.mjs. Can also be run alone to patch public/snl.json:
//   node scripts/genres.mjs

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chunk, get } from './wiki.mjs';

// Order matters only for display. A label can land in several buckets ("pop rock").
export const BUCKETS = [
  ['pop', /\bpop\b|adult contemporary|bubblegum|boy band|girl group/],
  ['rock', /rock|punk|metal|grunge|new wave|power pop|britpop|shoegaze|emo\b|hardcore(?! hip)/],
  ['hiphop', /hip.?hop|\brap\b|trap music|gangsta|drill|grime|crunk|bounce music|horrorcore/],
  ['rnb', /r&b|rhythm and blues|soul|funk|disco|motown|minneapolis sound|gospel|new jack swing|quiet storm|doo-wop/],
  ['country', /country|bluegrass|honky|western swing|outlaw/],
  ['folk', /folk|singer-songwriter|americana|acoustic|celtic/],
  ['jazz', /jazz|(?<!rhythm and )blues|swing|bebop|big band|boogie|ragtime|cabaret|traditional pop|vocal music/],
  ['electronic', /electro|house|garage|techno|\bedm\b|dance music|trance|dubstep|synth|ambient|trip hop|drum and bass|industrial|downtempo/],
  ['latin', /latin|reggaeton|salsa|bachata|cumbia|bossa|samba|tejano|mariachi|ranchera|urbano|merengue|flamenco|corrido|brazil/],
  ['reggae', /reggae|\bska\b|dancehall|dub\b|calypso|afrobeat|afro|africa|world|isicathamiya|mbaqanga|zydeco|cajun|k-pop|j-pop|soca/],
];
const DROP = /^(music|song|musical|vocal)$/i;

export async function addGenres(people, actIds) {
  const qids = [...new Set(actIds)].filter((id) => /^Q\d+$/.test(id));
  const byAct = new Map();
  for (const b of chunk(qids, 50)) {
    const { entities } = await (await get(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims&ids=${b.join('|')}`)).json();
    for (const id of b) {
      const e = entities[id] ?? Object.values(entities).find((x) => x.redirects?.from === id);
      const cs = (e?.claims?.P136 || []).filter((c) => c.rank !== 'deprecated');
      cs.sort((x, y) => (y.rank === 'preferred') - (x.rank === 'preferred'));
      byAct.set(id, cs.map((c) => c.mainsnak?.datavalue?.value?.id).filter(Boolean));
    }
  }
  const labels = new Map();
  const gq = [...new Set([...byAct.values()].flat())];
  for (const b of chunk(gq, 50)) {
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=labels&languages=en|mul&languagefallback=1&ids=${b.join('|')}`;
    const { entities } = await (await get(url)).json();
    for (const [id, e] of Object.entries(entities)) {
      const l = e.labels?.en?.value || e.labels?.mul?.value;
      if (l) labels.set(id, l);
    }
  }

  let tagged = 0;
  for (const [id, gs] of byAct) {
    const p = people[id];
    if (!p) continue;
    const raw = [...new Set(gs.map((g) => labels.get(g)).filter((l) => l && !DROP.test(l)))];
    if (!raw.length) continue;
    const keys = BUCKETS.filter(([, re]) => raw.some((n) => re.test(n.toLowerCase()))).map(([k]) => k);
    p.genres = keys.length ? keys : ['other'];
    // Shown on the card: "pop music" -> "pop".
    p.genreLabels = [...new Set(raw.map((l) => l.replace(/ music$/, '').replace(/^music of /i, '')))].slice(0, 4);
    tagged++;
  }
  const count = {};
  for (const id of byAct.keys()) for (const k of people[id]?.genres ?? ['(none)']) count[k] = (count[k] || 0) + 1;
  console.log(`genres: ${tagged}/${qids.length} acts tagged`, count);
}

// Standalone: patch the existing data file.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'snl.json');
  const data = JSON.parse(await fs.readFile(OUT, 'utf8'));
  await addGenres(data.people, data.episodes.flatMap((e) => e.guests));
  await fs.writeFile(OUT, JSON.stringify(data));
}
