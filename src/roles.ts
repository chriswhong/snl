import { faMasksTheater, faMicrophone, faMusic, type IconDefinition } from '@fortawesome/free-solid-svg-icons';
import type { Role } from './types';

/** A "times" filter option. `tier` (1–5) also picks the ring/line colour. */
export interface Bucket {
  tier: number;
  label: string;
  aria: string;
}

/** Everything that differs between the three views. */
export interface RoleConfig {
  role: Role;
  path: string; // relative to the site root
  tab: string;
  tabIcon: IconDefinition;
  noun: string;
  nounPlural: string;
  stintPlural: string; // what one circle is, plural
  titleTail: string;
  dek: (people: number, episodes: number, seasons: number) => string;
  timesLabel: string;
  buckets: Bucket[];
  tierOf: (n: number) => number;
  fiveTip: string | null; // tooltip on the top bucket
  /** Badge when the person also did another job. */
  dutyIcon: IconDefinition;
  dutyShort: string; // filter + legend
  dutySentence: string; // header: "…the badge marks …"
  dutySelf: string; // card, same person
  dutyVia: (name: string) => string; // card, via a band/member
  sameNight: string; // others in the same role that night
  otherIcon: IconDefinition;
  otherLabel: string;
  timesText: (n: number) => string;
}

const fiveBuckets = (verb: string): Bucket[] => [
  { tier: 1, label: 'Once', aria: `${verb} once` },
  { tier: 2, label: '2×', aria: `${verb} twice` },
  { tier: 3, label: '3×', aria: `${verb} three times` },
  { tier: 4, label: '4×', aria: `${verb} four times` },
  { tier: 5, label: '5+', aria: `${verb} five or more times` },
];

export const ROLES: Record<Role, RoleConfig> = {
  hosts: {
    role: 'hosts',
    path: '',
    tab: 'Hosts',
    tabIcon: faMicrophone,
    noun: 'host',
    nounPlural: 'hosts',
    stintPlural: 'hosting stints',
    titleTail: 'host',
    dek: (n, e, s) =>
      `${n} people have hosted ${e.toLocaleString()} episodes over ${s} seasons. Each circle is one hosting stint, season by season. Lines join the same person across the years.`,
    timesLabel: 'Times hosted',
    buckets: fiveBuckets('Hosted'),
    tierOf: (n) => Math.min(n, 5),
    fiveTip: 'The Five-Timers Club',
    dutyIcon: faMusic,
    dutyShort: 'Also musical guest',
    dutySentence: 'nights the host was also the musical guest',
    dutySelf: 'Also the musical guest',
    dutyVia: (band) => `Also musical guest, with ${band}`,
    sameNight: 'Co-hosted with',
    otherIcon: faMusic,
    otherLabel: 'Musical guest',
    timesText: (n) => (n >= 5 ? `Five-Timers Club · ${n} times` : n === 1 ? 'Hosted once' : `Hosted ${n} times`),
  },
  guests: {
    role: 'guests',
    path: 'musical-guests/',
    tab: 'Musical guests',
    tabIcon: faMusic,
    noun: 'musical guest',
    nounPlural: 'musical guests',
    stintPlural: 'performances',
    titleTail: 'musical guest',
    dek: (n, e, s) =>
      `${n} acts have performed on ${e.toLocaleString()} episodes over ${s} seasons. Each circle is one performance, season by season. Lines join the same act across the years.`,
    timesLabel: 'Times performed',
    buckets: fiveBuckets('Performed'),
    tierOf: (n) => Math.min(n, 5),
    fiveTip: 'Five or more appearances',
    dutyIcon: faMicrophone,
    dutyShort: 'Also hosted',
    dutySentence: 'nights the act (or a member) also hosted',
    dutySelf: 'Also hosted that night',
    dutyVia: (member) => `Hosted by member ${member}`,
    sameNight: 'Shared the night with',
    otherIcon: faMicrophone,
    otherLabel: 'Host',
    timesText: (n) => (n === 1 ? 'Musical guest once' : `Musical guest ${n} times`),
  },
  cast: {
    role: 'cast',
    path: 'cast/',
    tab: 'Cast',
    tabIcon: faMasksTheater,
    noun: 'cast member',
    nounPlural: 'cast members',
    stintPlural: 'cast seasons',
    titleTail: 'cast member',
    dek: (n, _e, s) =>
      `${n} performers have been in the cast over ${s} seasons. Each vertical line is one cast member, left to right in the order they joined; its length is their tenure. A dotted gap means they left and came back.`,
    timesLabel: 'Seasons in the cast',
    buckets: [
      { tier: 1, label: '1', aria: 'One season' },
      { tier: 2, label: '2–3', aria: 'Two to three seasons' },
      { tier: 3, label: '4–6', aria: 'Four to six seasons' },
      { tier: 4, label: '7–9', aria: 'Seven to nine seasons' },
      { tier: 5, label: '10+', aria: 'Ten or more seasons' },
    ],
    tierOf: (n) => (n >= 10 ? 5 : n >= 7 ? 4 : n >= 4 ? 3 : n >= 2 ? 2 : 1),
    fiveTip: 'Ten seasons or more',
    dutyIcon: faMicrophone,
    dutyShort: 'Also hosted',
    dutySentence: 'cast members who have hosted the show',
    dutySelf: 'Has hosted SNL',
    dutyVia: (n) => n,
    sameNight: 'Cast that season',
    otherIcon: faMicrophone,
    otherLabel: 'Hosted',
    timesText: (n) => (n === 1 ? 'One season in the cast' : `${n} seasons in the cast`),
  },
};

export const ROLE_ORDER: Role[] = ['hosts', 'guests', 'cast'];
