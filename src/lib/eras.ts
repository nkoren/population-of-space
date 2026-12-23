// Eras of human spaceflight, used for the explorer's year presets. `to: null` means "through today".

export interface Era {
  id: string;
  name: string;
  from: number;
  to: number | null;
}

export const img = (file: string) => `${import.meta.env.BASE_URL}img/${file}`;

export const ERAS: Era[] = [
  { id: 'space-race', name: 'Space Race', from: 1961, to: 1970 },
  { id: 'salyut', name: 'Salyut', from: 1971, to: 1986 },
  { id: 'shuttle', name: 'Shuttle', from: 1981, to: 2011 },
  { id: 'mir', name: 'Mir', from: 1986, to: 2001 },
  { id: 'iss', name: 'ISS', from: 2000, to: null },
  { id: 'shenzhou', name: 'Shenzhou', from: 2003, to: null },
];
