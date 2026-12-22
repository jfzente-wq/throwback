# Throwback

**Throwback** is a music timeline party game built for two teams sitting around a single iPad lying flat on a table.

Draw a card, listen to a short audio clip via **TIDAL**, and place the track into your team's timeline by its **original release year**. Get the year right to keep the card—build your timeline first to win.

> **Play live:** https://jfzente-wq.github.io/throwback/

---

## How to Play

1. **Gather two teams** around one iPad placed flat on a table between you.
2. **Sign in with TIDAL** directly in your browser (uses OAuth PKCE—no backend or shared credentials).
3. **Pick your genres, years and difficulty** (`Easy`, `Normal`, `Hard` or `Fan`). Drag several genres into the box to mix them.
4. **Listen & place:** A song starts playing automatically past the intro. Discuss with your team and place the card where it belongs chronologically in your timeline.
5. **Reveal & keep:** If the placement is right, your team keeps the card. If it is wrong, the other team can steal it with tokens.
6. **Skip:** The first skipped card of a turn is free, every further one costs a token (can be changed in Settings).

---

## Features & Design Principles

- **Tabletop Pass-and-Play:** Designed specifically for shared-table iPad play.
- **Zero-Backend Static Architecture:** Built with **Vite + plain JavaScript**, hosted on **GitHub Pages**, and backed entirely by static JSON files in `data/`. Nothing is fetched from Wikipedia or external scrapers during gameplay.
- **Checked Release Years:** The card shows the first public release of the recording that plays. A year needs two signs that agree, for example MusicBrainz and Wikipedia / Wikidata, or MusicBrainz and the album date in a shop. For Hungarian songs, where sources are thin, one source can be enough. Doubtful songs go to `data/db/review.json` and are never played. Mistakes are still possible: please report them as an issue.
- **Balanced Decks:** At most 2 songs per release year (3 or 4 in genres that cover only a few years) and 3 per artist. Songs heard in earlier games come last.
- **When a song will not play:** The game swaps it for another one without showing it.

---

## Song Database (`data/`)

About 27,000 playable songs in nearly 150 genres.

| File | Purpose |
| :--- | :--- |
| `data/db/game.json` | What the game loads: songs, years, TIDAL ids, genres and difficulty. |
| `data/songs_v1.json` | The "US charts" list. `scripts/db/sync-charts.mjs` keeps it in line with the database. |
| `data/db/songs.json` | The same songs with their year sources. |
| `data/db/review.json` | Songs left out, with the reason. |
| `data/db/report.md` | Summary of the latest build. |
| `data/blocklist.json` | Songs taken out after play-testing. |

---

## Tests

`npm test` checks the deck rules and the TIDAL layer. `npm run build` and then `npm run test:browser` plays real games in Chrome in every look. A short version of both runs before each deploy.

---

## Contributing (Countries & Music Players)

**Throwback** is open-source and welcomes community Pull Requests!

- **Add a country or region pack** (e.g. Hungary, Germany, Brazil, EU, Latin, Asia): Follow the JSON schema and two-source release-year rules in [CONTRIBUTING.md](CONTRIBUTING.md).
- **Add another music player** (e.g. Spotify Web Playback SDK, Apple MusicKit JS, or YouTube IFrame API): Client-side integrations that keep song metadata hidden during playback are very welcome—see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.
- **Ideas & requests:** Open a topic in **Discussions** or submit an **Issue**.

---

## Tech Stack

- **Frontend:** Vite, Vanilla JavaScript, HTML/CSS
- **Playback & Auth:** TIDAL Catalogue API & OAuth 2.1 PKCE
- **Data Pipeline:** Node.js scripts, partly on GitHub Actions (MusicBrainz, ListenBrainz, Wikipedia, Wikidata, Discogs, Deezer, YouTube, TIDAL)
- **Hosting:** GitHub Pages

## License

The code is released under the [MIT License](LICENSE). The song data in `data/` is **not** covered by it: see [data/LICENSE.md](data/LICENSE.md).
