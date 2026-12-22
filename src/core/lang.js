// Languages of the game. English is written in the code; every other language is a list "English text -> translation".
// tr('{o} is up', { o: name }) for text put together in code; localize(root) for the fixed text of a skin's HTML.
// A new language: add it to LANGS and DICT. Song titles and artists are never translated.
export const LANGS = [['en', 'English'], ['hu', 'Magyar']];
let cur = 'en';
export const lang = () => cur;
export const firstLang = () => (/^hu\b/i.test(navigator.language || '') ? 'hu' : 'en');

const HU = {
  // turns
  'Team 1': '1. csapat', 'Team 2': '2. csapat',
  'Your turn': 'Ti jöttök', 'The deck is empty': 'Elfogyott a pakli', 'Drag a card from the deck to your side': 'Húzzatok egy lapot a pakliból',
  '{o} is up': '{o} jön', 'Get ready to steal': 'Készüljetek a lopásra',
  'Correct!': 'Helyes!', 'The card is yours': 'Tiétek a lap', '{o} got it': '{o} eltalálta', 'Steal failed': 'Nem sikerült a lopás',
  'Stolen!': 'Ellopva!', '{o} had the right spot': '{o} tudta a jó helyet', 'Wrong spot': 'Rossz hely', 'The card goes to the bin': 'A lap megy a kukába',
  '{o} missed': '{o} tévedett', 'Your steal missed too': 'A lopás sem talált', 'And the year is…': 'És az év…',
  'Drag it to your side': 'Húzzátok magatokhoz', 'Listen…': 'Hallgassátok…', 'Slide into timeline, or bin to skip': 'Tegyétek a sorba, vagy a kukába',
  'Slide into timeline, or skip for 1 token': 'Tegyétek a sorba, vagy kihagyás 1 zsetonért', 'No skips left: slide it into your timeline': 'Több kihagyás nincs, tegyétek a sorba',
  'No sound from TIDAL': 'Nem szól a TIDAL', 'Tap the card to try again': 'Koppintsatok a lapra újra',
  'Slide the card into your timeline': 'Tegyétek a lapot a sorotokba', '{o} is stealing!': '{o} lopni akar!',
  'Double-tap the card to flip it': 'Dupla koppintás: felfordul', 'Flip the card': 'Fordítsátok fel',
  '{o} can steal': '{o} lophat', 'The card flips when time is up': 'Ha lejár az idő, felfordul', 'Happy with the spot?': 'Jó helyen van?',
  'Move or double-tap to flip': 'Mozgassátok, vagy dupla koppintás', 'Move the card or flip it': 'Mozgassátok vagy fordítsátok',
  'Where does it really go?': 'Hova való igazából?', 'Tap a gap in their timeline': 'Bökjetek egy résre a sorukban',
  'Steal is on': 'Lopás folyamatban', 'Waiting for the flip': 'Várjuk a lapot', 'Wrong spot? Steal it!': 'Rossz hely? Lopjátok el!',
  'Costs {n} token': 'Ára {n} zseton', 'Costs {n} tokens': 'Ára {n} zseton', '{o} placed the card': '{o} letette a lapot',
  'Steal it for {n} token': 'Lopás {n} zsetonért', 'Steal it for {n} tokens': 'Lopás {n} zsetonért', 'Not enough tokens to steal': 'Nincs elég zseton a lopáshoz',
  '{o} is listening': '{o} hallgatja',
  // one card from winning
  'One card to win!': 'Még egy lap a győzelemhez!', '{o} needs one card!': '{o}: már csak egy lap!', 'This card can win it!': 'Ezzel a lappal nyerhettek!',
  '{o} could win now!': '{o} most nyerhet!', 'Wrong spot? Steal it or they win!': 'Rossz hely? Lopjatok, vagy nyernek!',
  'Steal it or they win!': 'Lopjatok, vagy nyernek!', '{o} plays for the win!': '{o} a győzelemért játszik!',
  // buttons
  Play: 'Lejátszás', Pause: 'Szünet', Played: 'Lejátszva', Steal: 'Lopás', 'Cancel steal': 'Mégse', Skip: 'Kihagy', Flip: 'Fordít', 'Let it flip': 'Mehet',
  Draw: 'Húzás', 'Draw a card': 'Lapot húzok', Menu: 'Menü', Bin: 'Kuka', Bank: 'Bank', 'Stolen?': 'Ellopva?', Stolen: 'Ellopva',
  Ready: 'Kész', Done: 'Vége', Reveal: 'Felfedés', Playing: 'Szól', Paused: 'Szünet', Place: 'Helyezd el', Listen: 'Figyelj', 'Steal {n}s': 'Lopás {n}',
  'Deck: drag a card to your side': 'Pakli: húzz egy lapot magadhoz', 'Steal here': 'Lopás ide', 'Turn the tablet sideways to play.': 'A játékhoz fordítsd oldalra a tabletet.',
  // menu
  'New game': 'Új játék', Deal: 'Osztás', Resume: 'Folytatás', Settings: 'Beállítások', 'Close settings': 'Beállítások bezárása', Language: 'Nyelv',
  Difficulty: 'Nehézség', Songs: 'Dalok', 'Cards to win': 'Lap a győzelemhez', Genre: 'Műfaj', Teams: 'Csapatok', From: 'Ettől', To: 'Eddig',
  'From year': 'Ettől az évtől', 'To year': 'Eddig az évig', 'This side': 'Innen', 'Far side': 'Szemben',
  Easy: 'Könnyű', Normal: 'Normál', Hard: 'Nehéz', '8 s': '8 mp', '15 s': '15 mp', '25 s': '25 mp', '5 s': '5 mp',
  Random: 'Véletlen', 'From 0 s': 'Az elejétől', 'From 15 s': '15 mp-től', Off: 'Ki', On: 'Be', 'Tap & drag': 'Koppintás', Buttons: 'Gombok',
  'Clip length': 'Részlet hossza', 'Clip starts': 'Részlet kezdete', 'Clip start': 'Részlet kezdete', 'Tokens each': 'Zseton csapatonként', 'Tokens at the start': 'Zseton induláskor',
  'Steal price': 'Lopás ára', 'Price of a steal': 'Lopás ára', 'Tokens for a steal': 'Lopás ára', 'A steal costs': 'Lopás ára',
  'Steal window': 'Idő a lopásra', 'Steal countdown': 'Idő a lopásra', 'Time to steal': 'Idő a lopásra', Controls: 'Irányítás', Sounds: 'Hangok', 'Sound effects': 'Hangok',
  Look: 'Kinézet', Legacy: 'Régi kinézetek', 'Full screen': 'Teljes képernyő', Developer: 'Fejlesztő',
  'Log out of TIDAL': 'Kilépés a TIDAL-ból', 'Log in with TIDAL': 'Belépés TIDAL-lal', 'Loading songs…': 'Dalok betöltése…', 'Songs could not be loaded': 'Nem sikerült betölteni a dalokat',
  '{n} songs': '{n} dal', '{n} songs, {d} per game': '{n} dal, játékonként {d}', 'Skips per turn': 'Kihagyás körönként', '1 free': '1 ingyen', 'Always free': 'Mindig ingyen', 'No TIDAL login: stand-in tunes': 'Nincs TIDAL-belépés: helyettesítő dallamok', 'Design preview: stand-in tunes instead of the real songs': 'Előnézet: helyettesítő dallamok a dalok helyett',
  'Drag here to play with multiple genres': 'Húzz ide több műfajt, ha keverni szeretnéd', 'Back to all genres': 'Vissza a műfajokhoz', 'Remove {o}': '{o} törlése',
  'Team on this side': 'Csapat ezen az oldalon', 'Team on the far side': 'Csapat a túloldalon', 'First team': 'Első csapat', 'Second team': 'Második csapat',
  'Name of team 1': 'Az 1. csapat neve', 'Name of team 2': 'A 2. csapat neve', 'Name of the team at the bottom': 'Az alsó csapat neve', 'Name of the team at the top': 'A felső csapat neve',
  // TIDAL panel
  'Sign in with your TIDAL account to play real music clips. No subscription is necessary.': 'Lépj be a TIDAL-fiókoddal, hogy az igazi dalok szóljanak. Előfizetés nem kell hozzá.',
  'Almost done!': 'Mindjárt kész!', 'iPadOS finished the TIDAL login in Safari, which can\'t see the home-screen app\'s data.': 'Az iPad a Safariban fejezte be a belépést, és az nem látja a kezdőképernyős app adatait.',
  'Tap <b>Copy login code</b>.': 'Koppints ide: <b>Belépőkód másolása</b>.', 'Open the <b>Throwback</b> icon on your home screen.': 'Nyisd meg a <b>Throwback</b> ikont a kezdőképernyőn.',
  'Copy login code': 'Belépőkód másolása', 'Log in in Safari': 'Belépés a Safariban', 'Copied ✓ Open home-screen app': 'Másolva ✓ Nyisd meg az appot',
  // the end
  Rematch: 'Visszavágó', Wins: 'Nyert', wins: 'nyert', '{o} wins': '{o} nyert', '{o} wins!': '{o} nyert!', '{o} win!': '{o} nyert!', 'You win!': 'Nyertetek!',
  'A draw': 'Döntetlen', 'It is a draw': 'Döntetlen', 'It\'s a draw': 'Döntetlen', 'The deck ran out.': 'Elfogyott a pakli.',
  '{n} of {m} cards': '{n}/{m} lap', '{n} cards.': '{n} lap.', '{n} cards each': '{n}-{n} lap', '{n} cards to {m}': '{n}:{m} a lapok állása', of: '/',
  // looks
  Sealed: 'Lezárva', 'Lost property': 'Talált tárgyak', 'Stage pass': 'Belépő', Older: 'Régebbi', Newer: 'Újabb',
  // station board: at most 20 letters a line
  'YOUR TURN': 'TI JÖTTÖK', 'DRAG A CARD TO YOU': 'HÚZZATOK EGY LAPOT', 'THE DECK IS EMPTY': 'ELFOGYOTT A PAKLI', LISTEN: 'HALLGASSÁTOK', 'SLIDE IT INTO PLACE': 'TEGYÉTEK A HELYÉRE',
  'IS STEALING! FLIP IT': 'LOP! FORDÍTSÁTOK FEL', 'HAPPY WITH THE SPOT?': 'JÓ HELYEN VAN?', 'MOVE IT OR FLIP IT': 'HA JÓ, FORDÍTSÁTOK', 'CAN STEAL NOW': 'MOST LOPHAT',
  'WRONG SPOT? STEAL IT': 'ROSSZ HELY? LOPJATOK', 'COSTS {n} TOKEN': 'ÁRA {n} ZSETON', 'COSTS {n} TOKENS': 'ÁRA {n} ZSETON', 'WRONG SPOT?': 'ROSSZ HELY?', 'STEAL FOR {n} TOKEN': 'LOPÁS {n} ZSETONÉRT', 'STEAL FOR {n} TOKENS': 'LOPÁS {n} ZSETONÉRT',
  'WHERE DOES IT GO?': 'HOVA VALÓ?', 'TAP A GAP OVER THERE': 'BÖKJETEK EGY RÉSRE', 'STEAL IS ON': 'LOPÁS FOLYAMATBAN', 'WAIT FOR THE FLIP': 'VÁRJUK A LAPOT',
  'IS UP': 'JÖN', 'PLACED THE CARD': 'LETETTE A LAPOT', 'IS LISTENING': 'HALLGATJA', 'A DRAW': 'DÖNTETLEN', 'BOTH LINES ARRIVED': 'MINDKETTŐ BEFUTOTT', 'WINS THE GAME': 'NYERTE A JÁTÉKOT',
  'ONE CARD TO WIN': 'EGY LAP A GYŐZELEM', 'NEEDS ONE CARD': 'MÁR CSAK EGY LAP', 'THEY COULD WIN NOW!': 'MOST NYERHETNEK!', 'STEAL OR THEY WIN': 'LOPJATOK, VAGY VÉGE!', 'COULD WIN NOW': 'MOST NYERHET',
  // genres (the rest are the same in Hungarian)
  'US charts': 'US slágerlista', Christmas: 'Karácsonyi', Electronic: 'Elektronikus', 'Classic rock': 'Klasszikus rock', 'Classic country': 'Klasszikus country', 'Dance classics': 'Dance klasszikusok',
  'Soft rock & Ballads': 'Soft rock & balladák', 'Teen pop & Boy bands': 'Tinipop & fiúbandák', 'Grunge & Alternative': 'Grunge & alternatív', 'Alternative & Conscious hip-hop': 'Alternatív hip-hop',
  'Alternative & Industrial metal': 'Alternatív & indusztriális metal', 'Progressive & Power metal': 'Progresszív & power metal', 'Prog & Psychedelic': 'Progresszív & pszichedelikus', '90s & 2000s R&B': '90-es & 2000-es R&B',
  // added 2026-12-18
  'Swing & Big band': 'Swing & big band', 'Cool & Modal jazz': 'Cool & modális jazz', 'Fusion & Smooth jazz': 'Fúzió & smooth jazz', 'Vocal jazz & Crooners': 'Vokális jazz & crooner',
  'Bossa nova & Samba': 'Bossa nova & szamba', "50s Rock'n'roll & Doo-wop": "50-es évek rock'n'roll & doo-wop", 'Folk & Singer-songwriter': 'Folk & dalszerzők',
  'Around the world': 'A világ körül', 'French hits & Chanson': 'Francia slágerek & sanzon', 'Italian hits': 'Olasz slágerek', 'Film & TV songs': 'Film- és tévédalok',
  'Musicals & Disney': 'Musicalek & Disney', 'Film scores': 'Filmzenék', 'Video game music': 'Videojáték-zenék', 'TV theme songs': 'Tévés főcímdalok', 'Anime songs': 'Animés dalok',
  'German hits & Schlager': 'Német slágerek & schlager', 'Balkan & Gypsy': 'Balkán & cigányzene', 'Celtic & Irish': 'Kelta & ír', 'Eurodance & Hands up': 'Eurodance & hands up',
  'Ambient & New age': 'Ambient & new age', 'Hardstyle & Hardcore': 'Hardstyle & hardcore', 'Big beat & Breakbeat': 'Big beat & breakbeat', 'French house': 'Francia house',
  'Tropical house': 'Trópusi house', 'Nu-disco & Modern funk': 'Nu-disco & modern funk', 'Emo & Post-hardcore': 'Emo & poszt-hardcore', 'Shoegaze & Dream pop': 'Shoegaze & dream pop',
  'Surf & 60s garage': 'Surf & 60-as évek garázsrock', 'British Invasion & Beat': 'Brit invázió & beat', 'Goth & Darkwave': 'Gót & darkwave', 'Post-rock & Math rock': 'Poszt-rock & math rock',
  'Stoner & Doom': 'Stoner & doom', 'Symphonic & Gothic metal': 'Szimfonikus & gót metal', 'Folk & Viking metal': 'Folk & viking metal', '60s pop & Girl groups': '60-as évek pop & lánycsapatok',
  'Easy listening & Lounge': 'Easy listening & lounge', 'One-hit wonders': 'Egyslágeres előadók', 'UK rap, Grime & Drill': 'Brit rap, grime & drill', 'Old school hip-hop': 'Old school hip-hop',
  'French rap': 'Francia rap', 'German rap': 'Német rap', '50s R&B & Early soul': '50-es évek R&B & korai soul', '40s & 50s Country': '40-es & 50-es évek country',
  'Mexican music': 'Mexikói zene', 'Rock en espanol': 'Spanyol nyelvű rock', 'Early jazz & Dixieland': 'Korai jazz & dixieland', 'Soul jazz & Groove': 'Soul jazz & groove',
  'Modern & Nu jazz': 'Modern & nu jazz', 'Gypsy jazz': 'Manouche jazz', 'Free & Spiritual jazz': 'Free & spirituális jazz', 'Delta & Early blues': 'Delta & korai blues', 'Modern blues': 'Modern blues',
  'Trip-hop & Downtempo': 'Trip-hop & downtempo', 'Afrobeats & Amapiano': 'Afrobeats & amapiano', 'Bebop & Hard bop': 'Bebop & hard bop', 'Electro swing': 'Electro swing',
  'Americana & Alt-country': 'Americana & alternatív country', 'Industrial & EBM': 'Indusztriális & EBM',
};
const DICT = { hu: HU };

export function setLang(l) { cur = LANGS.some(x => x[0] === l) ? l : 'en'; document.documentElement.lang = cur; }
export function tr(s, v) { const x = DICT[cur]?.[s] ?? s; return v ? x.replace(/\{(\w)\}/g, (m, k) => v[k] ?? m) : x; }
/** every spelling of a text in any language (default team names) */
export const spellings = s => [s, ...Object.values(DICT).map(d => d[s] ?? s)];

// Fixed text: the English original of each text node and attribute is kept, so the language can change at any time.
const was = new WeakMap(), SKIP = '[data-f],[data-cats],[data-mix],[data-look],[data-set^="lang"],.fc,input,#devbar,#tidalAuth,[data-notr]';
function one(key, now, put) {
  const w = was.get(key.o)?.[key.a], src = w && w.out === now ? w.en : now, m = /^(\s*)([\s\S]*?)(\s*)$/.exec(src), out = m[1] + tr(m[2]) + m[3];
  const all = was.get(key.o) || {}; all[key.a] = { en: src, out }; was.set(key.o, all); if (out !== now) put(out);
}
export function localize(root, skip = '') {
  const no = skip ? SKIP + ',' + skip : SKIP, w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: n => (n.nodeType === 1 && n !== root && n.matches(no) && !n.matches('input') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  for (let n = w.currentNode; n; n = w.nextNode()) {
    if (n.nodeType === 3) { if (/[A-Za-z]/.test(n.data)) one({ o: n, a: 'text' }, n.data, x => { n.data = x; }); }
    else for (const a of ['aria-label', 'placeholder']) if (n.hasAttribute(a)) one({ o: n, a }, n.getAttribute(a), x => n.setAttribute(a, x));
  }
}
