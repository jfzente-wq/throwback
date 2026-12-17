// What to ask each source for, per genre. Adapters read the fields they understand.
//  decades: true -> one extra search per decade ("80s pop hits"), and the probe picks songs evenly per decade.
//    Without it, pop came out as mostly 2019-2025 (the biggest pop playlists are current hits).
//  decadeQuery(d) -> custom decade search text (Hungarian); default `${80s} ${decadeWord} hits`.
//  onePerSong: true -> keep only the most popular version of each song (Christmas: hundreds of covers per song).
//  parent: 'x' -> a subgenre. Picking the parent in the game means the parent's own songs plus every subgenre's
//    (the build adds the parent tag to subgenre songs and ranks popularity within the parent too).
//  pre1960: true -> songs before 1960 are allowed (everything else has a 1960 floor).
//  tags: MusicBrainz / Wikidata genre labels (English).
const G = (label, years, queries, tags, extra = {}) => ({ label, years, queries, tags, ...extra });

export const GENRES = {
  // ---- first full run (2026-12-15) ----
  'nu-metal': G('Nu-metal', [1994, 2012], ['nu metal', 'nu-metal', 'best of nu metal', 'nu metal classics', '2000s nu metal', 'nu metal hits'],
    ['nu metal', 'nu-metal'], { parent: 'metal' }),
  'christmas': G('Christmas', [1940, 2026], ['christmas hits', 'christmas classics', 'christmas songs', 'best christmas songs', 'christmas pop'],
    ['Christmas music', 'christmas music', 'Christmas song', 'christmas'], { onePerSong: true, pre1960: true }),
  'hip-hop': G('Hip-hop', [1979, 2026], ['hip hop classics', 'best hip hop songs', 'hip hop hits', 'rap classics', 'old school hip hop'],
    ['hip hop', 'hip-hop', 'rap', 'hip hop music'], { decadeWord: 'hip hop', decades: true }),
  'electronic': G('Electronic', [1977, 2026], ['electronic classics', 'best edm songs', 'dance hits', 'house classics', 'electronic music hits', 'eurodance'],
    ['electronic', 'electronic dance music', 'house', 'eurodance', 'trance', 'edm', 'electronic music', 'house music'], { decadeWord: 'dance', decades: true }),
  'pop': G('Pop', [1960, 2026], ['pop classics', 'best pop songs', 'pop hits'],
    ['pop', 'pop music', 'dance-pop', 'teen pop', 'synth-pop'], { decadeWord: 'pop', decades: true }),

  // ---- electronic subgenres (2026-12-15) ----
  'house': G('House', [1985, 2026], ['house classics', 'house music', 'deep house', 'tech house', 'uk house', 'best house songs', 'house anthems'],
    ['house', 'house music', 'deep house', 'tech house', 'uk garage'], { parent: 'electronic', decadeWord: 'house', decades: true }),
  'bass-music': G('Dubstep & Bass', [2005, 2026], ['dubstep', 'dubstep classics', 'brostep', 'trap edm', 'moombahton', 'bass music', 'riddim', 'best dubstep songs', 'future bass'],
    ['dubstep', 'brostep', 'electronic trap', 'trap edm', 'moombahton', 'bass music', 'future bass', 'riddim'], { parent: 'electronic' }),
  'edm': G('EDM & Big room', [2005, 2026], ['edm hits', 'big room', 'edm classics', 'festival edm', 'electro house', 'edm anthems', 'mainstage edm'],
    ['electro house', 'big room house', 'progressive house', 'edm', 'mainstage'], { parent: 'electronic' }),
  'drum-and-bass': G('Drum & bass', [1992, 2026], ['drum and bass', 'drum & bass classics', 'liquid drum and bass', 'jungle classics', 'dnb anthems', 'best drum and bass', 'dnb'],
    ['drum and bass', 'drum bass', 'jungle', 'liquid funk', 'neurofunk', 'dnb'], { parent: 'electronic' }),
  'techno-trance': G('Techno & Trance', [1988, 2026], ['trance classics', 'techno', 'trance anthems', 'uplifting trance', 'techno classics', 'best trance songs', 'melodic techno', 'hard techno'],
    ['trance', 'techno', 'uplifting trance', 'progressive trance', 'melodic techno', 'hard trance'], { parent: 'electronic' }),
  'dance-classics': G('Dance classics', [1980, 2012], ['eurodance', '90s dance', 'dance classics', '2000s dance', 'eurodance classics', 'club classics', 'italo dance', '90s eurodance'],
    ['eurodance', 'italo disco', 'hi-nrg', 'italo dance', 'europop'], { parent: 'electronic' }),

  // ---- rock ----
  'rock': G('Rock', [1960, 2026], ['rock classics', 'best rock songs', 'rock hits', 'classic rock', 'rock anthems'],
    ['rock', 'rock music', 'hard rock', 'alternative rock'], { decadeWord: 'rock', decades: true }),
  'classic-rock': G('Classic rock', [1960, 1989], ['classic rock', 'classic rock hits', '70s rock', '60s rock', '80s rock', 'rock legends', 'classic rock anthems'],
    ['classic rock', 'rock and roll', 'blues rock', 'psychedelic rock', 'progressive rock'], { parent: 'rock' }),
  'hard-rock': G('Hard rock & Glam', [1965, 2026], ['hard rock', 'hard rock classics', 'glam metal', '80s hair metal', 'arena rock', 'hard rock anthems', 'hair metal'],
    ['hard rock', 'glam metal', 'glam rock', 'arena rock', 'hair metal'], { parent: 'rock' }),
  'alt-rock': G('Grunge & Alternative', [1985, 2026], ['alternative rock', '90s alternative', 'grunge', 'alternative rock classics', 'alt rock', 'post grunge', 'grunge classics'],
    ['alternative rock', 'grunge', 'post-grunge', 'alt rock'], { parent: 'rock' }),
  'indie-rock': G('Indie', [1995, 2026], ['indie rock', 'indie classics', 'indie anthems', '2000s indie', 'indie rock hits', 'britpop', 'indie sleaze'],
    ['indie rock', 'indie pop', 'britpop', 'garage rock revival', 'post-punk revival', 'indie'], { parent: 'rock' }),
  'punk': G('Punk & Pop-punk', [1975, 2026], ['punk rock', 'pop punk', 'punk classics', 'pop punk anthems', 'emo classics', 'skate punk', '2000s pop punk'],
    ['punk rock', 'pop punk', 'emo', 'skate punk', 'punk', 'pop-punk'], { parent: 'rock' }),

  // ---- metal (nu-metal is one of its subgenres) ----
  'metal': G('Metal', [1968, 2026], ['metal classics', 'heavy metal', 'best metal songs', 'metal anthems', 'metal hits'],
    ['heavy metal', 'metal', 'thrash metal', 'metalcore', 'alternative metal', 'nu metal'], { decadeWord: 'metal', decades: true }),
  'heavy-metal': G('Heavy & Thrash metal', [1968, 2026], ['heavy metal classics', 'thrash metal', '80s metal', 'power metal', 'thrash metal classics', 'nwobhm', 'heavy metal anthems'],
    ['heavy metal', 'thrash metal', 'speed metal', 'power metal', 'new wave of british heavy metal', 'nwobhm'], { parent: 'metal' }),
  'metalcore': G('Metalcore', [2000, 2026], ['metalcore', 'metalcore classics', 'post hardcore', 'metalcore anthems', '2000s metalcore', 'deathcore'],
    ['metalcore', 'post-hardcore', 'post hardcore', 'melodic metalcore', 'deathcore'], { parent: 'metal' }),

  // ---- R&B / soul ----
  'rnb': G('R&B & Soul', [1960, 2026], ['r&b classics', 'rnb hits', 'soul classics', 'r&b hits', 'best r&b songs', 'rnb'],
    ['rhythm and blues', 'contemporary r&b', 'soul', 'soul music', 'r&b', 'rnb'], { decadeWord: 'r&b', decades: true }),
  'soul': G('Soul & Motown', [1960, 1985], ['soul classics', 'motown', 'motown classics', '60s soul', '70s soul', 'northern soul', 'classic soul'],
    ['soul', 'soul music', 'motown', 'northern soul', 'southern soul'], { parent: 'rnb' }),
  'rnb-classic': G('90s & 2000s R&B', [1988, 2012], ['90s r&b', '2000s r&b', 'r&b classics', 'new jack swing', '90s rnb', 'throwback r&b', '2000s rnb'],
    ['contemporary r&b', 'new jack swing', 'r&b', 'rnb'], { parent: 'rnb' }),
  'rnb-modern': G('Modern R&B', [2010, 2026], ['alternative r&b', 'modern rnb', '2010s r&b', 'r&b hits', 'rnb vibes', 'new r&b', '2020s r&b'],
    ['alternative r&b', 'contemporary r&b', 'r&b', 'rnb'], { parent: 'rnb' }),

  // ---- latin ----
  'latin': G('Latin', [1960, 2026], ['latin hits', 'latin classics', 'musica latina', 'exitos latinos', 'latin pop', 'reggaeton'],
    ['latin', 'latin pop', 'reggaeton', 'latin music', 'salsa', 'bachata', 'latino', 'latina'], { decadeWord: 'latin', decades: true }),
  'reggaeton': G('Reggaeton', [2000, 2026], ['reggaeton', 'reggaeton classics', 'reggaeton old school', 'reggaeton hits', 'perreo', 'latin trap'],
    ['reggaeton', 'latin trap', 'dembow', 'perreo'], { parent: 'latin' }),
  'latin-pop': G('Latin pop', [1980, 2026], ['latin pop', 'pop latino', 'latin pop classics', 'pop en español', 'latin pop hits'],
    ['latin pop', 'pop latino', 'pop en espanol'], { parent: 'latin' }),

  // ---- single genres ----
  'disco-funk': G('Disco & Funk', [1965, 1992], ['disco classics', 'funk classics', '70s disco', 'disco hits', 'funk', 'boogie funk', 'disco', '80s funk'],
    ['disco', 'funk', 'post-disco', 'boogie']),
  'country': G('Country', [1960, 2026], ['country classics', 'country hits', 'best country songs', 'classic country', 'modern country', 'country anthems'],
    ['country', 'country music', 'country pop', 'contemporary country'], { decadeWord: 'country', decades: true }),
  'reggae': G('Reggae', [1965, 2026], ['reggae classics', 'reggae hits', 'best reggae songs', 'roots reggae', 'dancehall classics', 'ska classics'],
    ['reggae', 'roots reggae', 'dancehall', 'ska']),

  // ---- derived subgenres (2026-12-16): filled in the build from songs the parent already has, see deriveGenres in
  //      scripts/db/run.mjs. A song needs two independent signs. `styles` = Discogs style names.
  ...Object.fromEntries(Object.entries({
    'soft-pop': G('Soft rock & Ballads', [1960, 2026], ['soft rock', 'soft rock classics', 'power ballads', 'love ballads', 'yacht rock', 'adult contemporary'], ['soft rock', 'yacht rock', 'power ballad', 'pop ballad'], { parent: 'pop', styles: ['Soft Rock', 'Ballad', 'Yacht Rock'] }),
    'synth-pop': G('Synth-pop & Electropop', [1977, 2026], ['synth pop', 'synthpop classics', '80s synth pop', 'electropop', 'electropop hits'], ['synth-pop', 'synthpop', 'electropop'], { parent: 'pop', not: ['soft-pop'], styles: ['Synth-pop', 'Electropop'] }),
    'dance-pop': G('Dance-pop', [1980, 2026], ['dance pop', 'dance pop hits', '90s dance pop', '2000s dance pop', '2010s dance pop'], ['dance-pop', 'dance pop'], { parent: 'pop', styles: ['Dance-pop'] }),
    'teen-pop': G('Teen pop & Boy bands', [1960, 2026], ['teen pop', 'boy bands', 'girl groups', '90s boy bands', '2000s teen pop', 'bubblegum pop'], ['teen pop', 'bubblegum pop', 'bubblegum', 'boy band', 'girl group'], { parent: 'pop', byArtist: true, styles: ['Teen Pop', 'Bubblegum'] }),

    'gangsta-rap': G('Gangsta & Hardcore rap', [1984, 2026], ['gangsta rap', 'gangsta rap classics', 'hardcore hip hop', '90s gangsta rap', 'g funk'], ['gangsta rap', 'gangsta', 'hardcore rap', 'hardcore hip hop', 'thug rap', 'g-funk'], { parent: 'hip-hop', styles: ['Gangsta', 'Hardcore Hip-Hop', 'G-Funk', 'Thug Rap'] }),
    'east-coast': G('East Coast', [1984, 2026], ['east coast hip hop', 'new york rap', '90s east coast rap', 'boom bap', 'boom bap classics'], ['east coast hip hop', 'east coast rap', 'east coast', 'boom bap'], { parent: 'hip-hop', byArtist: true, notArtists: ['Kanye West', 'Common', 'Geto Boys', 'Cypress Hill', 'Eminem'], styles: ['Boom Bap'] }),
    'west-coast': G('West Coast', [1986, 2026], ['west coast hip hop', 'west coast rap', 'west coast classics', 'g funk', '90s west coast rap'], ['west coast hip hop', 'west coast rap', 'west coast', 'g-funk', 'g funk'], { parent: 'hip-hop', byArtist: true, notArtists: ['Eminem', 'Bone Thugs-N-Harmony', 'JAY-Z', 'Nas'], styles: ['G-Funk'] }),
    'pop-rap': G('Pop rap', [1986, 2026], ['pop rap', 'pop rap hits', '2000s pop rap', '2010s pop rap', 'party rap'], ['pop rap'], { parent: 'hip-hop', styles: ['Pop Rap'] }),
    'trap': G('Trap & Southern rap', [1990, 2026], ['trap hits', 'trap classics', 'southern hip hop', 'dirty south', 'crunk classics', 'drill'], ['trap', 'trap music', 'drill', 'southern hip hop', 'southern rap', 'dirty south', 'crunk'], { parent: 'hip-hop', byArtist: true, notArtists: ['E-40', 'Akon'], styles: ['Trap', 'Crunk', 'Dirty South', 'Drill', 'Bounce'] }),
    'alt-hip-hop': G('Alternative & Conscious hip-hop', [1986, 2026], ['conscious hip hop', 'alternative hip hop', 'jazz rap', 'underground hip hop classics'], ['conscious hip hop', 'alternative hip hop', 'jazz rap', 'alternative rap', 'conscious rap'], { parent: 'hip-hop', byArtist: true, styles: ['Conscious', 'Jazzy Hip-Hop'] }),

    'new-wave': G('New wave & Post-punk', [1976, 2026], ['new wave', 'new wave classics', '80s new wave', 'post punk classics'], ['new wave', 'post-punk'], { parent: 'rock', byArtist: true, styles: ['New Wave', 'Post-Punk'] }),
    'prog-psych': G('Prog & Psychedelic', [1965, 2026], ['progressive rock', 'prog rock classics', 'psychedelic rock', '60s psychedelic', 'art rock'], ['progressive rock', 'art rock', 'symphonic rock', 'psychedelic rock', 'acid rock', 'prog rock'], { parent: 'rock', styles: ['Prog Rock', 'Art Rock', 'Psychedelic Rock', 'Symphonic Rock', 'Acid Rock'] }),
    'folk-rock': G('Folk & Country rock', [1960, 2026], ['folk rock', 'folk rock classics', 'country rock', 'southern rock', 'americana'], ['folk rock', 'country rock', 'southern rock', 'americana', 'indie folk', 'folk'], { parent: 'rock', styles: ['Folk Rock', 'Country Rock', 'Southern Rock', 'Folk'] }),
    'blues-rock': G('Blues rock', [1960, 2026], ['blues rock', 'blues rock classics', 'best blues rock songs', 'modern blues rock'], ['blues rock'], { parent: 'rock', styles: ['Blues Rock'] }),
    'pop-rock': G('Pop rock', [1960, 2026], ['pop rock', 'pop rock hits', '80s pop rock', '2000s pop rock', 'power pop'], ['pop rock', 'power pop', 'contemporary pop/rock'], { parent: 'rock', not: ['metal', 'heavy-metal', 'punk'], styles: ['Pop Rock', 'Power Pop'] }),

    'thrash-metal': G('Thrash metal', [1982, 2026], ['thrash metal', 'thrash metal classics', '80s thrash', 'speed metal'], ['thrash metal', 'speed metal', 'thrash'], { parent: 'metal', styles: ['Thrash', 'Speed Metal'] }),
    'alt-metal': G('Alternative & Industrial metal', [1988, 2026], ['alternative metal', 'alternative metal classics', 'industrial metal', '2000s alternative metal'], ['alternative metal', 'industrial metal', 'rap metal', 'funk metal'], { parent: 'metal', byArtist: true, notArtists: ['Pantera', 'Lamb of God', 'Trivium', 'Avenged Sevenfold', 'Anthrax'], styles: ['Alternative Metal', 'Industrial Metal', 'Industrial', 'Funk Metal'] }),
    'prog-metal': G('Progressive & Power metal', [1980, 2026], ['progressive metal', 'power metal', 'symphonic metal', 'power metal anthems'], ['progressive metal', 'power metal', 'symphonic metal', 'gothic metal'], { parent: 'metal', byArtist: true, styles: ['Progressive Metal', 'Power Metal', 'Symphonic Metal', 'Gothic Metal'] }),
    'extreme-metal': G('Death & Groove metal', [1985, 2026], ['death metal', 'melodic death metal', 'black metal', 'death metal classics'], ['death metal', 'melodic death metal', 'black metal', 'groove metal'], { parent: 'metal', byArtist: true, styles: ['Death Metal', 'Melodic Death Metal', 'Black Metal', 'Groove Metal', 'Grindcore'] }),

    'disco': G('Disco', [1973, 1992], ['disco', 'disco classics', '70s disco', 'disco hits'], ['disco', 'post-disco'], { parent: 'disco-funk', styles: ['Disco'] }),
    'funk': G('Funk', [1965, 1992], ['funk classics', '70s funk', '80s funk', 'boogie funk'], ['funk', 'boogie', 'p-funk'], { parent: 'disco-funk', styles: ['Funk', 'Boogie', 'P.Funk'] }),
    'classic-country': G('Classic country', [1960, 1989], ['classic country', '70s country', '80s country', 'outlaw country', 'honky tonk'], ['classic country', 'traditional country', 'honky tonk', 'outlaw country', 'nashville sound', 'country', 'country music'], { parent: 'country', byArtist: true, styles: ['Country', 'Honky Tonk', 'Nashville Sound'] }),
    'modern-country': G('Modern country', [1990, 2026], ['modern country', 'country hits', '90s country', '2000s country', '2010s country', 'bro country'], ['contemporary country', 'country pop', 'modern country', 'bro country', 'neo-traditional country', 'country', 'country music'], { parent: 'country', byArtist: true, styles: ['Country', 'Country Pop'] }),
    'roots-reggae': G('Roots reggae', [1968, 2026], ['roots reggae', 'roots reggae classics', 'lovers rock', '70s reggae'], ['roots reggae', 'lovers rock', 'roots'], { parent: 'reggae', byArtist: true, styles: ['Roots Reggae', 'Lovers Rock', 'Reggae'] }),
    'dancehall': G('Dancehall', [1980, 2026], ['dancehall', 'dancehall classics', '90s dancehall', '2000s dancehall', 'ragga'], ['dancehall', 'ragga', 'ragga hip-hop', 'reggae fusion'], { parent: 'reggae', byArtist: true, styles: ['Dancehall', 'Ragga', 'Ragga HipHop'] }),
    'ska': G('Ska & Rocksteady', [1962, 2026], ['ska classics', 'ska', 'two tone ska', 'rocksteady', 'ska punk'], ['ska', 'rocksteady', 'two-tone', '2 tone', 'ska punk'], { parent: 'reggae', byArtist: true, styles: ['Ska', 'Rocksteady'] }),
    'neo-soul': G('Neo soul', [1993, 2026], ['neo soul', 'neo soul classics', '2000s neo soul', 'modern soul'], ['neo soul', 'neo-soul'], { parent: 'rnb', byArtist: true, styles: ['Neo Soul'] }),
    'latin-tropical': G('Salsa, Bachata & Tropical', [1960, 2026], ['salsa classics', 'salsa hits', 'bachata', 'merengue', 'cumbia'], ['salsa', 'bachata', 'merengue', 'cumbia', 'tropical', 'mambo'], { parent: 'latin', byArtist: true, styles: ['Salsa', 'Bachata', 'Merengue', 'Cumbia', 'Mambo', 'Guaracha'] }),
  }).map(([k, g]) => [k, { ...g, derived: true }])),

  // ---- Hungarian (searches in Hungarian; "magyar" in a playlist title is enough for the umbrella) ----
  'hungarian': G('Magyar', [1960, 2026], ['magyar slágerek', 'magyar klasszikusok', 'magyar zene', 'magyar hits', 'retro magyar', 'legjobb magyar dalok'],
    ['magyar', 'hungarian'], { decades: true, decadeQuery: (d) => `${huDecade(d)} évek magyar slágerei` }),
  'hu-pop': G('Magyar pop', [1960, 2026], ['magyar pop', 'magyar pop slágerek', 'magyar popzene', 'magyar pop klasszikusok', 'magyar pop hits'],
    ['magyar pop', 'hungarian pop'], { parent: 'hungarian' }),
  'hu-rock': G('Magyar rock', [1960, 2026], ['magyar rock', 'magyar rock klasszikusok', 'magyar rockzene', 'magyar rock slágerek', 'magyar metal'],
    ['magyar rock', 'hungarian rock', 'magyar metal'], { parent: 'hungarian' }),
  'hu-rap': G('Magyar rap', [1990, 2026], ['magyar rap', 'magyar hip hop', 'magyar trap', 'magyar rap klasszikusok', 'hungarian rap', 'magyar rap slágerek'],
    ['magyar rap', 'hungarian hip hop', 'hungarian rap', 'magyar hip hop'], { parent: 'hungarian' }),
  'alt-pop': G('Alt-pop', [2008, 2026], ['alt pop', 'alternative pop', 'indie pop hits', 'bedroom pop', 'dark pop', 'alt pop hits'],
    ['alt-pop', 'alternative pop', 'bedroom pop', 'dark pop', 'indie pop', 'art pop', 'electropop'], { parent: 'pop' }),
  'emo-rap': G('Emo rap', [2012, 2026], ['emo rap', 'sad rap', 'soundcloud rap', 'emo trap', 'melodic rap'],
    ['emo rap', 'cloud rap', 'soundcloud rap', 'emo trap', 'trap metal', 'lo-fi hip hop'], { parent: 'hip-hop' }),

  // ---- jazz, blues, world and more (2026-12-17), ideas by Gemini, see scripts/db/gemini.mjs. `later: true`: these genres
  //      never push a song out of the genres above (wrongGenres in run.mjs). `suggest: false`: a genre by occasion, not by
  //      sound: no genre tag can confirm it, so only playlists fill it, never a suggestion.
  ...Object.fromEntries(Object.entries({
    'jazz': G('Jazz', [1920, 2026], ['jazz classics', 'essential jazz', 'best jazz songs', 'jazz standards', 'jazz legends', 'famous jazz'],
      ['jazz', 'contemporary jazz', 'latin jazz', 'soul jazz', 'dixieland', 'jazz pop'], { pre1960: true, decadeWord: 'jazz', decades: true, styles: ['Contemporary Jazz', 'Soul-Jazz', 'Latin Jazz', 'Dixieland'] }),
    'swing': G('Swing & Big band', [1925, 2026], ['swing classics', 'big band', 'big band swing', 'swing music', '1940s swing', 'lindy hop', 'best swing songs', 'neo swing'],
      ['swing', 'big band', 'swing music', 'jump blues', 'swing revival', 'neo-swing'], { parent: 'jazz', pre1960: true, styles: ['Swing', 'Big Band', 'Jump Blues', 'Neo Swing'] }),
    'bebop': G('Bebop & Hard bop', [1940, 1975], ['bebop', 'bebop jazz', 'hard bop', 'hard bop classics', 'essential bebop', 'blue note classics'],
      ['bebop', 'hard bop', 'post-bop', 'bop'], { parent: 'jazz', pre1960: true, styles: ['Bop', 'Hard Bop', 'Post Bop'] }),
    'cool-jazz': G('Cool & Modal jazz', [1948, 1980], ['cool jazz', 'cool jazz classics', 'modal jazz', 'west coast jazz', 'piano jazz classics'],
      ['cool jazz', 'modal jazz', 'west coast jazz', 'third stream'], { parent: 'jazz', pre1960: true, styles: ['Cool Jazz', 'Modal'] }),
    'jazz-fusion': G('Fusion & Smooth jazz', [1966, 2026], ['jazz fusion', 'jazz funk', 'smooth jazz', 'smooth jazz classics', 'jazz funk classics', 'acid jazz'],
      ['jazz fusion', 'jazz-funk', 'smooth jazz', 'acid jazz', 'fusion', 'jazz rock'], { parent: 'jazz', styles: ['Fusion', 'Jazz-Funk', 'Smooth Jazz', 'Acid Jazz', 'Jazz-Rock'] }),
    'vocal-jazz': G('Vocal jazz & Crooners', [1930, 2026], ['vocal jazz', 'vocal jazz classics', 'crooners', 'rat pack', 'great american songbook', 'jazz vocals', 'crooner classics'],
      ['vocal jazz', 'traditional pop', 'traditional pop music', 'easy listening', 'crooner', 'jazz vocal'], { parent: 'jazz', pre1960: true, styles: ['Vocal', 'Easy Listening'] }),
    'bossa-nova': G('Bossa nova & Samba', [1956, 2026], ['bossa nova', 'bossa nova classics', 'best bossa nova', 'samba classics', 'mpb classics', 'brazilian jazz'],
      ['bossa nova', 'samba', 'mpb', 'samba-jazz', 'música popular brasileira'], { parent: 'jazz', pre1960: true, styles: ['Bossa Nova', 'Samba', 'MPB', 'Bossanova'] }),
    'electro-swing': G('Electro swing', [1994, 2026], ['electro swing', 'electro swing hits', 'best electro swing', 'electroswing', 'swing house'],
      ['electro swing', 'electroswing', 'electro-swing', 'swing house'], { parent: 'jazz', styles: ['Electro Swing', 'Electro-Swing'] }),
    'blues': G('Blues', [1920, 2026], ['blues classics', 'best blues songs', 'chicago blues', 'electric blues', 'delta blues', 'blues legends', 'modern blues'],
      ['blues', 'chicago blues', 'electric blues', 'delta blues', 'soul blues', 'country blues', 'texas blues'], { pre1960: true, decadeWord: 'blues', decades: true, styles: ['Chicago Blues', 'Electric Blues', 'Delta Blues', 'Modern Electric Blues', 'Texas Blues', 'Country Blues'] }),
    'rock-and-roll': G("50s Rock'n'roll & Doo-wop", [1948, 1964], ['rock and roll classics', '50s rock and roll', 'rockabilly', 'doo wop', '50s hits', 'rock n roll oldies', 'jukebox classics'],
      ['rock and roll', 'rock & roll', "rock 'n' roll", 'rockabilly', 'doo-wop', 'doo wop'], { parent: 'rock', pre1960: true, styles: ['Rock & Roll', 'Rockabilly', 'Doo Wop'] }),
    'downtempo': G('Trip-hop & Downtempo', [1988, 2026], ['trip hop', 'trip hop classics', 'downtempo', 'chillout classics', 'cafe del mar', 'chill electronic'],
      ['trip hop', 'trip-hop', 'downtempo', 'chillout', 'chill-out', 'nu jazz', 'lounge'], { parent: 'electronic', styles: ['Trip Hop', 'Downtempo', 'Future Jazz', 'Lounge'] }),
    'folk': G('Folk & Singer-songwriter', [1940, 2026], ['folk classics', 'folk songs', 'best folk songs', 'singer songwriter', 'singer songwriter classics', 'indie folk', 'folk revival'],
      ['folk', 'folk music', 'contemporary folk', 'indie folk', 'singer-songwriter', 'singer/songwriter', 'american folk music'], { pre1960: true, decadeWord: 'folk', styles: ['Folk', 'Singer/Songwriter'] }),
    'world': G('Around the world', [1930, 2026], ['world music'], ['world', 'world music'], { pre1960: true, suggest: false }),
    'k-pop': G('K-pop', [1992, 2026], ['kpop', 'k-pop', 'kpop hits', 'kpop classics', 'best kpop', '2nd gen kpop', '3rd gen kpop'],
      ['k-pop', 'kpop', 'korean pop', 'k-rap'], { parent: 'world', styles: ['K-pop'] }),
    'french': G('French hits & Chanson', [1930, 2026], ['chanson francaise', 'french chanson', 'french classics', 'variete francaise', 'french pop', 'tubes francais'],
      ['chanson', 'french pop', 'chanson française', 'nouvelle chanson', 'yé-yé', 'french'], { parent: 'world', pre1960: true, styles: ['Chanson'] }),
    'italian': G('Italian hits', [1950, 2026], ['italian classics', 'italian hits', 'canzoni italiane', 'musica italiana', 'sanremo', 'italian songs'],
      ['italian pop', 'canzone', 'italian', "musica d'autore", 'cantautorato', 'musica leggera'], { parent: 'world', pre1960: true, styles: ['Canzone Napoletana'] }),
    'afrobeats': G('Afrobeats & Amapiano', [2005, 2026], ['afrobeats', 'afrobeats hits', 'best afrobeats', 'amapiano', 'afropop'],
      ['afrobeats', 'afrobeat', 'afropop', 'amapiano', 'afro-pop', 'afroswing'], { parent: 'world', styles: ['Afrobeat', 'Amapiano', 'African'] }),
    'eurovision': G('Eurovision', [1956, 2026], ['eurovision', 'eurovision winners', 'best of eurovision', 'eurovision classics', 'eurovision hits', 'eurovision song contest'],
      ['eurovision', 'eurovision song contest'], { parent: 'world', pre1960: true, suggest: false }),
    'soundtracks': G('Film & TV songs', [1930, 2026], ['movie soundtracks', 'film songs', 'movie songs', 'tv theme songs', 'james bond', 'movie hits', 'best movie songs'],
      ['soundtrack', 'film soundtrack', 'film score', 'television music'], { pre1960: true, suggest: false }),
    'musicals': G('Musicals & Disney', [1930, 2026], ['disney classics', 'disney hits', 'disney songs', 'broadway', 'musicals', 'broadway classics', 'movie musicals'],
      ['show tune', 'show tunes', 'musical', 'musical theatre', 'disney'], { parent: 'soundtracks', pre1960: true, suggest: false, styles: ['Musical'] }),
    'hu-alt': G('Magyar alter', [1985, 2026], ['magyar alter', 'magyar alternatív', 'magyar indie', 'alter klasszikusok', 'magyar alter slágerek'],
      ['magyar alter', 'hungarian indie', 'magyar indie', 'magyar alternativ'], { parent: 'hungarian', suggest: false }),
    'hu-mulatos': G('Mulatós', [1985, 2026], ['mulatós', 'mulatós slágerek', 'magyar mulatós', 'lagzi slágerek', 'lakodalmas'],
      ['mulatós', 'mulatos', 'lakodalmas', 'wedding'], { parent: 'hungarian', suggest: false }),

    // second batch, 2026-12-17 (owner: movie scores, j-pop and more; ideas by Gemini and Claude)
    'film-scores': G("Film scores", [1933, 2026], ["film scores", "movie scores", "best film scores", "epic movie scores", "hans zimmer", "john williams", "ennio morricone", "cinematic music"],
      ["film score", "movie score", "cinematic classical"], { parent: 'soundtracks', pre1960: true }),
    'game-music': G("Video game music", [1980, 2026], ["video game music", "video game soundtracks", "game soundtracks", "gaming soundtrack classics", "best video game music"],
      ["video game music", "game soundtrack", "video game soundtrack"], { parent: 'soundtracks' }),
    'tv-themes': G("TV theme songs", [1950, 2026], ["tv theme songs", "tv themes", "tv show themes", "sitcom theme songs", "cartoon theme songs", "series theme songs"],
      ["tv theme", "theme song"], { parent: 'soundtracks', pre1960: true, suggest: false }),
    'j-pop': G("J-pop", [1980, 2026], ["j-pop", "jpop hits", "jpop classics", "best j-pop songs", "japanese pop", "90s jpop", "2000s jpop"],
      ["j-pop", "jpop", "japanese pop"], { parent: 'world' }),
    'city-pop': G("City pop", [1974, 1995], ["city pop", "japanese city pop", "city pop classics", "80s city pop", "best city pop"],
      ["city pop"], { parent: 'world' }),
    'j-rock': G("J-rock & Visual kei", [1985, 2026], ["j-rock", "jrock hits", "japanese rock", "visual kei", "best j-rock"],
      ["j-rock", "jrock", "japanese rock", "visual kei"], { parent: 'world' }),
    'anime': G("Anime songs", [1965, 2026], ["anime openings", "anime songs", "best anime openings", "anime hits", "anisong", "anime endings"],
      ["anime", "anison", "anisong", "anime song"], { parent: 'world' }),
    'german': G("German hits & Schlager", [1955, 2026], ["neue deutsche welle", "deutschpop", "schlager", "schlager hits", "deutschrock", "austropop", "german hits", "deutsche klassiker"],
      ["neue deutsche welle", "schlager", "deutschpop", "deutschrock", "austropop", "german pop"], { parent: 'world', pre1960: true }),
    'balkan': G("Balkan & Gypsy", [1970, 2026], ["balkan", "balkan brass", "balkan beats", "gypsy brass", "goran bregovic", "ex yu rock", "gypsy punk"],
      ["balkan brass", "balkan beats", "gypsy punk", "turbo-folk", "balkan", "ex-yu rock"], { parent: 'world' }),
    'bollywood': G("Bollywood", [1950, 2026], ["bollywood", "bollywood hits", "bollywood classics", "best bollywood songs", "90s bollywood", "2000s bollywood"],
      ["bollywood", "filmi", "hindi pop"], { parent: 'world', pre1960: true }),
    'celtic': G("Celtic & Irish", [1955, 2026], ["irish pub songs", "celtic music", "irish folk", "celtic punk", "celtic rock", "irish classics"],
      ["celtic", "irish folk", "celtic punk", "celtic rock", "celtic folk"], { parent: 'folk', pre1960: true }),
    'indie-folk': G("Indie folk", [1998, 2026], ["indie folk", "stomp and holler", "indie folk hits", "best indie folk", "2010s indie folk", "chamber pop"],
      ["indie folk", "stomp and holler", "chamber pop", "freak folk"], { parent: 'folk' }),
    'eurodance': G("Eurodance & Hands up", [1989, 2012], ["eurodance", "90s eurodance", "eurodance classics", "hands up dance", "bubblegum dance", "italodance"],
      ["eurodance", "euro house", "hands up", "bubblegum dance", "italo dance"], { parent: 'electronic' }),
    'italo-disco': G("Italo disco & Eurobeat", [1978, 1999], ["italo disco", "italo disco classics", "80s italo disco", "eurobeat", "hi nrg", "best of italo disco"],
      ["italo disco", "italo-disco", "eurobeat", "hi-nrg", "spacesynth"], { parent: 'electronic' }),
    'synthwave': G("Synthwave", [2006, 2026], ["synthwave", "retrowave", "outrun synthwave", "darksynth", "best synthwave", "vocal synthwave"],
      ["synthwave", "retrowave", "outrun", "darksynth", "chillwave"], { parent: 'electronic' }),
    'ambient': G("Ambient & New age", [1970, 2026], ["ambient classics", "new age music", "ambient essentials", "best new age songs", "berlin school", "90s new age"],
      ["ambient", "new age", "berlin school", "space ambient", "dark ambient"], { parent: 'electronic' }),
    'hardstyle': G("Hardstyle & Hardcore", [1991, 2026], ["hardstyle", "hardstyle classics", "happy hardcore", "gabber", "early hardstyle", "euphoric hardstyle"],
      ["hardstyle", "happy hardcore", "gabber", "rawstyle", "jumpstyle"], { parent: 'electronic' }),
    'psytrance': G("Psytrance & Goa", [1992, 2026], ["psytrance", "goa trance", "psytrance classics", "psytrance hits", "full on psytrance"],
      ["psytrance", "psychedelic trance", "goa trance", "psy-trance"], { parent: 'electronic' }),
    'big-beat': G("Big beat & Breakbeat", [1988, 2015], ["big beat", "breakbeat", "big beat classics", "90s breakbeat", "breakbeat classics", "rave classics"],
      ["big beat", "breakbeat", "breaks", "breakbeat hardcore"], { parent: 'electronic' }),
    'uk-garage': G("UK garage", [1994, 2026], ["uk garage", "uk garage classics", "2 step garage", "old school garage", "speed garage", "bassline house"],
      ["uk garage", "2-step", "2 step", "speed garage", "bassline", "future garage"], { parent: 'electronic' }),
    'phonk': G("Phonk", [2012, 2026], ["phonk", "drift phonk", "phonk hits", "best phonk", "brazilian phonk"],
      ["phonk", "drift phonk", "brazilian phonk"], { parent: 'electronic' }),
    'french-house': G("French house", [1994, 2026], ["french house", "french touch", "french touch classics", "french house classics", "best french house"],
      ["french house", "french touch", "filter house"], { parent: 'electronic' }),
    'tropical-house': G("Tropical house", [2010, 2026], ["tropical house", "tropical house hits", "best tropical house", "tropical house 2016", "tropical summer house"],
      ["tropical house"], { parent: 'electronic' }),
    'industrial': G("Industrial & EBM", [1978, 2026], ["industrial music", "industrial rock", "industrial classics", "ebm", "electronic body music", "aggrotech"],
      ["industrial rock", "electro-industrial", "ebm", "electronic body music", "aggrotech", "industrial"], { parent: 'electronic' }),
    'nu-disco': G("Nu-disco & Modern funk", [2000, 2026], ["nu disco", "nu disco hits", "modern funk", "best nu disco", "disco house"],
      ["nu disco", "nu-disco", "disco house", "modern funk", "funktronica"], { parent: 'electronic' }),
    'britpop': G("Britpop", [1989, 2004], ["britpop", "britpop classics", "best of britpop", "britpop anthems", "madchester"],
      ["britpop", "madchester", "baggy", "post-britpop"], { parent: 'rock' }),
    'emo': G("Emo & Post-hardcore", [1990, 2026], ["emo", "2000s emo", "emo classics", "screamo", "midwest emo", "emo anthems", "best emo songs"],
      ["emo", "emo pop", "screamo", "midwest emo", "post-hardcore"], { parent: 'rock' }),
    'shoegaze': G("Shoegaze & Dream pop", [1982, 2026], ["shoegaze", "dream pop", "shoegaze classics", "best dream pop", "noise pop"],
      ["shoegaze", "dream pop", "noise pop", "nu gaze"], { parent: 'rock' }),
    'surf-garage': G("Surf & 60s garage", [1958, 1970], ["surf rock", "surf music", "60s garage rock", "surf rock classics", "garage rock nuggets", "surf guitar"],
      ["surf rock", "surf", "garage rock", "surf music"], { parent: 'rock', pre1960: true }),
    'british-invasion': G("British Invasion & Beat", [1960, 1970], ["british invasion", "british invasion hits", "60s british beat", "merseybeat", "mod classics", "british invasion classics"],
      ["british invasion", "merseybeat", "beat music", "mod", "british rhythm and blues"], { parent: 'rock' }),
    'grunge': G("Grunge", [1986, 2005], ["grunge", "grunge classics", "90s grunge", "seattle sound", "post grunge", "best grunge songs"],
      ["grunge", "post-grunge", "seattle sound"], { parent: 'rock' }),
    'goth': G("Goth & Darkwave", [1978, 2026], ["gothic rock", "goth classics", "darkwave", "80s goth", "goth rock", "coldwave"],
      ["gothic rock", "darkwave", "coldwave", "goth", "ethereal wave", "goth rock"], { parent: 'rock' }),
    'post-rock': G("Post-rock & Math rock", [1991, 2026], ["post rock", "post-rock classics", "math rock", "best post rock", "instrumental rock"],
      ["post-rock", "math rock", "post rock", "instrumental rock"], { parent: 'rock' }),
    'hardcore-punk': G("Hardcore punk", [1978, 2026], ["hardcore punk", "hardcore punk classics", "80s hardcore punk", "new york hardcore", "straight edge", "crossover thrash"],
      ["hardcore punk", "new york hardcore", "melodic hardcore", "crossover thrash", "street punk"], { parent: 'rock' }),
    'stoner-rock': G("Stoner & Doom", [1970, 2026], ["stoner rock", "doom metal", "desert rock", "stoner metal", "best stoner rock", "sludge metal"],
      ["stoner rock", "stoner metal", "doom metal", "desert rock", "sludge metal"], { parent: 'rock' }),
    'symphonic-metal': G("Symphonic & Gothic metal", [1990, 2026], ["symphonic metal", "gothic metal", "female fronted metal", "best symphonic metal", "symphonic metal classics"],
      ["symphonic metal", "gothic metal", "operatic metal"], { parent: 'metal' }),
    'folk-metal': G("Folk & Viking metal", [1990, 2026], ["folk metal", "viking metal", "pagan metal", "best folk metal", "pirate metal", "medieval metal"],
      ["folk metal", "viking metal", "pagan metal", "celtic metal", "medieval metal", "pirate metal"], { parent: 'metal' }),
    'hyperpop': G("Hyperpop", [2012, 2026], ["hyperpop", "pc music", "best hyperpop", "glitchcore", "bubblegum bass"],
      ["hyperpop", "bubblegum bass", "glitchcore", "digicore"], { parent: 'pop' }),
    'girl-groups': G("60s pop & Girl groups", [1957, 1970], ["60s girl groups", "girl group classics", "wall of sound", "60s pop", "brill building", "60s pop hits"],
      ["girl group", "brill building", "wall of sound", "60s pop"], { parent: 'pop', pre1960: true }),
    'easy-listening': G("Easy listening & Lounge", [1945, 1985], ["easy listening", "easy listening classics", "lounge classics", "space age pop", "exotica", "instrumental classics"],
      ["easy listening", "exotica", "space age pop", "lounge"], { parent: 'pop', pre1960: true }),
    'one-hit-wonders': G("One-hit wonders", [1955, 2026], ["one hit wonders", "80s one hit wonders", "90s one hit wonders", "2000s one hit wonders", "best one hit wonders"],
      ["one hit wonder"], { parent: 'pop', pre1960: true, suggest: false }),
    'uk-rap': G("UK rap, Grime & Drill", [1998, 2026], ["uk rap", "grime", "grime classics", "uk drill", "uk hip hop", "british rap"],
      ["grime", "uk hip hop", "uk drill", "british hip hop", "uk rap"], { parent: 'hip-hop' }),
    'old-school-hip-hop': G("Old school hip-hop", [1979, 1992], ["old school hip hop", "golden age hip hop", "80s hip hop", "old school rap", "electro hip hop", "80s rap"],
      ["old school hip hop", "golden age hip hop", "old school rap", "old school"], { parent: 'hip-hop' }),
    'french-rap': G("French rap", [1990, 2026], ["rap francais", "french rap", "rap francais classics", "french hip hop", "rap fr"],
      ["french hip hop", "french rap", "rap francais", "pop urbaine"], { parent: 'hip-hop' }),
    'german-rap': G("German rap", [1990, 2026], ["deutschrap", "german rap", "deutschrap classics", "german hip hop", "deutscher hip hop"],
      ["deutschrap", "german hip hop", "german rap", "deutscher hip hop"], { parent: 'hip-hop' }),
    'gospel': G("Gospel", [1940, 2026], ["gospel classics", "gospel music", "best gospel songs", "gospel choir", "contemporary gospel", "black gospel"],
      ["gospel", "contemporary gospel", "southern gospel", "spirituals"], { parent: 'rnb', pre1960: true }),
    'early-rnb': G("50s R&B & Early soul", [1945, 1964], ["50s r&b", "50s rhythm and blues", "early soul", "jump blues", "50s rnb", "rhythm and blues classics"],
      ["rhythm and blues", "jump blues", "new orleans r&b", "early soul"], { parent: 'rnb', pre1960: true }),
    'new-jack-swing': G("New jack swing", [1986, 1997], ["new jack swing", "new jack swing classics", "best new jack swing", "90s new jack swing"],
      ["new jack swing", "swingbeat"], { parent: 'rnb' }),
    'bluegrass': G("Bluegrass", [1940, 2026], ["bluegrass", "bluegrass classics", "best bluegrass", "progressive bluegrass", "bluegrass essentials"],
      ["bluegrass", "progressive bluegrass", "newgrass", "old-time"], { parent: 'country', pre1960: true }),
    'americana': G("Americana & Alt-country", [1985, 2026], ["americana", "alt country", "americana essentials", "alternative country", "red dirt country", "best americana"],
      ["americana", "alternative country", "alt-country", "red dirt", "roots rock"], { parent: 'country' }),
    'early-country': G("40s & 50s Country", [1925, 1962], ["honky tonk classics", "50s country", "40s country", "hank williams", "western swing", "early country"],
      ["honky tonk", "western swing", "traditional country", "old country"], { parent: 'country', pre1960: true }),
    'tango': G("Tango", [1917, 2026], ["tango", "tango classics", "tango argentino", "best tango", "electrotango", "nuevo tango"],
      ["tango", "tango nuevo", "nuevo tango", "electrotango"], { parent: 'latin', pre1960: true }),
    'regional-mexican': G("Mexican music", [1940, 2026], ["regional mexicano", "mariachi", "corridos", "rancheras", "corridos tumbados", "banda mexicana"],
      ["regional mexican", "mariachi", "corrido", "ranchera", "banda", "norteno", "corridos tumbados"], { parent: 'latin', pre1960: true }),
    'latin-rock': G("Rock en espanol", [1965, 2026], ["rock en espanol", "latin rock", "rock latino", "rock en espanol clasicos", "rock nacional"],
      ["rock en espanol", "latin rock", "latin alternative", "rock latino", "rock nacional"], { parent: 'latin' }),
    'dub': G("Dub", [1970, 2026], ["dub reggae", "dub classics", "dub essentials", "best dub", "roots dub"],
      ["dub", "dub reggae", "digital dub", "dub poetry"], { parent: 'reggae' }),
    'early-jazz': G("Early jazz & Dixieland", [1917, 1960], ["dixieland", "early jazz", "1920s jazz", "new orleans jazz", "hot jazz", "ragtime", "stride piano"],
      ["dixieland", "early jazz", "new orleans jazz", "hot jazz", "ragtime", "traditional jazz", "stride"], { parent: 'jazz', pre1960: true }),
    'soul-jazz': G("Soul jazz & Groove", [1955, 1980], ["soul jazz", "hammond organ jazz", "jazz groove", "soul jazz classics", "boogaloo"],
      ["soul jazz", "soul-jazz", "boogaloo", "organ jazz"], { parent: 'jazz', pre1960: true }),
    'nu-jazz': G("Modern & Nu jazz", [1990, 2026], ["nu jazz", "modern jazz", "contemporary jazz", "new jazz", "uk jazz", "neo bop", "2010s jazz"],
      ["nu jazz", "nu-jazz", "contemporary jazz", "modern jazz", "jazz pop", "uk jazz"], { parent: 'jazz' }),
    'gypsy-jazz': G("Gypsy jazz", [1930, 2026], ["gypsy jazz", "jazz manouche", "django reinhardt", "best gypsy jazz", "swing manouche"],
      ["gypsy jazz", "jazz manouche", "manouche"], { parent: 'jazz', pre1960: true }),
    'free-jazz': G("Free & Spiritual jazz", [1956, 1985], ["free jazz", "spiritual jazz", "avant garde jazz", "spiritual jazz classics", "free jazz classics"],
      ["free jazz", "avant-garde jazz", "spiritual jazz", "free improvisation"], { parent: 'jazz', pre1960: true }),
    'early-blues': G("Delta & Early blues", [1920, 1960], ["delta blues", "early blues", "country blues", "acoustic blues", "1930s blues", "blues roots"],
      ["delta blues", "country blues", "acoustic blues", "piedmont blues", "classic female blues", "boogie-woogie"], { parent: 'blues', pre1960: true }),
    'modern-blues': G("Modern blues", [1980, 2026], ["modern blues", "contemporary blues", "modern electric blues", "blues guitar", "best modern blues"],
      ["modern blues", "contemporary blues", "modern electric blues", "electric blues", "soul blues"], { parent: 'blues' }),
    'hu-retro': G("Táncdal & Beat", [1955, 1989], ["táncdalfesztivál", "táncdal", "magyar beat", "régi magyar slágerek", "60-as évek magyar slágerei", "70-es évek magyar slágerei", "magyar retro slágerek"],
      ["táncdal", "táncdalfesztivál", "magyar beat"], { parent: 'hungarian', pre1960: true }),
    'hu-folk': G("Magyar népzene & Folk", [1965, 2026], ["magyar népzene", "népzene", "táncház", "magyar világzene", "magyar folk", "magyar népdalok"],
      ["népzene", "táncház", "magyar folk", "hungarian folk", "magyar népzene"], { parent: 'hungarian' }),
    'hu-dance': G("Magyar dance", [1988, 2026], ["magyar dance", "magyar house", "90-es évek magyar dance", "magyar party", "magyar techno", "magyar elektronikus"],
      ["magyar dance", "magyar house", "magyar techno"], { parent: 'hungarian' }),
    'hu-musical': G("Magyar musical & Rockopera", [1970, 2026], ["magyar musical", "rockopera", "istván a király", "magyar musicalek", "magyar filmzene", "musical slágerek magyarul"],
      ["magyar musical", "rockopera", "magyar filmzene"], { parent: 'hungarian' }),
    'hu-metal': G("Magyar metal", [1980, 2026], ["magyar metal", "magyar heavy metal", "magyar metal klasszikusok", "magyar thrash", "magyar metalcore"],
      ["magyar metal", "hungarian metal", "magyar heavy metal"], { parent: 'hungarian' }),
    'hu-punk': G("Magyar punk & Ska", [1980, 2026], ["magyar punk", "magyar punk rock", "magyar ska", "magyar punk klasszikusok"],
      ["magyar punk", "hungarian punk", "magyar ska"], { parent: 'hungarian' }),
  }).map(([k, g]) => [k, { ...g, later: true }])),
};

// Titles that the automatic phrases get wrong ("new age" -> "age", "old school hip hop" -> "rap")
for (const [k, v] of Object.entries({
  "ambient": ["ambient","new age","berlin school"],
  "girl-groups": ["girl group","girl groups","wall of sound","brill building","60s pop","sixties pop"],
  "old-school-hip-hop": ["old school hip hop","oldschool hip hop","golden age hip hop","golden era hip hop","80s hip hop","old school rap","oldschool rap","80s rap","electro hip hop","hip hop old school","rap old school"],
  "early-rnb": ["50s r b","50s rnb","50s rhythm and blues","1950s rhythm and blues","early soul","jump blues","new orleans r b","early r b","rhythm and blues classics","40s rhythm and blues"],
  "early-country": ["honky tonk","50s country","40s country","1950s country","hank williams","western swing","early country","old country"],
  "early-jazz": ["dixieland","early jazz","1920s jazz","20s jazz","30s jazz","1930s jazz","new orleans jazz","hot jazz","ragtime","stride piano","traditional jazz","trad jazz"],
  "nu-jazz": ["nu jazz","modern jazz","contemporary jazz","new jazz","uk jazz","neo bop","2010s jazz","2020s jazz","jazz today","jazz now"],
  "early-blues": ["delta blues","early blues","country blues","acoustic blues","1930s blues","30s blues","20s blues","blues roots","roots of blues","piedmont blues","boogie woogie","prewar blues","pre war blues"],
  "easy-listening": ["easy listening","lounge","exotica","space age pop","instrumental classics","instrumental oldies"],
  "one-hit-wonders": ["one hit wonder","one hit wonders","1 hit wonders"],
  "british-invasion": ["british invasion","british beat","merseybeat","mersey beat","mod classics","60s mod","mods","60s british"],
  "big-beat": ["big beat","breakbeat","breakbeats","rave classics","old school rave","oldskool rave","breaks classics"],
  "hyperpop": ["hyperpop","hyper pop","pc music","glitchcore","bubblegum bass","digicore"],
  "hardcore-punk": ["hardcore punk","new york hardcore","nyhc","straight edge","crossover thrash","melodic hardcore","street punk","punk hardcore"],
  "new-jack-swing": ["new jack swing","new jack","swingbeat"],
  "hu-mulatos": ["mulatos","lagzi","lakodalmas","lakodalmi"],
  "regional-mexican": ["regional mexicano","regional mexican","mariachi","corridos","corridos tumbados","rancheras","banda mexicana","banda","nortenas","musica mexicana","mexican"],
  "tv-themes": ["tv theme","tv themes","theme songs","tv show themes","series theme","cartoon theme","sitcom theme","television themes"],
})) GENRES[k].match = v;
for (const [k, v] of Object.entries({
  "swing": ["jack","electro","manouche","gypsy","western"],
  "french": ["house","touch","rap","hip hop","electro","montana","cafe jazz"],
  "german": ["rap","hip hop","techno","metal"],
  "italian": ["disco","house","dance","rap"],
  "folk": ["metal","punk","magyar"],
  "soundtracks": ["magyar"],
  "musicals": ["magyar"],
  "celtic": ["metal"],
})) GENRES[k].notTitle = v;

const HU_SUFFIX = { 60: 'as', 70: 'es', 80: 'as', 90: 'es', 2000: 'es', 2010: 'es', 2020: 'as' };
const huDecade = (d) => { const k = d < 2000 ? d % 100 : d; return `${k}-${HU_SUFFIX[k] ?? 'as'}`; };

/** Subgenres of a genre. */
export const childrenOf = (id) => Object.keys(GENRES).filter((k) => GENRES[k].parent === id);

// How many candidate songs a collect looks up per genre (it keeps only songs found in 2+ playlists, so a genre
// may end up with fewer). "full" = every genre in this list.
export const FULL_RUN = {
  'nu-metal': 400, christmas: 500, 'hip-hop': 900, electronic: 900, pop: 1400,
  house: 350, 'bass-music': 300, edm: 300, 'drum-and-bass': 300, 'techno-trance': 300, 'dance-classics': 350,
  rock: 900, 'classic-rock': 350, 'hard-rock': 300, 'alt-rock': 350, 'indie-rock': 350, punk: 300,
  metal: 400, 'heavy-metal': 300, metalcore: 250,
  rnb: 600, soul: 300, 'rnb-classic': 300, 'rnb-modern': 250,
  latin: 500, reggaeton: 300, 'latin-pop': 250,
  'disco-funk': 400, country: 500, reggae: 300,
  hungarian: 500, 'hu-pop': 300, 'hu-rock': 300,
  // derived subgenres that need songs of their own
  'roots-reggae': 300, dancehall: 300, ska: 300, 'neo-soul': 300, 'latin-tropical': 400, 'new-wave': 350,
  'hu-rap': 400, 'alt-pop': 400, 'emo-rap': 350,
  'prog-metal': 250, 'extreme-metal': 300, 'blues-rock': 300, 'folk-rock': 300, 'thrash-metal': 250,
  // 2026-12-17
  jazz: 350, swing: 300, bebop: 250, 'cool-jazz': 250, 'jazz-fusion': 250, 'vocal-jazz': 300, 'bossa-nova': 250, 'electro-swing': 250,
  blues: 350, 'rock-and-roll': 300, downtempo: 250, folk: 300, 'k-pop': 300, french: 300, italian: 300, afrobeats: 250,
  eurovision: 300, soundtracks: 350, musicals: 250, 'hu-alt': 300, 'hu-mulatos': 250,
  // 2026-12-17, second batch
  'film-scores': 300,  'game-music': 300,  'tv-themes': 300,  'j-pop': 300,  'city-pop': 300,  'j-rock': 300,  'anime': 300,  'german': 300,
  'balkan': 300,  'bollywood': 300,  'celtic': 300,  'indie-folk': 300,  'eurodance': 300,  'italo-disco': 300,  'synthwave': 300,  'ambient': 300,
  'hardstyle': 300,  'psytrance': 300,  'big-beat': 300,  'uk-garage': 300,  'phonk': 300,  'french-house': 300,  'tropical-house': 300,  'industrial': 300,
  'nu-disco': 300,  'britpop': 300,  'emo': 300,  'shoegaze': 300,  'surf-garage': 300,  'british-invasion': 300,  'grunge': 300,  'goth': 300,
  'post-rock': 300,  'hardcore-punk': 300,  'stoner-rock': 300,  'symphonic-metal': 300,  'folk-metal': 300,  'hyperpop': 300,  'girl-groups': 300,  'easy-listening': 300,
  'one-hit-wonders': 300,  'uk-rap': 300,  'old-school-hip-hop': 300,  'french-rap': 300,  'german-rap': 300,  'gospel': 300,  'early-rnb': 300,  'new-jack-swing': 300,
  'bluegrass': 300,  'americana': 300,  'early-country': 300,  'tango': 300,  'regional-mexican': 300,  'latin-rock': 300,  'dub': 300,  'early-jazz': 300,
  'soul-jazz': 300,  'nu-jazz': 300,  'gypsy-jazz': 300,  'free-jazz': 300,  'early-blues': 300,  'modern-blues': 300,  'hu-retro': 300,  'hu-folk': 300,
  'hu-dance': 300,  'hu-musical': 300,  'hu-metal': 300,  'hu-punk': 300,
};
export const DEFAULT_CANDIDATES = 600;

const decName = (d) => (d < 2000 ? String(d).slice(2) : String(d)) + 's';

/** Decades a genre covers (first full decade from its start year, e.g. hip-hop 1979 -> 1980). */
export function decadesOf(g) {
  const [y0, y1] = g.years ?? [1960, 2026];
  const out = [];
  for (let d = Math.ceil(y0 / 10) * 10; d <= y1; d += 10) out.push(d);
  return out;
}

/** Search plan: [{ q, decade }] with base and decade queries interleaved, so a source that reads only the
 *  first N queries (YouTube's daily search quota) still covers every decade. */
export function queryPlan(g) {
  const base = g.queries.map((q) => ({ q, decade: null }));
  if (!g.decades) return base;
  const dec = decadesOf(g).map((d) => ({ q: g.decadeQuery ? g.decadeQuery(d) : `${decName(d)} ${g.decadeWord ?? g.label.toLowerCase()} hits`, decade: d }));
  const out = [];
  for (let i = 0; i < Math.max(base.length, dec.length); i++) { if (dec[i]) out.push(dec[i]); if (base[i]) out.push(base[i]); }
  return out;
}

/** Round-robin over per-query candidate lists: [[a1,a2],[b1],[c1,c2]] -> a1,b1,c1,a2,c2 (max n, no duplicates). */
export function balanced(lists, n, idOf = (x) => x.id) {
  const out = [], seen = new Set();
  for (let i = 0; out.length < n && lists.some((l) => l.length > i); i++) {
    for (const l of lists) {
      if (out.length >= n) break;
      const x = l[i];
      if (x && !seen.has(idOf(x))) { seen.add(idOf(x)); out.push(x); }
    }
  }
  return out;
}
