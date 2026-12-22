# Contributing to Throwback

Thank you for helping expand **Throwback**! Because this is a music timeline game where a single wrong release year ruins a round, all song data must follow strict verification rules.

## 1. Adding a Country or Region Category

You can add a new category (for example, `data/hungary.json`, `data/germany.json`, or `data/latin.json`) via a Pull Request.

### Hard Rules for Song Data
1. **Original release year only:** Never use the chart year, remaster year, compilation year, or re-recording date. If a song was released in November 1984 and charted in 1985, its `year` is `1984`.
2. **Two-source verification:** Every song's release year must be verified against at least two reliable sources (e.g., Wikipedia infobox + Wikidata `P577`), recorded in `yearSources`.
3. **No guessing:** If sources disagree, a song is a cover pointing to an older original article, or the version on TIDAL is a live/remix/karaoke track, exclude it from the playable JSON.
4. **Playable deck size:** Because a game normally allows **at most 2 songs from the same release year** (up to 4 in genres of only a few years), a playable category needs at least **15 covered years** per difficulty band (~25–35+ cards minimum).
5. **No secrets or paid APIs:** Never commit API keys, client secrets, or tokens.

### Required JSON Schema (`data/<category>.json`)

Each file is a JSON array of verified song objects:

```json
[
  {
    "id": "hungary-1998-001",
    "category": "hungary",
    "artist": "Artist Name",
    "title": "Song Title",
    "year": 1998,
    "yearSources": [
      "huwiki:Dal_címe",
      "wikidata:Q123456"
    ],
    "chartYear": 1998,
    "chartRank": 1,
    "peak": 1,
    "wiki": {
      "lang": "hu",
      "title": "Dal címe",
      "wikidata": "Q123456"
    },
    "tidal": {
      "trackId": "12345678",
      "isrc": "HU...",
      "durationSec": 215,
      "clipStartSec": 45
    },
    "signals": {
      "pageviews12m": 12000,
      "langCount": 4,
      "lastfmListeners": null
    },
    "score": 0.85,
    "band": "easy"
  }
]
