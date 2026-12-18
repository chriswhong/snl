import type { Filters, GenderFilter, Person } from './types';

export const ALL_COUNTS = ['1', '2', '3', '4', '5'];
export const tier = (n: number) => Math.min(n, 5);

export const fmtDate = (d: string) =>
  new Date(d + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/** Not aired yet (viewer's local date): announced on Wikipedia, kept so the page can show it early. */
export const isUpcoming = (d: string) => d > new Date().toLocaleDateString('en-CA');

export const initials = (name: string) =>
  name.split(/\s+/).filter((w) => /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join('');

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

// Literal class strings so Tailwind can see them.
export const RING: Record<number, string> = {
  1: 'after:border-transparent',
  2: 'after:border-c2',
  3: 'after:border-c3',
  4: 'after:border-c4',
  5: 'after:border-gold',
};
export const STROKE: Record<number, string> = {
  2: 'stroke-c2 opacity-30',
  3: 'stroke-c3 opacity-30',
  4: 'stroke-c4 opacity-35',
  5: 'stroke-gold opacity-45',
};

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Broad genres for the musical-guest filter; keys match scripts/genres.mjs. */
export const GENRES: [string, string][] = [
  ['pop', 'Pop'],
  ['rock', 'Rock'],
  ['hiphop', 'Hip-hop'],
  ['rnb', 'R&B & soul'],
  ['country', 'Country'],
  ['folk', 'Folk & singer-songwriter'],
  ['jazz', 'Jazz & blues'],
  ['electronic', 'Electronic & dance'],
  ['latin', 'Latin'],
  ['reggae', 'Reggae & world'],
  ['other', 'Other'],
];

export function matches(p: Person, count: number, f: Filters, tierOf: (n: number) => number) {
  if (f.genre && !p.genres?.includes(f.genre)) return false;
  if (f.gender === 'other') {
    if (p.gender === 'male' || p.gender === 'female') return false;
  } else if (f.gender !== 'all' && p.gender !== f.gender) return false;
  if (!f.counts.includes(String(tierOf(count)))) return false;
  if (f.q.trim() && !fold(p.name).includes(fold(f.q.trim()))) return false;
  return true;
}

export const isFiltering = (f: Filters) => f.gender !== 'all' || f.counts.length < 5 || !!f.q || f.duty || !!f.genre;

// ---------------------------------------------------------------- URL state
const GENDERS: GenderFilter[] = ['all', 'female', 'male', 'other'];

export function readUrl(first: number, last: number): Filters {
  const qs = new URLSearchParams(location.search);
  const g = qs.get('g') as GenderFilter;
  const n = qs.get('n')?.split('').filter((c) => ALL_COUNTS.includes(c));
  const [a, b] = (qs.get('s') || '').split('-').map(Number);
  return {
    gender: GENDERS.includes(g) ? g : 'all',
    counts: n?.length === 1 ? n : ALL_COUNTS,
    range: [a >= first && a <= last ? a : first, b >= first && b <= last && b >= (a || first) ? b : last],
    q: qs.get('q') || '',
    duty: qs.get('d') === '1',
    genre: GENRES.some(([k]) => k === qs.get('genre')) ? qs.get('genre')! : '',
    lines: qs.get('lines') !== '0',
  };
}

/** URL-safe slug of a name: "Beyoncé" -> "beyonce", "Simon & Garfunkel" -> "simon-and-garfunkel". */
export const slugify = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * A stable slug per person for ?person= links. Two people with the same name (rare) are told apart
 * by their Wikidata id: the first, by id order, keeps the plain slug.
 */
export function personSlugs(people: Record<string, Person>) {
  const slugOf = new Map<string, string>();
  const idOf = new Map<string, string>();
  for (const id of Object.keys(people).sort()) {
    const base = slugify(people[id].name) || id.toLowerCase();
    const slug = idOf.has(base) ? `${base}-${id.toLowerCase()}` : base;
    slugOf.set(id, slug);
    idOf.set(slug, id);
  }
  return { slugOf, idOf };
}

/** The ?person= slug the page was opened with, if any. */
export const readPersonSlug = () => new URLSearchParams(location.search).get('person');

export function writeUrl(f: Filters, first: number, last: number, person?: string | null) {
  const p = new URLSearchParams();
  if (person) p.set('person', person);
  if (f.gender !== 'all') p.set('g', f.gender);
  if (f.counts.length < 5) p.set('n', [...f.counts].sort().join(''));
  if (f.range[0] !== first || f.range[1] !== last) p.set('s', f.range.join('-'));
  if (f.q) p.set('q', f.q);
  if (f.duty) p.set('d', '1');
  if (f.genre) p.set('genre', f.genre);
  if (!f.lines) p.set('lines', '0');
  const s = p.toString();
  history.replaceState(null, '', s ? `?${s}` : location.pathname);
}

export const defaultFilters = (first: number, last: number, lines = true): Filters => ({
  gender: 'all',
  counts: ALL_COUNTS,
  range: [first, last],
  q: '',
  duty: false,
  genre: '',
  lines,
});

export const isDirty = (f: Filters, first: number, last: number) =>
  isFiltering(f) || f.range[0] !== first || f.range[1] !== last;

/** Decade a season starts in, e.g. 1980 for 1980–81. A divider goes before the first season of each decade. */
export const decadeOf = (startYear: number) => Math.floor(startYear / 10) * 10;

/** Site root relative to the current page ("./" or "../"), from <meta name="site-root">. */
export const siteRoot = () => document.querySelector<HTMLMetaElement>('meta[name="site-root"]')?.content ?? './';
