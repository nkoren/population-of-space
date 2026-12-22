// Curated content for the "Women in space" story: the moments it annotates and the eras it is
// told in. The explorer shows the same moments when the population is broken down by sex.
import { img } from '$lib/eras';

export interface Moment {
  /** flight id; its launch date and Wikipedia link come from the dataset */
  flight: string;
  title: string;
  sub: string;
  image?: string;
  alt?: string;
  credit?: string;
  /** CSS object-position for the portrait crop */
  focus?: string;
}

/** In launch order. */
export const WOMEN_IN_SPACE_MOMENTS: Moment[] = [
  {
    flight: 'vostok-6',
    title: 'Valentina Tereshkova: First Woman in Space',
    sub: 'Vostok 6 · 16–19 June 1963',
    image: img('women/tereshkova-suit-1963.webp'),
    alt: 'Valentina Tereshkova in her spacesuit beside the Vostok 6 capsule',
    credit: 'NASA / StarChild (colourised), public domain',
  },
  {
    flight: 'sts-7',
    title: 'Sally Ride: First American Woman in Space',
    sub: 'STS-7 · 18–24 June 1983',
    image: img('women/ride-1984.webp'),
    alt: 'Sally Ride, NASA portrait, 1984',
    credit: 'NASA, 1984, public domain',
  },
  {
    flight: 'soyuz-t-12',
    title: 'Svetlana Savitskaya: First Woman to Walk in Space',
    sub: 'Salyut 7 · 25 July 1984',
    image: img('women/savitskaya-stamp-1983.webp'),
    alt: 'Svetlana Savitskaya on a 1983 Soviet postage stamp',
    credit: 'USSR Post, 1983 stamp, public domain',
    focus: '50% 40%',
  },
  {
    flight: 'sts-41-g',
    title: 'Kathryn Sullivan: First American Woman to Walk in Space',
    sub: 'STS-41-G · 11 October 1984',
    image: img('women/sullivan-nasa.webp'),
    alt: 'Kathryn Sullivan, NASA portrait',
    credit: 'NASA, public domain',
  },
  {
    flight: 'soyuz-tm-20',
    title: 'Yelena Kondakova: First Long-Duration Female Spaceflight',
    sub: 'Mir · 169 days, October 1994 – March 1995',
    image: img('women/kondakova-nasa.webp'),
    alt: 'Yelena Kondakova, NASA portrait',
    credit: 'NASA, public domain',
  },
  {
    flight: 'sts-76',
    title: 'Shannon Lucid: 188 Days on Mir, a Record for Women',
    sub: 'Mir · March–September 1996',
    image: img('women/lucid-mir-1996.webp'),
    alt: 'Shannon Lucid aboard Mir, 1996',
    credit: 'NASA, 1996, public domain',
    focus: '47% 45%',
  },
  {
    flight: 'sts-93',
    title: 'Eileen Collins: First Woman to Command a Space Mission',
    sub: 'STS-93 · 23–28 July 1999',
    image: img('women/collins-sts93-1999.webp'),
    alt: 'Eileen Collins in her flight suit before STS-93',
    credit: 'NASA / Robert Markowitz, 1999, public domain',
  },
  { flight: 'sts-102', title: 'Susan Helms: First Woman to Live Aboard the ISS', sub: 'Expedition 2 · March–August 2001' },
  { flight: 'soyuz-tma-11', title: 'Peggy Whitson: First Woman to Command the ISS', sub: 'Expedition 16 · October 2007' },
  { flight: 'sts-131', title: 'Four Women in Orbit at Once', sub: 'STS-131 and Expedition 23 · April 2010', image: img('women/kibo-sts131-2010.webp'), alt: 'The STS-131 and Expedition 23 crews in the Kibo module', credit: 'NASA · S131-E-010002' },
  { flight: 'shenzhou-9', title: 'Liu Yang: First Chinese Woman in Space', sub: 'Shenzhou 9 · June 2012' },
  { flight: 'soyuz-ms-12', title: 'Christina Koch: 328 Days, and the First All-Female Spacewalk', sub: 'ISS · March 2019 – February 2020' },
  { flight: 'shenzhou-13', title: 'Wang Yaping: First Woman Aboard Tiangong, First Chinese Woman to Walk in Space', sub: 'Shenzhou 13 · October 2021' },
  { flight: 'spacex-crew-5', title: 'Five Women in Orbit at Once', sub: 'Aboard the ISS and Tiangong · October 2022' },
  { flight: 'axiom-mission-2', title: 'Rayyanah Barnawi: First Arab Woman in Space', sub: 'Axiom Mission 2 · May 2023' },
  { flight: 'polaris-dawn', title: 'Sarah Gillis and Anna Menon: First Commercial Spacewalk', sub: 'Polaris Dawn · September 2024' },
  { flight: 'artemis-ii', title: 'Christina Koch: First Woman to Fly to the Moon', sub: 'Artemis II · April 2026' },
];

export interface StoryEra {
  id: string;
  name: string;
  /** Years the timeline shows; `to: null` means through today. */
  from: number;
  to: number | null;
  /** One neutral line under the name. */
  blurb: string;
  /** Where the globe opens for this era. */
  open: string;
}

export const WOMEN_ERAS: StoryEra[] = [
  { id: 'race', name: 'First space race', from: 1961, to: 1981, blurb: 'Vostok to Salyut 6', open: '1961-04-12T06:30:00Z' },
  { id: 'shuttle-mir', name: 'Shuttle and Mir', from: 1981, to: 2000.83, blurb: 'Larger crews, longer stays', open: '1981-04-12T18:00:00Z' },
  { id: 'iss', name: 'International Space Station', from: 2000.83, to: 2020.4, blurb: 'Continuous occupation begins', open: '2000-11-03T00:00:00Z' },
  { id: 'dragon', name: 'Dragon and Tiangong', from: 2020.4, to: null, blurb: 'Two stations, private crews, the Moon', open: '2020-05-31T18:00:00Z' },
];

export interface Backdrop {
  id: string;
  file: string;
  credit: string;
  pos: string;
}

/**
 * One photograph per part of the story. Files are `public/img/women/<file>-{800,1600}.webp`,
 * re-encoded from the originals in `public/img/`.
 */
export const WOMEN_BACKDROPS: Backdrop[] = [
  { id: 'race', file: 'bg-vostok', credit: 'Vostok 1 on the pad at Baikonur, 12 April 1961 · public domain', pos: 'center 30%' },
  { id: 'shuttle-mir', file: 'bg-mir', credit: 'NASA · STS071-S-072 · Atlantis docked to Mir, seen from Soyuz, 4 July 1995', pos: 'center' },
  { id: 'iss', file: 'bg-kibo', credit: 'NASA · S131-E-010002 · STS-131 and Expedition 23 crews in Kibo, 14 April 2010', pos: 'center 40%' },
  { id: 'dragon', file: 'bg-shenzhou', credit: 'China Manned Space Engineering Office · Shenzhou 13 spacewalk, 2021 · CC BY 4.0', pos: 'center 30%' },
  { id: 'after', file: 'bg-tiangong', credit: 'China Manned Space Engineering Office · Tiangong from Shenzhou 15, 2023 · CC BY 4.0', pos: 'center' },
];
