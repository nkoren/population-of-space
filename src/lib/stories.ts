// Ways in from the front page: the story pages, and ready-made cuts of the explorer.
import { img } from './eras';
import type { Route } from './router.svelte';

interface Card {
  id: string;
  title: string;
  /** one short line under the title */
  blurb: string;
  image: string;
  alt: string;
  credit: string;
}
export interface Story extends Card {
  route: Route;
}
export interface Cut extends Card {
  /** explorer query the card opens */
  params: Record<string, string>;
}

export const STORIES: Story[] = [
  {
    id: 'women',
    title: 'Women in space',
    blurb: 'From Tereshkova to today',
    image: img('photos/tereshkova-suit-1963-640.webp'),
    alt: 'Valentina Tereshkova in her spacesuit beside the Vostok 6 capsule, June 1963',
    credit: 'NASA / StarChild, colourised · public domain',
    route: 'women-in-space',
  },
  {
    id: 'nations',
    title: 'Nations in space',
    blurb: 'Who has been up, and for how long',
    image: img('photos/aldrin-flag-1969-640.webp'),
    alt: 'Buzz Aldrin salutes the United States flag on the Moon, Apollo 11, 1969',
    credit: 'NASA · AS11-40-5874',
    route: 'nations-in-space',
  },
  {
    id: 'generations',
    title: 'Generations in space',
    blurb: 'How old are the people in orbit?',
    image: img('photos/glenn-sts95-1998-640.webp'),
    alt: 'John Glenn on the middeck of Discovery during STS-95, 1998',
    credit: 'NASA · STS-95, 1998',
    route: 'generations-in-space',
  },
];

export const CUTS: Cut[] = [
  {
    id: 'space-race',
    title: 'The first space race',
    blurb: 'Vostok to Apollo, 1961–1972',
    image: img('photos/apollo-11-launch-640.webp'),
    alt: 'The Saturn V carrying Apollo 11 lifts off, 16 July 1969',
    credit: 'NASA · GPN-2000-000630',
    params: { by: 'launchNation', r: 'month', from: '1961', to: '1972' },
  },
  {
    id: 'salyut-mir',
    title: 'The Salyut and Mir era',
    blurb: 'Learning to live in orbit',
    image: img('photos/soyuz-19-500.webp'),
    alt: 'Soyuz 19 in orbit, photographed from Apollo in 1975',
    credit: 'NASA · Apollo–Soyuz, 1975',
    params: { by: 'destination', r: 'month', from: '1971', to: '2001' },
  },
  {
    id: 'shuttle',
    title: 'The Shuttle era',
    blurb: '135 flights, 1981–2011',
    image: img('photos/atlantis-sts132-2010-640.webp'),
    alt: 'Space Shuttle Atlantis in orbit after undocking from the ISS, STS-132, 2010',
    credit: 'NASA · STS-132, 2010',
    params: { view: 'missions', by: 'destination', from: '1981', to: '2011' },
  },
  {
    id: 'iss',
    title: 'The ISS era',
    blurb: 'A permanent address in orbit',
    image: img('photos/iss-thirteen-2009-640.webp'),
    alt: 'The thirteen people aboard the International Space Station during STS-127, July 2009',
    credit: 'NASA · STS-127 / Expedition 20, 2009',
    params: { by: 'nationality', r: 'month', from: '2000' },
  },
  {
    id: 'china',
    title: 'The rise of China',
    blurb: 'Shenzhou and Tiangong',
    image: img('photos/shenzhou-13-640.webp'),
    alt: 'A Shenzhou 13 spacewalk outside Tiangong, 2021',
    credit: 'China Manned Space Engineering Office · CC BY 4.0',
    params: { by: 'launchNation', r: 'month', from: '2003' },
  },
  {
    id: 'commercial',
    title: 'The rise of commercial space',
    blurb: 'Dragon, New Shepard and private crews',
    image: img('photos/polaris-dawn-crew-640.webp'),
    alt: 'The Polaris Dawn crew',
    credit: 'U.S. Air Force / Justin Pacheco · public domain',
    params: { m: 'launched', by: 'sector', from: '2000', sub: '1' },
  },
];
