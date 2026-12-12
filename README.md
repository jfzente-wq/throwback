# Throwback

**Throwback** is a *Hitster*-style music timeline party game built for two teams sitting around a single iPad lying flat on a table.

Draw a card, listen to a short audio clip via **TIDAL**, and place the track into your team's timeline by its **original release year**. Get the year right to keep the card—build your timeline first to win.

> **Play live:** https://jfzente-wq.github.io/throwback/

---

## How to Play

1. **Gather two teams** around one iPad placed flat on a table between you.
2. **Sign in with TIDAL** directly in your browser (uses OAuth PKCE—no backend or shared credentials).
3. **Pick your category & difficulty** (`Easy`, `Normal`, or `Hard`).
4. **Listen & place:** A song starts playing automatically past the intro. Discuss with your team and place the card where it belongs chronologically in your timeline.
5. **Reveal & keep:** If the release year placement is accurate, your team keeps the card.

---

## Features & Design Principles

- **Tabletop Pass-and-Play:** Designed specifically for shared-table iPad play.
- **Zero-Backend Static Architecture:** Built with **Vite + plain JavaScript**, hosted on **GitHub Pages**, and backed entirely by static JSON files in `data/`. Nothing is fetched from Wikipedia or external scrapers during gameplay.
- **Strictly Verified Release Years:** Every playable track has its **original recording release year** cross-checked against Wikipedia and Wikidata (`P577`). Chart years, remasters, compilations, covers, and live versions are filtered out—anything uncertain goes to `data/review.json` and is never played.
- **Balanced Deck Rules:**
  - Maximum of **2 songs from the same release year** per game deck.
  - Songs are scored by recognisability (Wikimedia 12-month pageviews, Wikidata language count, YouTube views, and chart rank) normalized within each decade.
  - Difficulty bands per year: **Easy** (top 10), **Normal** (top 25), **Hard** (all verified tracks).

---

## Song Database (`data/`)

| File | Purpose |
| :--- | :--- |
| `data/global.json` | Verified US Billboard Year-End Hot 100 songs (1959–2026, up to 50 per year). |
| `data/review.json` | Tracks excluded from gameplay due to release-year conflicts, covers, or missing TIDAL matches. |
| `data/blocklist.json` | Song IDs manually excluded after play-testing. |
| `data/report.md` | Automated coverage, pool size, and verification summary from the latest data build. |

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
- **Data Pipeline:** Node.js scripts automated via GitHub Actions (Wikimedia, Wikidata, YouTube Data API v3, TIDAL API)
- **Hosting:** GitHub Pages

## License

Released under the [MIT License](LICENSE).
