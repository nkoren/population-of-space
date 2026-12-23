// What the stories share: the eras they are told in and the shape of their curated moments.

export interface Moment {
  /** flight id; its launch date and Wikipedia link come from the dataset */
  flight: string;
  /** "Name: what happened", or just what happened */
  title: string;
  sub: string;
  image?: string;
  alt?: string;
  credit?: string;
  /** CSS object-position for the portrait crop */
  focus?: string;
  /** nation the moment belongs to: the globe turns to it and its flag leads the card */
  nation?: string;
  /** flags to show instead of the nation's own, e.g. 'su' for the Soviet Union */
  flags?: string[];
  /** person ids whose age at launch leads the card */
  ages?: string[];
}

export interface StoryEra {
  id: string;
  name: string;
  /** Years the timeline shows; `to: null` means through today. */
  from: number;
  to: number | null;
  /** One neutral line under the name. */
  blurb: string;
  /** Where the stage opens for this era. */
  open: string;
}

export const STORY_ERAS: StoryEra[] = [
  { id: 'race', name: 'First space race', from: 1961, to: 1981, blurb: 'Vostok to Salyut 6', open: '1961-04-12T06:30:00Z' },
  { id: 'shuttle-mir', name: 'Shuttle and Mir', from: 1981, to: 2000.83, blurb: 'Larger crews, longer stays', open: '1981-04-12T18:00:00Z' },
  { id: 'iss', name: 'International Space Station', from: 2000.83, to: 2020.4, blurb: 'Continuous occupation begins', open: '2000-11-03T00:00:00Z' },
  { id: 'dragon', name: 'Dragon and Tiangong', from: 2020.4, to: null, blurb: 'Two stations, private crews, the Moon', open: '2020-05-31T18:00:00Z' },
];

/** One photograph per part of a story: `<path>-{800,1600}.webp` under public/img. */
export interface Backdrop {
  /** era id, or 'after' for the views below the timeline */
  id: string;
  path: string;
  credit: string;
  pos: string;
}
