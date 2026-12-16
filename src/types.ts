export type Gender = 'male' | 'female' | 'other' | 'group' | null;
export type Role = 'hosts' | 'guests' | 'cast';

export interface Person {
  name: string;
  gender: Gender;
  img: string | null;
  wiki: string | null;
  /** Author + license of `img` (always present when img is). */
  credit?: PhotoCredit;
  /** Musical acts: broad genre buckets (see GENRES) and a few of Wikidata's own labels. */
  genres?: string[];
  genreLabels?: string[];
}

export interface PhotoCredit {
  by: string;
  license: string;
  licenseUrl?: string;
  /** File description page on Wikimedia Commons / Wikipedia. */
  page: string;
}

export interface Episode {
  n: number | null;
  season: number;
  ep: number;
  date: string; // YYYY-MM-DD
  hosts: string[]; // person ids
  guests: string[]; // musical act ids
  guest: string | null; // musical guest credit as written on Wikipedia
  /** [hostId, guestId] pairs where the host was also (in) the musical act. */
  duty?: [string, string][];
}

export interface CastMember {
  id: string;
  stints: [number, number][]; // inclusive season ranges
  rep: boolean;
  featured: boolean;
  update: boolean; // Weekend Update anchor
  writer: boolean;
}

export interface Season {
  season: number;
  years: string;
  start: number;
}

export interface SnlData {
  generated: string;
  sources: string[];
  license?: { data: string; photos: string };
  seasons: Season[];
  episodes: Episode[];
  cast: CastMember[];
  people: Record<string, Person>;
}

/** One circle: a person's stint in one episode (hosts, guests) or one season (cast); or an empty slot. */
export interface Appearance {
  key: string;
  id: string | null;
  season: number;
  ep?: Episode; // hosts/guests only
  /** They also did the other job: the partner id (themselves, or the band/member). Used by the filter. */
  duty?: string;
  /** Show the duty badge on this circle (cast: only on the last season, to avoid repeating it). */
  badge?: boolean;
  /** Hosts only: this host was in the SNL cast before, during or after this episode. */
  alum?: 'past' | 'current' | 'future';
  /** Fixed column (cast): a person keeps the same column for a whole stint. */
  col?: number;
}

export type GenderFilter = 'all' | 'female' | 'male' | 'other';

export interface Filters {
  gender: GenderFilter;
  counts: string[]; // all of '1'..'5', or exactly one tier
  range: [number, number];
  q: string;
  duty: boolean;
  /** Genre bucket key, '' = any (musical guests only). */
  genre: string;
  lines: boolean;
}
