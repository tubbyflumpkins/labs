/** Collections of designs on this site. A collection groups related pieces. */
export interface Design {
  slug: string;
  name: string;
  href: string;
  summary: string;
  status: string;
}
export interface Collection {
  slug: string;
  name: string;
  href: string;
  summary: string;
  designs: Design[];
}

export const COLLECTIONS: Collection[] = [
  {
    slug: 'shelves',
    name: 'Shelves',
    href: '/',
    summary: 'Parametric shelf generators.',
    designs: [
      { slug: 'shelf', name: 'Shelf Generator', href: '/', summary: 'Straight wall shelf.', status: 'live' },
      { slug: 'corner', name: 'Corner Shelf Generator', href: '/corner', summary: 'Shelf for an inside corner.', status: 'live' },
    ],
  },
  {
    slug: 'aircraft',
    name: 'Aircraft',
    href: '/aircraft',
    summary: 'Large skeletal scale models cut from Baltic birch, slotted together without fasteners.',
    designs: [
      {
        slug: 'goose',
        name: 'Grumman Goose',
        href: '/aircraft/goose',
        summary: 'G-21A / JRF-5 amphibian as a hanging plywood skeleton: frames, keel, ribs, spars, floats and laminated propellers.',
        status: 'v0.1 first pass',
      },
    ],
  },
];
