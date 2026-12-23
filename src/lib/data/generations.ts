// Curated content for the "Generations in space" story: the moments it annotates and its photographs.
// The explorer shows the same moments when the population is divided by age.
import { img } from '$lib/eras';
import type { Backdrop, Moment } from './story';

/** In launch order. `ages` names whose age at launch leads the card. */
export const GENERATION_MOMENTS: Moment[] = [
  {
    flight: 'vostok-1',
    title: 'Yuri Gagarin: First Person in Space',
    sub: 'Vostok 1 · 12 April 1961',
    ages: ['yuri-gagarin'],
    image: img('photos/vostok-1-1961-640.webp'),
    alt: 'Vostok 1 on the pad at Baikonur, 12 April 1961',
    credit: 'public domain',
    focus: '50% 30%',
  },
  { flight: 'vostok-2', title: 'Gherman Titov: Youngest Person to Orbit Earth', sub: 'Vostok 2 · August 1961', ages: ['gherman-titov'] },
  {
    flight: 'vostok-6',
    title: 'Valentina Tereshkova: Youngest Woman to Orbit Earth',
    sub: 'Vostok 6 · June 1963',
    ages: ['valentina-tereshkova'],
    image: img('photos/tereshkova-1963-600.webp'),
    alt: 'Valentina Tereshkova, 1963',
    credit: 'Alexander Mokletsov / RIA Novosti, CC BY-SA 3.0',
  },
  { flight: 'apollo-14', title: 'Alan Shepard: Oldest Person to Walk on the Moon', sub: 'Apollo 14 · February 1971', ages: ['alan-shepard'] },
  { flight: 'apollo-16', title: 'Charles Duke: Youngest Person to Walk on the Moon', sub: 'Apollo 16 · April 1972', ages: ['charles-duke'] },
  { flight: 'apollo-soyuz', title: 'Deke Slayton: First Person Over 50 in Space', sub: 'Apollo–Soyuz · July 1975', ages: ['deke-slayton'] },
  { flight: 'sts-51-f', title: 'Karl Henize: Oldest Person to Have Flown, Until 1990', sub: 'STS-51-F · July 1985', ages: ['karl-gordon-henize'] },
  { flight: 'soyuz-tm-12', title: 'Helen Sharman: First Briton in Space', sub: 'Soyuz TM-12 · May 1991', ages: ['helen-sharman'] },
  { flight: 'sts-80', title: 'Story Musgrave: First Person Over 60 in Space', sub: 'STS-80 · November 1996', ages: ['story-musgrave'] },
  {
    flight: 'sts-95',
    title: 'John Glenn: Oldest Person to Orbit Earth',
    sub: 'STS-95 · October 1998, 36 years after Friendship 7',
    ages: ['john-glenn'],
    image: img('photos/glenn-sts95-1998-640.webp'),
    alt: 'John Glenn on the middeck of Discovery during STS-95, 1998',
    credit: 'NASA · STS-95, 1998',
    focus: '50% 30%',
  },
  { flight: 'soyuz-tm-32', title: 'Dennis Tito: First Person to Pay for a Trip to the ISS', sub: 'Soyuz TM-32 · April 2001', ages: ['dennis-tito'] },
  { flight: 'blue-origin-ns-16', title: 'Oliver Daemen and Wally Funk: Youngest Person and Oldest Woman to Reach Space, on One Flight', sub: 'New Shepard NS-16 · 20 July 2021', ages: ['oliver-daemen', 'wally-funk'] },
  { flight: 'blue-origin-ns-18', title: 'William Shatner: First Person Over 90 in Space', sub: 'New Shepard NS-18 · 13 October 2021', ages: ['william-shatner'] },
  { flight: 'axiom-mission-1', title: 'Larry Connor: Oldest Person to Visit the ISS', sub: 'Axiom 1 · April 2022', ages: ['larry-connor'] },
  { flight: 'blue-origin-ns-25', title: 'Ed Dwight: Oldest Person to Reach Space', sub: 'New Shepard NS-25 · 19 May 2024', ages: ['ed-dwight'] },
  { flight: 'soyuz-ms-26', title: 'Don Pettit: Seven Months Aboard, Home on a 70th Birthday', sub: 'Soyuz MS-26 · landed 20 April 2025', ages: ['donald-pettit'] },
  { flight: 'axiom-4', title: 'Peggy Whitson: Oldest Woman to Orbit Earth', sub: 'Axiom 4 · June 2025', ages: ['peggy-whitson'] },
];

export const GENERATION_BACKDROPS: Backdrop[] = [
  { id: 'race', path: 'photos/apollo-11-launch', credit: 'NASA · GPN-2000-000630 · Apollo 11 lifts off, 16 July 1969', pos: 'center 30%' },
  { id: 'shuttle-mir', path: 'photos/glenn-sts95-1998', credit: 'NASA · John Glenn aboard Discovery, STS-95, 1998', pos: 'center 25%' },
  { id: 'iss', path: 'photos/iss-2011', credit: 'NASA · S134-E-010137 · The ISS from a departing Soyuz, 23 May 2011', pos: 'center' },
  { id: 'dragon', path: 'photos/polaris-dawn-crew', credit: 'U.S. Air Force / Justin Pacheco · The Polaris Dawn crew · public domain', pos: 'center 25%' },
  { id: 'after', path: 'women/bg-tiangong', credit: 'China Manned Space Engineering Office · Tiangong from Shenzhou 15, 2023 · CC BY 4.0', pos: 'center' },
];
