// What to ask each source for, per genre. Adapters read the fields they understand.
export const GENRES = {
  'nu-metal': {
    label: 'Nu-metal',
    years: [1994, 2012],
    queries: ['nu metal', 'nu-metal', 'best of nu metal', 'nu metal classics', '2000s nu metal', 'nu metal hits'],
    tags: ['nu metal', 'nu-metal'],          // MusicBrainz / Wikidata / Wikipedia genre labels
  },
  'christmas': {
    label: 'Christmas',
    years: [1940, 2026],
    queries: ['christmas hits', 'christmas classics', 'christmas songs', 'best christmas songs', 'christmas pop'],
    tags: ['christmas music', 'christmas'],
  },
  'hip-hop': {
    label: 'Hip-hop',
    years: [1979, 2026],
    queries: ['hip hop classics', 'best hip hop songs', 'hip hop hits', 'rap classics', 'old school hip hop', 'hip hop 2000s'],
    tags: ['hip hop', 'hip-hop', 'rap'],
  },
  'electronic': {
    label: 'Electronic',
    years: [1977, 2026],
    queries: ['electronic classics', 'best edm songs', 'dance hits', 'house classics', 'electronic music hits', 'eurodance'],
    tags: ['electronic', 'electronic dance music', 'house', 'eurodance', 'trance', 'edm'],
  },
  'pop': {
    label: 'Pop',
    years: [1960, 2026],
    queries: ['pop classics', 'best pop songs', 'pop hits', '80s pop hits', '90s pop hits', '2000s pop hits', '2010s pop hits'],
    tags: ['pop', 'pop music', 'dance-pop', 'teen pop', 'synth-pop'],
  },
};
