// The explorer's views, in the order of its tabs. The front page lists them too.
export type ViewId = 'time' | 'orbit' | 'people' | 'ages' | 'map' | 'missions' | 'compare';

export interface ExplorerView {
  id: ViewId;
  label: string;
  blurb: string;
  /** Path of an 18 by 18 line icon. */
  icon: string;
}
export const VIEWS: ExplorerView[] = [
  { id: 'time', label: 'Over time', blurb: 'Headcounts, launches and time in space, year by year', icon: 'M2 13.5 6 8l3.5 3L15 3.5M2 16h14' },
  { id: 'orbit', label: 'In orbit', blurb: 'Who was up there, on any date', icon: 'M9 5.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7M3.2 13.4C1.6 14.8.9 16 1.4 16.6c.9 1 5-1.2 9.2-5s6.9-7.9 6-8.9c-.6-.6-2-.1-4 1.2' },
  { id: 'people', label: 'People', blurb: 'One dot for everyone who has flown', icon: 'M5 5.5a2 2 0 1 0 0-.01M12.5 7a2.5 2.5 0 1 0 0-.01M4 13a2.5 2.5 0 1 0 0-.01M12 14.5a1.5 1.5 0 1 0 0-.01' },
  { id: 'ages', label: 'Ages', blurb: 'Every stay in space, by date and age', icon: 'M2 15.5 8 12M4 11l5-3M9 14l7-4M7 6.5 12.5 3' },
  { id: 'map', label: 'Map', blurb: 'The countries they came from', icon: 'M9 16.5S14.5 11.7 14.5 7.5a5.5 5.5 0 0 0-11 0C3.5 11.7 9 16.5 9 16.5M9 9.2a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8' },
  { id: 'missions', label: 'Missions', blurb: 'Every crewed launch, seat by seat', icon: 'M9 1.5c2.5 2 3.5 4.5 3.5 7L14.5 12v3l-3-1.5h-5L3.5 15v-3l2-3.5c0-2.5 1-5 3.5-7M9 8.2a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4' },
  { id: 'compare', label: 'Compare', blurb: 'Nations, ages and more, side by side', icon: 'M2 4h13M2 9h8M2 14h11' },
];
