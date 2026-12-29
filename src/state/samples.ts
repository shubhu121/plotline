export type Sample = {
  id: string;
  name: string;
  file: string;
  credit: string;
  source: string;
};

export const SAMPLES: Sample[] = [
  {
    id: 'horse',
    name: 'Bronze horse',
    file: 'samples/bronze-horse.jpg',
    credit: 'The Cleveland Museum of Art, 1952.108',
    source: 'https://clevelandart.org/art/1952.108',
  },
  {
    id: 'head',
    name: 'Marble head of Vespasian',
    file: 'samples/marble-head.jpg',
    credit: 'The Cleveland Museum of Art, 1929.998',
    source: 'https://clevelandart.org/art/1929.998',
  },
  {
    id: 'bird',
    name: 'Bird-shaped vessel',
    file: 'samples/bird-vessel.jpg',
    credit: 'The Cleveland Museum of Art, 1948.458',
    source: 'https://clevelandart.org/art/1948.458',
  },
];

export const DEFAULT_SAMPLE = SAMPLES[0];

export function sampleUrl(sample: Sample): string {
  return `${import.meta.env.BASE_URL}${sample.file}`;
}
