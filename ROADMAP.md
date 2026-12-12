# Throwback — Roadmap

Throwback is a Hitster-style music timeline party game, played on one iPad lying flat on a
table between two teams. Static site on GitHub Pages (Vite), no backend, free only.

## Done
- **TIDAL playback proof of concept** (this repo's current page): OAuth Authorization Code + PKCE
  login via `@tidal-music/auth`, catalogue search via `@tidal-music/api`, playback via
  `@tidal-music/player` (30 s start, 15 s clip, no restart), on-screen debug log, home-screen web app
  with a Safari→app login hand-off fallback.

## Verified facts about TIDAL (tested on the owner's iPad, Dec 2026)
- Login: Auth SDK PKCE works in Safari and in the home-screen app (redirect returned into the app;
  the Safari copy/paste hand-off fallback exists but wasn't needed). Login persists across restarts.
- Scopes `user.read search.read playback`; account is `developerAccessTier: THIRD_PARTY`.
- **Previews only**: every track plays as a 29.955 s PREVIEW, `previewReason: FULL_REQUIRES_HIGHER_ACCESS_TIER`.
  The 30 s start offset is therefore impossible; clips play 0–15 s of the preview. Full tracks would need
  TIDAL to grant a higher tier.
- Search: use `GET /searchResults?filter[query]=…&include=tracks` (the old `/searchResults/{query}/…` path
  now returns 400 INVALID_RESOURCE_ID). Details via `GET /tracks/{id}?include=albums,artists`.
- **Safari playback bug + workaround**: the player's hidden `<video>` elements get
  `crossorigin="anonymous"`, but TIDAL's audio CDN (`sp-ad-fa.audio.tidal.com`) sends no CORS headers,
  so playback silently stalls. Removing the attribute before each `Player.load` fixes it
  (`stripCrossOrigin()` in `src/main.js`). Re-check this when upgrading `@tidal-music/player`.
- iPadOS needs no extra user-gesture handling: `Player.play()` after an async `load` worked.

## Next: the game (not built yet)
- The game already exists as a **single-file HTML prototype**: two teams facing each other, a center
  deck, timelines with spring physics, double-tap to flip, tokens with ownership and stealing,
  15 table styles, developer mode. The owner will paste it in a later session.
- TIDAL playback from this PoC replaces the prototype's placeholder audio.

## Song database (not built yet)
- Source: Wikipedia year-end chart pages, about **50 songs per year**.
- **Verified offline before use**: the release year is taken from each song's own Wikipedia article,
  not the chart year. Conflicts are flagged for manual review.
- Menu categories: Global, Europe, Hungary, Germany, France, UK, and so on.
- **Only verified songs are ever played.** Each song also needs a matched TIDAL track ID.

## Maybe later (low priority)
- Spotify login as an alternative provider.
